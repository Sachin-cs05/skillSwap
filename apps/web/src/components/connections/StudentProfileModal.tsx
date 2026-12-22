import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { StudentSearchItem } from '@skillswap/shared';
import {
  ArrowLeftRight,
  Bookmark,
  Clock,
  Flag,
  GraduationCap,
  MessageSquare,
  ShieldAlert,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { SkillExchangeModal } from './SkillExchangeModal.js';
import { ReportDialog } from '../trust/ReportDialog.js';
import { Alert } from '../ui/Alert.js';
import { Avatar } from '../ui/Avatar.js';
import { Badge } from '../ui/Badge.js';
import { Button } from '../ui/Button.js';
import { Dialog } from '../ui/Dialog.js';
import { Input } from '../ui/Input.js';
import { api } from '../../services/api.js';

interface StudentProfileModalProps {
  student: StudentSearchItem;
  isOpen: boolean;
  onClose: () => void;
  onActionComplete?: () => void;
}

export const StudentProfileModal: React.FC<StudentProfileModalProps> = ({
  student,
  isOpen,
  onClose,
  onActionComplete,
}) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState(student.connectionStatus);
  const [connectionRequestId, setConnectionRequestId] = useState(student.connectionRequestId);
  const [blockPromptOpen, setBlockPromptOpen] = useState(false);
  const [blockReason, setBlockReason] = useState('');
  const [exchangeModalOpen, setExchangeModalOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const handleSendRequest = async () => {
    setLoading(true);
    setErrorMessage(null);
    const res = await api.connections.sendRequest(student.id);
    setLoading(false);
    if (res.error) {
      setErrorMessage(res.error);
    } else {
      setActionMessage('Connection request sent.');
      setConnectionStatus('REQUEST_SENT');
      onActionComplete?.();
    }
  };

  const handleCancelRequest = async () => {
    if (!connectionRequestId) return;
    setLoading(true);
    setErrorMessage(null);
    const res = await api.connections.cancelRequest(connectionRequestId);
    setLoading(false);
    if (res.error) {
      setErrorMessage(res.error);
    } else {
      setActionMessage('Connection request cancelled.');
      setConnectionStatus('NONE');
      setConnectionRequestId(undefined);
      onActionComplete?.();
    }
  };

  const handleAcceptRequest = async () => {
    if (!connectionRequestId) return;
    setLoading(true);
    setErrorMessage(null);
    const res = await api.connections.acceptRequest(connectionRequestId);
    setLoading(false);
    if (res.error) {
      setErrorMessage(res.error);
    } else {
      setActionMessage('You are now connected.');
      setConnectionStatus('FRIENDS');
      onActionComplete?.();
    }
  };

  const handleSavePartner = async () => {
    setLoading(true);
    setErrorMessage(null);
    const res = await api.savedPartners.savePartner(student.id);
    setLoading(false);
    if (res.error) {
      setErrorMessage(res.error);
    } else {
      setActionMessage('Saved to your partner bookmarks.');
      onActionComplete?.();
    }
  };

  const handleBlockStudent = async () => {
    setLoading(true);
    setErrorMessage(null);
    const res = await api.blocks.blockStudent(student.id, blockReason.trim() || undefined);
    setLoading(false);
    if (res.error) {
      setErrorMessage(res.error);
    } else {
      setActionMessage('Student blocked.');
      setConnectionStatus('BLOCKED');
      setBlockPromptOpen(false);
      onActionComplete?.();
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={student.fullName}
      description={`${student.college} · ${student.branch} (${student.semester})`}
      size="xl"
      closeDisabled={loading}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {connectionStatus !== 'BLOCKED' && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSavePartner}
                  disabled={loading}
                  leftIcon={<Bookmark className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  Save
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setBlockPromptOpen((prev) => !prev)}
                  disabled={loading}
                  leftIcon={<ShieldAlert className="w-3.5 h-3.5 text-danger" aria-hidden="true" />}
                  className="text-danger-foreground"
                >
                  Block
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setReportOpen(true)}
                  disabled={loading}
                  leftIcon={<Flag className="w-3.5 h-3.5 text-foreground-muted" aria-hidden="true" />}
                >
                  Report
                </Button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {connectionStatus === 'FRIENDS' && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setExchangeModalOpen(true)}
                  leftIcon={<ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  Propose Exchange
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    onClose();
                    navigate(`/chat?userId=${encodeURIComponent(student.id)}`);
                  }}
                  leftIcon={<MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  Message
                </Button>
              </>
            )}

            {connectionStatus === 'REQUEST_SENT' && (
              <Button
                variant="outline"
                size="sm"
                isLoading={loading}
                onClick={handleCancelRequest}
                leftIcon={<Clock className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Cancel Request
              </Button>
            )}

            {connectionStatus === 'REQUEST_RECEIVED' && (
              <Button
                variant="primary"
                size="sm"
                isLoading={loading}
                onClick={handleAcceptRequest}
                leftIcon={<UserCheck className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Accept Request
              </Button>
            )}

            {connectionStatus === 'NONE' && (
              <Button
                variant="primary"
                size="sm"
                isLoading={loading}
                onClick={handleSendRequest}
                leftIcon={<UserPlus className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Send Connection Request
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar src={student.avatarUrl} name={student.fullName} size="lg" />
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground text-base">{student.fullName}</span>
              {connectionStatus === 'FRIENDS' && <Badge variant="success" size="sm">Connected</Badge>}
              {connectionStatus === 'BLOCKED' && <Badge variant="danger" size="sm">Blocked</Badge>}
            </div>
            <p className="text-xs sm:text-sm text-foreground-secondary flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-foreground-muted shrink-0" aria-hidden="true" />
              <span>{student.college}</span>
            </p>
          </div>
        </div>

        {actionMessage && (
          <Alert variant="success" onClose={() => setActionMessage(null)}>
            {actionMessage}
          </Alert>
        )}

        {errorMessage && (
          <Alert variant="error" onClose={() => setErrorMessage(null)}>
            {errorMessage}
          </Alert>
        )}

        {/* Academic metadata */}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-2.5 rounded-lg bg-surface-muted border border-border-subtle">
            <dt className="text-foreground-muted mb-0.5">Degree</dt>
            <dd className="font-semibold text-foreground">{student.degree}</dd>
          </div>
          <div className="p-2.5 rounded-lg bg-surface-muted border border-border-subtle">
            <dt className="text-foreground-muted mb-0.5">Semester</dt>
            <dd className="font-semibold text-foreground">{student.semester}</dd>
          </div>
          <div className="p-2.5 rounded-lg bg-surface-muted border border-border-subtle">
            <dt className="text-foreground-muted mb-0.5">Learning Mode</dt>
            <dd className="font-semibold text-foreground capitalize">
              {student.preferredLearningMode.toLowerCase().replace('_', ' ')}
            </dd>
          </div>
          <div className="p-2.5 rounded-lg bg-surface-muted border border-border-subtle">
            <dt className="text-foreground-muted mb-0.5">Languages</dt>
            <dd className="font-semibold text-foreground truncate">
              {student.languages.length > 0 ? student.languages.join(', ') : 'Not specified'}
            </dd>
          </div>
        </dl>

        {student.bio && (
          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
              About
            </h3>
            <p className="text-sm text-foreground-secondary leading-relaxed bg-surface-muted p-3 rounded-lg border border-border-subtle">
              {student.bio}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
              Can Teach
            </h3>
            {student.teachingSkills.length === 0 ? (
              <p className="text-xs text-foreground-muted italic">No teaching skills listed.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {student.teachingSkills.map((ts, idx) => (
                  <Badge key={idx} variant="neutral" size="sm">
                    {ts.name} · {ts.proficiency.toLowerCase()}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
              Wants to Learn
            </h3>
            {student.learningGoals.length === 0 ? (
              <p className="text-xs text-foreground-muted italic">No learning goals listed.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {student.learningGoals.map((lg, idx) => (
                  <Badge key={idx} variant="outline" size="sm">
                    {lg.name} · {lg.priority.toLowerCase()}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>

        {blockPromptOpen && (
          <div className="p-4 rounded-xl bg-danger-subtle/50 border border-danger/25 space-y-3">
            <p className="text-xs sm:text-sm font-semibold text-danger-foreground">
              Block {student.fullName}?
            </p>
            <p className="text-xs text-foreground-secondary">
              Blocking removes any active connection, cancels pending requests, and restricts messaging and workspace collaboration between both accounts.
            </p>
            <Input
              aria-label="Optional reason for blocking"
              placeholder="Optional reason for your records"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setBlockPromptOpen(false)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" isLoading={loading} onClick={handleBlockStudent}>
                Confirm Block
              </Button>
            </div>
          </div>
        )}
      </div>
      {student.teachingSkills && (
        <SkillExchangeModal
          recipient={student}
          isOpen={exchangeModalOpen}
          onClose={() => setExchangeModalOpen(false)}
          onCreated={() => {
            setActionMessage('Skill exchange proposal sent.');
            onActionComplete?.();
          }}
        />
      )}

      <ReportDialog
        targetType="PROFILE"
        targetId={student.id}
        targetLabel={student.fullName}
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmitted={() => setActionMessage('Report submitted confidentially for review.')}
      />
    </Dialog>
  );
};
