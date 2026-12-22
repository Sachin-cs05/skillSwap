import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { apiService } from '../../services/api.js';
import { useSocket } from '../../context/SocketContext.js';
import { useAuth } from '../../context/AuthContext.js';
import type {
  StudyRoomDto,
  WhiteboardElement,
  WhiteboardTool,
  StudyRoomRole,
} from '@skillswap/shared';
import { SOCKET_EVENTS } from '@skillswap/shared';
import { WhiteboardToolbar } from '../../components/whiteboard/WhiteboardToolbar.js';
import { WhiteboardCanvas, type WhiteboardStepPayload } from '../../components/whiteboard/WhiteboardCanvas.js';
import { WhiteboardHistoryModal } from '../../components/whiteboard/WhiteboardHistoryModal.js';
import { AccessibleBoardObjects } from '../../components/whiteboard/AccessibleBoardObjects.js';
import { StudyRoomCallPanel } from '../../components/study-room/StudyRoomCallPanel.js';
import { StudyRoomResourcesTab } from '../../components/study-room/StudyRoomResourcesTab.js';
import { Alert, Avatar, Badge, Button, ConfirmDialog, Tabs } from '../../components/ui/index.js';
import {
  ChevronLeft,
  LogOut,
  Power,
  ShieldAlert,
  Copy,
  Check,
} from 'lucide-react';

interface UndoRedoEntry {
  undoStep: WhiteboardStepPayload;
  redoStep: WhiteboardStepPayload;
}

function applyWhiteboardStep(
  prev: WhiteboardElement[],
  step: WhiteboardStepPayload
): WhiteboardElement[] {
  if (step.type === 'clear') {
    return [];
  }
  if (step.type === 'element:delete') {
    const targetId = step.elementId || step.element?.id;
    return targetId ? prev.filter((e) => e.id !== targetId) : prev;
  }
  if (step.element) {
    const incoming = step.element;
    const exists = prev.some((e) => e.id === incoming.id);
    if (exists) {
      return prev.map((e) => (e.id === incoming.id ? incoming : e));
    }
    return [...prev, incoming];
  }
  return prev;
}

export const StudyRoomPage: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket, isConnected } = useSocket();

  const [room, setRoom] = useState<StudyRoomDto | null>(null);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [elements, setElements] = useState<WhiteboardElement[]>([]);
  const [localUndoStack, setLocalUndoStack] = useState<UndoRedoEntry[]>([]);
  const [localRedoStack, setLocalRedoStack] = useState<UndoRedoEntry[]>([]);
  const boardVersionRef = useRef<number>(1);

  // Toolbar State
  const [tool, setTool] = useState<WhiteboardTool>('pen');
  const [color, setColor] = useState('#111113');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [zoom, setZoom] = useState(1);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'dirty' | 'failed'>('saved');
  const [endRoomConfirmOpen, setEndRoomConfirmOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [endingRoom, setEndingRoom] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Modals & Panels
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [accessibleListOpen, setAccessibleListOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeSidebarTab, setActiveSidebarTab] = useState<'call' | 'resources' | 'participants'>('call');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Determine user role safely (deny-by-default VIEWER unless verified OWNER or EDITOR)
  const participant = room?.participants?.find((p) => p.userId === user?.id && !p.leftAt);
  const isOwner = room?.creatorId === user?.id || participant?.role === 'OWNER';
  const role: StudyRoomRole = isOwner ? 'OWNER' : participant?.role ?? 'VIEWER';
  const isViewer = role === 'VIEWER';

  // Load study room and whiteboard
  useEffect(() => {
    if (!roomId) return;
    setLoading(true);

    apiService.studyRooms
      .get(roomId)
      .then((res) => {
        if (res.data) {
          setRoom(res.data);
          const board = res.data.whiteboards?.[0];
          if (board?.id) {
            setActiveBoardId(board.id);
          }
          if (board && Array.isArray(board.elements)) {
            setElements(board.elements);
            boardVersionRef.current = board.version || 1;
          }
        } else {
          setError(res.error || 'Failed to load study room');
        }
      })
      .catch((err) => setError(err?.message || 'Error loading study room'))
      .finally(() => setLoading(false));
  }, [roomId]);

  // Socket room join & lifecycle
  useEffect(() => {
    if (!socket || !roomId) return;

    const joinAndSyncBoard = () => {
      socket.emit(SOCKET_EVENTS.STUDY_ROOM_JOIN, { roomId }, (res: { success?: boolean }) => {
        if (res?.success) {
          socket.emit(
            SOCKET_EVENTS.WHITEBOARD_INIT,
            { roomId },
            (initRes: { success?: boolean; boardId?: string; version?: number; elements?: WhiteboardElement[] }) => {
            if (initRes?.success) {
              if (initRes.boardId) {
                setActiveBoardId(initRes.boardId);
              }
              if (typeof initRes.version === 'number') {
                boardVersionRef.current = initRes.version;
              }
              if (Array.isArray(initRes.elements)) {
                setElements(initRes.elements);
              }
            }
          });
        }
      });
    };

    joinAndSyncBoard();

    const handleSaved = (data: { roomId: string; version: number }) => {
      if (data.roomId === roomId) {
        setSaveStatus('saved');
        setIsSaving(false);
      }
    };

    const handleElementsUpdate = (data: {
      roomId: string;
      boardId?: string;
      elements: WhiteboardElement[];
      version?: number;
    }) => {
      if (data.roomId !== roomId) return;
      if (Array.isArray(data.elements)) {
        setElements(data.elements);
      }
      if (typeof data.version === 'number') {
        boardVersionRef.current = data.version;
      }
      setSaveStatus('saved');
    };

    const handleRoomEnded = (data: { roomId: string }) => {
      if (data.roomId === roomId) {
        setRoom((prev) => (prev ? { ...prev, isActive: false } : prev));
      }
    };

    const handleUserLeft = (data: { roomId: string; userId: string; removed?: boolean }) => {
      if (data.roomId === roomId && data.userId === user?.id && data.removed) {
        setError('You no longer have access to this study room.');
        setRoom(null);
      }
    };

    socket.on('connect', joinAndSyncBoard);
    socket.on(SOCKET_EVENTS.WHITEBOARD_SAVED, handleSaved);
    socket.on(SOCKET_EVENTS.WHITEBOARD_ELEMENTS_UPDATE, handleElementsUpdate);
    socket.on(SOCKET_EVENTS.STUDY_ROOM_ENDED, handleRoomEnded);
    socket.on(SOCKET_EVENTS.STUDY_ROOM_USER_LEFT, handleUserLeft);

    return () => {
      socket.emit(SOCKET_EVENTS.STUDY_ROOM_LEAVE, { roomId });
      socket.off('connect', joinAndSyncBoard);
      socket.off(SOCKET_EVENTS.WHITEBOARD_SAVED, handleSaved);
      socket.off(SOCKET_EVENTS.WHITEBOARD_ELEMENTS_UPDATE, handleElementsUpdate);
      socket.off(SOCKET_EVENTS.STUDY_ROOM_ENDED, handleRoomEnded);
      socket.off(SOCKET_EVENTS.STUDY_ROOM_USER_LEFT, handleUserLeft);
    };
  }, [socket, roomId, user?.id]);

  const emitStepToServer = useCallback(
    (step: WhiteboardStepPayload) => {
      if (isViewer || !room?.isActive) return;

      setSaveStatus('dirty');
      const boardId = activeBoardId || room?.whiteboards?.[0]?.id;
      if (socket && roomId && boardId) {
        const opId =
          step.opId ||
          (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `op-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
        socket.emit(
          SOCKET_EVENTS.WHITEBOARD_DRAW_STEP,
          {
            roomId,
            boardId,
            step: { ...step, opId },
          },
          (ack: { success?: boolean; version?: number }) => {
            if (ack?.success && typeof ack.version === 'number') {
              boardVersionRef.current = Math.max(boardVersionRef.current, ack.version);
            }
          }
        );
      }
    },
    [socket, roomId, room, activeBoardId, isViewer]
  );

  const handleCommitStep = useCallback(
    (step: WhiteboardStepPayload) => {
      if (isViewer || !room?.isActive) return;

      if (step.type === 'element:add' && step.element) {
        const el = step.element;
        setLocalUndoStack((prev) => [
          ...prev,
          {
            undoStep: { type: 'element:delete', elementId: el.id },
            redoStep: { type: 'element:add', element: el },
          },
        ]);
        setLocalRedoStack([]);
      } else if (step.type === 'element:delete' && step.element) {
        const deletedEl = step.element;
        setLocalUndoStack((prev) => [
          ...prev,
          {
            undoStep: { type: 'element:add', element: deletedEl },
            redoStep: { type: 'element:delete', elementId: deletedEl.id },
          },
        ]);
        setLocalRedoStack([]);
      }

      emitStepToServer(step);
    },
    [emitStepToServer, isViewer, room?.isActive]
  );

  const handleRemoteStep = useCallback(
    (step: WhiteboardStepPayload, version?: number) => {
      if (typeof version === 'number') {
        // Detect version gap and resync full board state from server
        if (version > boardVersionRef.current + 1 && socket && roomId) {
          socket.emit(
            SOCKET_EVENTS.WHITEBOARD_INIT,
            { roomId },
            (initRes: { success?: boolean; version?: number; elements?: WhiteboardElement[] }) => {
            if (initRes?.success && Array.isArray(initRes.elements)) {
              setElements(initRes.elements);
              if (typeof initRes.version === 'number') {
                boardVersionRef.current = initRes.version;
              }
            }
          });
          return;
        }
        boardVersionRef.current = Math.max(boardVersionRef.current, version);
      }
      setElements((prev) => applyWhiteboardStep(prev, step));
    },
    [socket, roomId]
  );

  const handleElementsChange = (newElements: WhiteboardElement[]) => {
    setElements(newElements);
    setSaveStatus('dirty');
  };

  // Collaborative per-user undo: only reverses this user's own operation without overwriting peers
  const handleUndo = () => {
    if (localUndoStack.length === 0 || isViewer) return;
    const last = localUndoStack[localUndoStack.length - 1];
    setLocalUndoStack((prev) => prev.slice(0, -1));
    setLocalRedoStack((prev) => [...prev, last]);
    setElements((prev) => applyWhiteboardStep(prev, last.undoStep));
    emitStepToServer(last.undoStep);
  };

  const handleRedo = () => {
    if (localRedoStack.length === 0 || isViewer) return;
    const next = localRedoStack[localRedoStack.length - 1];
    setLocalRedoStack((prev) => prev.slice(0, -1));
    setLocalUndoStack((prev) => [...prev, next]);
    setElements((prev) => applyWhiteboardStep(prev, next.redoStep));
    emitStepToServer(next.redoStep);
  };

  const handleClear = () => {
    if (isViewer) return;
    setClearConfirmOpen(true);
  };

  const confirmClearBoard = () => {
    setClearConfirmOpen(false);
    if (isViewer) return;
    setElements([]);
    setLocalUndoStack([]);
    setLocalRedoStack([]);
    emitStepToServer({ type: 'clear' });
  };

  const handleSave = async () => {
    if (!roomId || isViewer) return;
    setIsSaving(true);
    setSaveStatus('saving');

    const res = await apiService.studyRooms.saveWhiteboard(roomId, 'Manual Save Checkpoint');
    if (res.data) {
      setSaveStatus('saved');
    } else {
      setSaveStatus('failed');
    }
    setIsSaving(false);
  };

  const handleRestoreRevision = async (revisionId: string) => {
    if (!roomId || isViewer) return;
    const res = await apiService.studyRooms.restoreRevision(roomId, revisionId);
    if (res.data && Array.isArray(res.data.elements)) {
      const restored = res.data.elements;
      setElements(restored);
      setLocalUndoStack([]);
      setLocalRedoStack([]);
      setSaveStatus('saved');
    }
  };

  const handleInsertMathTemplate = (formulaText: string) => {
    const formula = formulaText.trim();
    if (isViewer || !room?.isActive || !formula) return;

    const id = `formula-${Date.now()}`;
    const newElement: WhiteboardElement = {
      id,
      type: 'text',
      x: 80 + ((elements.length % 5) * 20),
      y: 80 + ((elements.length % 5) * 20),
      text: formula,
      color: '#a855f7',
      strokeWidth: 4,
    };

    handleElementsChange([...elements, newElement]);
    handleCommitStep({ type: 'element:add', element: newElement });
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleLeaveRoom = async () => {
    if (!roomId) return;
    await apiService.studyRooms.leave(roomId);
    navigate('/study-rooms');
  };

  const handleEndRoom = async () => {
    if (!roomId || !isOwner || endingRoom) return;
    setEndingRoom(true);
    try {
      await apiService.studyRooms.end(roomId);
      navigate('/study-rooms');
    } finally {
      setEndingRoom(false);
      setEndRoomConfirmOpen(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-8">
        <div className="w-10 h-10 border-4 border-foreground border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm text-foreground-secondary">Loading collaborative study room...</p>
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 bg-card border border-border rounded-3xl text-center shadow-lg">
        <ShieldAlert className="w-12 h-12 text-foreground mx-auto mb-3" />
        <h2 className="text-lg font-bold text-foreground">Unable to Enter Study Room</h2>
        <p className="text-xs text-foreground-secondary mt-2 mb-6">{error || 'Room not found or access revoked.'}</p>
        <Link
          to="/study-rooms"
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-medium"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to Study Rooms</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col gap-3 flex-1 min-w-0">
      {/* Room Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 bg-card border border-border rounded-2xl shadow-sm text-foreground">
        <div className="flex items-center gap-3">
          <Link
            to="/study-rooms"
            className="p-1.5 rounded-xl hover:bg-surface text-foreground-muted hover:text-foreground transition-colors"
            title="Back to Study Rooms"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-semibold text-foreground truncate max-w-sm">
                {room.title}
              </h1>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium uppercase border ${
                role === 'OWNER'
                  ? 'bg-surface text-foreground border-border-strong font-semibold'
                  : 'bg-surface text-foreground-secondary border-border'
              }`}>
                {role}
              </span>
              {!room.isActive && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-surface text-foreground-muted border border-border font-medium">
                  Ended
                </span>
              )}
            </div>
            <p className="text-xs text-foreground-secondary truncate max-w-md">
              {room.topic}
            </p>
          </div>
        </div>

        {/* Status Indicators & Room Actions */}
        <div className="flex items-center gap-2 self-end md:self-auto flex-wrap">
          {/* Connection status */}
          <Badge variant={isConnected ? 'success' : 'danger'} size="sm" dot>
            {isConnected ? 'Sync Active' : 'Disconnected'}
          </Badge>

          {/* Save Status Badge */}
          <Badge
            variant={saveStatus === 'failed' ? 'danger' : saveStatus === 'dirty' ? 'warning' : 'neutral'}
            size="sm"
          >
            {saveStatus === 'saving'
              ? 'Saving...'
              : saveStatus === 'dirty'
              ? 'Unsaved changes'
              : saveStatus === 'failed'
              ? 'Save failed'
              : 'Saved'}
          </Badge>

          {/* Copy link */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyLink}
            leftIcon={copiedLink ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
            title="Copy room link"
          >
            {copiedLink ? 'Copied' : 'Share'}
          </Button>

          {/* Leave Room */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleLeaveRoom}
            leftIcon={<LogOut className="w-3.5 h-3.5" />}
          >
            Leave
          </Button>

          {/* End Room (Owner only) */}
          {isOwner && room.isActive && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setEndRoomConfirmOpen(true)}
              leftIcon={<Power className="w-3.5 h-3.5" />}
            >
              End Room
            </Button>
          )}
        </div>
      </div>

      {/* Role or inactive room status banner */}
      {!room.isActive ? (
        <Alert variant="warning">This study room is no longer available.</Alert>
      ) : isViewer ? (
        <Alert variant="info">You have view-only access.</Alert>
      ) : null}

      {/* Main Study Room Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 flex-1">
        {/* Left 3 Cols: Whiteboard Workspace */}
        <div className="lg:col-span-3 flex flex-col gap-2 min-h-[580px]">
          <WhiteboardToolbar
            tool={tool}
            setTool={setTool}
            color={color}
            setColor={setColor}
            strokeWidth={strokeWidth}
            setStrokeWidth={setStrokeWidth}
            canUndo={localUndoStack.length > 0}
            canRedo={localRedoStack.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onClear={handleClear}
            onSave={handleSave}
            onShowHistory={() => setHistoryModalOpen(true)}
            onShowAccessibleList={() => setAccessibleListOpen(true)}
            onInsertMathTemplate={handleInsertMathTemplate}
            zoom={zoom}
            onZoomIn={() => setZoom((z) => Math.min(2.5, +(z + 0.15).toFixed(2)))}
            onZoomOut={() => setZoom((z) => Math.max(0.4, +(z - 0.15).toFixed(2)))}
            onResetZoom={() => setZoom(1)}
            isSaving={isSaving}
            saveStatus={saveStatus}
            readOnly={isViewer || !room.isActive}
          />

          <div className="flex-1 w-full relative">
            <WhiteboardCanvas
              roomId={room.id}
              boardId={activeBoardId || room.whiteboards?.[0]?.id || ''}
              elements={elements}
              onElementsChange={handleElementsChange}
              onRemoteStep={handleRemoteStep}
              tool={tool}
              color={color}
              strokeWidth={strokeWidth}
              zoom={zoom}
              readOnly={isViewer || !room.isActive}
              onCommitStep={handleCommitStep}
            />
          </div>
        </div>

        {/* Right 1 Col: Collaboration Sidebar */}
        <div className="flex flex-col gap-3">
          <Tabs
            activeTab={activeSidebarTab}
            onChange={(tab) => setActiveSidebarTab(tab as typeof activeSidebarTab)}
            ariaLabel="Study room panels"
            className="w-full"
            tabs={[
              { id: 'call', label: 'Preview' },
              { id: 'resources', label: 'Notes' },
              { id: 'participants', label: 'Peers', badge: room.participants?.filter((p) => !p.leftAt).length || 1 },
            ]}
          />

          {/* Active Tab Content */}
          {activeSidebarTab === 'call' && (
            <StudyRoomCallPanel
              roomId={room.id}
              participants={room.participants || []}
              currentUserId={user?.id || ''}
            />
          )}

          {activeSidebarTab === 'resources' && (
            <StudyRoomResourcesTab
              sessionId={room.sessionId}
              roomId={room.id}
            />
          )}

          {activeSidebarTab === 'participants' && (
            <div className="bg-card border border-border rounded-xl p-4 shadow-xs text-foreground flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                  Collaborators ({room.participants?.filter((p) => !p.leftAt).length || 1})
                </span>
              </div>

              <div className="space-y-2">
                {room.participants
                  ?.filter((p) => !p.leftAt)
                  .map((p) => (
                    <div
                      key={p.userId}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-surface-muted border border-border-subtle text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={p.user?.avatarUrl} name={p.user?.fullName} size="xs" />
                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate">
                            {p.user?.fullName} {p.userId === user?.id && '(You)'}
                          </p>
                          <span className="text-xs text-foreground-muted capitalize">{p.role.toLowerCase()}</span>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Revisions History Modal */}
      <WhiteboardHistoryModal
        isOpen={historyModalOpen}
        onClose={() => setHistoryModalOpen(false)}
        roomId={room.id}
        onRestore={handleRestoreRevision}
        readOnly={isViewer || !room.isActive}
      />

      {/* Accessible Elements List */}
      <AccessibleBoardObjects
        isOpen={accessibleListOpen}
        onClose={() => setAccessibleListOpen(false)}
        elements={elements}
      />

      <ConfirmDialog
        isOpen={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={confirmClearBoard}
        title="Clear Whiteboard?"
        description="This will remove all elements from the shared whiteboard for everyone in the room."
        confirmLabel="Clear Board"
        variant="danger"
      />

      <ConfirmDialog
        isOpen={endRoomConfirmOpen}
        onClose={() => setEndRoomConfirmOpen(false)}
        onConfirm={handleEndRoom}
        title="End Study Room?"
        description="Ending this study room makes the whiteboard read-only for all participants."
        confirmLabel="End Room"
        variant="danger"
        isLoading={endingRoom}
      />
    </div>
  );
};
