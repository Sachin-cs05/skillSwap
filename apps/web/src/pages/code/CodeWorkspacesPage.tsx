import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  Alert,
  Button,
  Dialog,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Tabs,
  Textarea,
} from '../../components/ui/index.js';
import { PageContainer } from '../../layouts/PageContainer.js';
import {
  Code2,
  Plus,
  Search,
  Calendar,
  Users,
  Clock,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '@skillswap/shared';
import type {
  CodeWorkspaceDto,
  CreateCodeWorkspaceInput,
  LearningSessionDto,
  FriendConnectionDto,
} from '@skillswap/shared';

export const CodeWorkspacesPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [workspaces, setWorkspaces] = useState<CodeWorkspaceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'mine' | 'sessions'>('all');

  // New Workspace Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createLanguage, setCreateLanguage] = useState('typescript');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [selectedCollabIds, setSelectedCollabIds] = useState<string[]>([]);

  // Metadata for create modal
  const [sessions, setSessions] = useState<LearningSessionDto[]>([]);
  const [friends, setFriends] = useState<FriendConnectionDto[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchWorkspaces = async () => {
    setLoading(true);
    setListError(null);
    try {
      const res = await api.codeWorkspaces.list();
      if (res.data) {
        setWorkspaces(res.data);
      } else if (res.error) {
        setListError(res.error);
      }
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Unable to load code workspaces.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkspaces();
  }, []);

  const handleOpenCreateModal = async () => {
    setCreateError(null);
    setShowCreateModal(true);
    try {
      const [sessionsRes, friendsRes] = await Promise.all([
        api.sessions.list({ period: 'upcoming' }),
        api.connections.getFriends(),
      ]);
      if (sessionsRes.data) {
        setSessions(sessionsRes.data.filter((s: LearningSessionDto) => s.status === 'ACCEPTED'));
      }
      if (friendsRes.data) {
        setFriends(friendsRes.data);
      }
    } catch (err) {
      console.error('Error fetching metadata for modal:', err);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!createTitle.trim()) {
      setCreateError('Workspace title is required');
      return;
    }

    setIsSubmitting(true);
    try {
      const input: CreateCodeWorkspaceInput = {
        title: createTitle.trim(),
        description: createDescription.trim() || undefined,
        initialLanguage: createLanguage,
        sessionId: selectedSessionId || undefined,
        collaboratorIds: selectedCollabIds.length > 0 ? selectedCollabIds : undefined,
      };

      const res = await api.codeWorkspaces.create(input);
      if (res.error) {
        setCreateError(res.error);
        return;
      }
      if (res.data) {
        setShowCreateModal(false);
        navigate(`/code/${res.data.id}`);
      }
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create workspace. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleCollaborator = (id: string) => {
    setSelectedCollabIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const filteredWorkspaces = workspaces.filter((w) => {
    const matchesSearch =
      w.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (w.description && w.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (w.sessionTitle && w.sessionTitle.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    if (activeFilter === 'mine') {
      return w.creatorId === user?.id;
    }
    if (activeFilter === 'sessions') {
      return Boolean(w.sessionId);
    }
    return true;
  });

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Code Workspaces"
        description="Collaborate in real time with multi-file Monaco editing, Yjs sync, starter templates, and revision history."
        actions={
          <Button
            variant="primary"
            onClick={handleOpenCreateModal}
            leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
          >
            New Workspace
          </Button>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex-1 max-w-md">
          <Input
            aria-label="Search workspaces"
            placeholder="Search workspaces by title, description, or session..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>

        <Tabs
          activeTab={activeFilter}
          onChange={(tab) => setActiveFilter(tab as typeof activeFilter)}
          ariaLabel="Filter code workspaces"
          tabs={[
            { id: 'all', label: 'All Workspaces' },
            { id: 'mine', label: 'Created by Me' },
            { id: 'sessions', label: 'Session Linked' },
          ]}
        />
      </div>

      {listError && (
        <Alert variant="error">
          <div className="flex items-center justify-between gap-3">
            <span>{listError}</span>
            <Button size="sm" variant="outline" onClick={fetchWorkspaces}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

        {/* Workspaces List / Grid */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-foreground-muted gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-foreground" />
            <p className="text-sm font-medium">Loading your coding workspaces...</p>
          </div>
        ) : filteredWorkspaces.length === 0 ? (
          <EmptyState
            icon={<Code2 className="w-8 h-8" />}
            title="No Workspaces Found"
            description={
              searchQuery
                ? 'No workspaces matched your search criteria.'
                : 'You have not created or joined any collaborative code workspaces yet.'
            }
            action={{
              label: 'Create First Workspace',
              icon: <Plus className="w-4 h-4" />,
              onClick: handleOpenCreateModal,
            }}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredWorkspaces.map((ws) => {
              const primaryDoc = ws.documents[0];
              const isOwner = ws.creatorId === user?.id;

              return (
                <div
                  key={ws.id}
                  onClick={() => navigate(`/code/${ws.id}`)}
                  className="group bg-card border border-border hover:border-foreground-muted/40 rounded-xl p-5 flex flex-col justify-between transition-all cursor-pointer relative overflow-hidden shadow-sm"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-surface text-foreground-secondary border border-border">
                        {primaryDoc?.language || 'typescript'}
                      </span>

                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                          isOwner
                            ? 'bg-surface-elevated text-foreground border-border'
                            : 'bg-surface text-foreground-secondary border-border-subtle'
                        }`}
                      >
                        {isOwner ? 'Owner' : ws.currentRole || 'Editor'}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-semibold text-foreground group-hover:underline transition-colors line-clamp-1">
                        {ws.title}
                      </h3>
                      {ws.description && (
                        <p className="text-xs text-foreground-secondary mt-1 line-clamp-2 leading-relaxed">
                          {ws.description}
                        </p>
                      )}
                    </div>

                    {ws.sessionTitle && (
                      <div className="flex items-center gap-1.5 text-xs text-foreground-secondary bg-surface px-2.5 py-1 rounded-md border border-border-subtle w-fit">
                        <Calendar className="w-3.5 h-3.5 text-foreground-muted" />
                        <span className="line-clamp-1">Session: {ws.sessionTitle}</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-4 mt-4 border-t border-border flex items-center justify-between text-xs text-foreground-muted">
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1" title="Collaborators">
                        <Users className="w-3.5 h-3.5" />
                        {ws.participants.length}
                      </span>
                      <span className="flex items-center gap-1" title="Documents">
                        <Code2 className="w-3.5 h-3.5" />
                        {ws.documents.length}
                      </span>
                      <span className="flex items-center gap-1" title="Last updated">
                        <Clock className="w-3.5 h-3.5" />
                        {new Date(ws.updatedAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>

                    <div className="text-foreground-muted group-hover:text-foreground group-hover:translate-x-0.5 transition-all">
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Dialog
          isOpen={showCreateModal}
          onClose={() => !isSubmitting && setShowCreateModal(false)}
          title="New Code Workspace"
          description="Set up a shared collaborative editor workspace with your connected partners."
          size="lg"
          closeDisabled={isSubmitting}
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {createError && (
              <Alert variant="error" onClose={() => setCreateError(null)}>
                {createError}
              </Alert>
            )}
            <Input
              label="Workspace Title"
              required
              placeholder="e.g. Dynamic Programming Practice"
              value={createTitle}
              onChange={(e) => setCreateTitle(e.target.value)}
            />
            <Textarea
              label="Description (Optional)"
              rows={2}
              placeholder="Objectives or notes for this session..."
              value={createDescription}
              onChange={(e) => setCreateDescription(e.target.value)}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Initial Language"
                value={createLanguage}
                onChange={(e) => setCreateLanguage(e.target.value)}
                options={SUPPORTED_LANGUAGES.map((lang) => ({ value: lang.id, label: lang.name }))}
              />
              <Select
                label="Link Learning Session (Optional)"
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                options={[
                  { value: '', label: 'None (Independent Workspace)' },
                  ...sessions.map((s) => ({ value: s.id, label: s.title })),
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-foreground-secondary mb-1.5">
                Invite Collaborators (Optional)
              </label>
              {friends.length === 0 ? (
                <p className="text-xs text-foreground-muted italic">
                  No connected partners found. You can invite collaborators from inside the workspace.
                </p>
              ) : (
                <div className="max-h-36 overflow-y-auto space-y-1 bg-surface-muted p-2 rounded-lg border border-border">
                  {friends.map((f) => {
                    const isSelected = selectedCollabIds.includes(f.friendId);
                    return (
                      <label
                        key={f.id}
                        className={`flex items-center justify-between p-2 rounded-md cursor-pointer text-xs transition-colors ${
                          isSelected ? 'bg-surface font-semibold text-foreground' : 'hover:bg-surface-hover text-foreground-secondary'
                        }`}
                      >
                        <span>{f.student?.fullName || 'Peer'}</span>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleCollaborator(f.friendId)}
                          className="accent-primary rounded"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-border">
              <Button variant="ghost" disabled={isSubmitting} onClick={() => setShowCreateModal(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" isLoading={isSubmitting} disabled={!createTitle.trim()}>
                Create &amp; Open Editor
              </Button>
            </div>
          </form>
        </Dialog>
      </PageContainer>
  );
};
