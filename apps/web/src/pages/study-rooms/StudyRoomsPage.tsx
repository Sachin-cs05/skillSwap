import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiService } from '../../services/api.js';
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Textarea,
} from '../../components/ui/index.js';
import { PageContainer } from '../../layouts/PageContainer.js';
import type { StudyRoomDto, LearningSessionDto, FriendConnectionDto } from '@skillswap/shared';
import {
  Presentation,
  Plus,
  Search,
  Users,
  Calendar,
  ArrowRight,
  Check,
} from 'lucide-react';

export const StudyRoomsPage: React.FC = () => {
  const [rooms, setRooms] = useState<StudyRoomDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const navigate = useNavigate();

  // Create Modal State
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedInvitees, setSelectedInvitees] = useState<string[]>([]);
  const [sessions, setSessions] = useState<LearningSessionDto[]>([]);
  const [friends, setFriends] = useState<FriendConnectionDto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const fetchRooms = () => {
    setLoading(true);
    setListError(null);
    apiService.studyRooms
      .list({ activeOnly: false })
      .then((res) => {
        if (res.data) {
          setRooms(res.data.rooms);
        } else if (res.error) {
          setListError(res.error);
        }
      })
      .catch((err: unknown) => {
        setListError(err instanceof Error ? err.message : 'Unable to load study rooms.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchRooms();
  }, []);

  const openCreateModal = () => {
    setTitle('');
    setTopic('');
    setDescription('');
    setSelectedSessionId('');
    setSelectedInvitees([]);
    setCreateError(null);
    setCreateModalOpen(true);

    // Fetch user sessions and friends for selection
    apiService.sessions.list({ status: 'ACCEPTED' }).then((res) => {
      if (res.data) setSessions(res.data);
    });

    apiService.connections.getFriends().then((res) => {
      if (res.data) setFriends(res.data);
    });
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !topic.trim()) {
      setCreateError('Title and topic are required');
      return;
    }

    setSubmitting(true);
    setCreateError(null);

    const res = await apiService.studyRooms.create({
      title: title.trim(),
      topic: topic.trim(),
      description: description.trim() || undefined,
      sessionId: selectedSessionId || undefined,
      inviteeIds: selectedInvitees,
    });

    setSubmitting(false);

    if (res.data) {
      setCreateModalOpen(false);
      navigate(`/study-rooms/${res.data.id}`);
    } else {
      setCreateError(res.error || 'Failed to create study room');
    }
  };

  const toggleInvitee = (friendId: string) => {
    setSelectedInvitees((prev) =>
      prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId]
    );
  };

  const filteredRooms = rooms.filter(
    (r) =>
      r.title.toLowerCase().includes(search.toLowerCase()) ||
      r.topic.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Study Rooms"
        description="Collaborate in shared rooms with real-time whiteboards, session resources, and device preview."
        actions={
          <Button
            variant="primary"
            onClick={openCreateModal}
            leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
          >
            Create Study Room
          </Button>
        }
      />

      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="w-full sm:w-80">
          <Input
            aria-label="Search study rooms"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search rooms by title or topic..."
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>

        <div className="flex items-center gap-3 text-xs text-foreground-secondary">
          <Badge variant="success" size="sm" dot>
            {rooms.filter((r) => r.isActive).length} Active
          </Badge>
          <span>
            <strong className="text-foreground">{rooms.length}</strong> Total Rooms
          </span>
        </div>
      </Card>

      {listError && (
        <Alert variant="error">
          <div className="flex items-center justify-between gap-3">
            <span>{listError}</span>
            <Button size="sm" variant="outline" onClick={fetchRooms}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-5 h-44 space-y-3">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </Card>
          ))}
        </div>
      ) : filteredRooms.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredRooms.map((room) => (
            <Card key={room.id} className="p-5 flex flex-col justify-between gap-4 hover:border-border-strong">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={room.isActive ? 'success' : 'neutral'} size="sm" dot={room.isActive}>
                    {room.isActive ? 'Active Room' : 'Ended'}
                  </Badge>
                  {room.session && (
                    <span className="text-xs text-foreground-secondary inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-foreground-muted" aria-hidden="true" />
                      <span>Linked Session</span>
                    </span>
                  )}
                </div>

                <h3 className="text-base font-semibold text-foreground line-clamp-1">{room.title}</h3>
                <p className="text-xs font-medium text-foreground-secondary line-clamp-1">{room.topic}</p>
                {room.description && (
                  <p className="text-xs text-foreground-muted line-clamp-2">{room.description}</p>
                )}
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-foreground-muted">
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {room.participants?.length || 1} participant{room.participants?.length === 1 ? '' : 's'}
                  </span>
                </span>

                <Link
                  to={`/study-rooms/${room.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover"
                >
                  <span>Enter Room</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Presentation className="w-7 h-7" />}
          title="No study rooms found"
          description={
            search
              ? 'No rooms match your search query.'
              : 'Create a collaborative study room to sketch ideas on the shared whiteboard.'
          }
          action={{
            label: 'Create Study Room',
            icon: <Plus className="w-4 h-4" />,
            onClick: openCreateModal,
          }}
        />
      )}

      <Dialog
        isOpen={createModalOpen}
        onClose={() => !submitting && setCreateModalOpen(false)}
        title="Create Study Room"
        description="Launch a whiteboard room and optionally invite connected partners."
        size="lg"
        closeDisabled={submitting}
      >
        <form onSubmit={handleCreateRoom} className="space-y-4">
          {createError && (
            <Alert variant="error" onClose={() => setCreateError(null)}>
              {createError}
            </Alert>
          )}
          <Input
            label="Room Title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Physics Quantum Mechanics Review"
          />
          <Input
            label="Topic / Subject"
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. Wave-Particle Duality"
          />
          <Textarea
            label="Description (Optional)"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Outline topics or problems to review..."
          />

          {sessions.length > 0 && (
            <Select
              label="Link to Learning Session (Optional)"
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              options={[
                { value: '', label: 'No linked session' },
                ...sessions.map((s) => ({
                  value: s.id,
                  label: `${s.title} (${new Date(s.startTime).toLocaleDateString()})`,
                })),
              ]}
            />
          )}

          {friends.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-foreground-secondary mb-1.5">
                Invite Collaborators (Connected Partners)
              </label>
              <div className="max-h-36 overflow-y-auto space-y-1 p-2 bg-surface-muted rounded-lg border border-border">
                {friends.map((f) => {
                  const friendUser = f.student;
                  const isSelected = selectedInvitees.includes(f.friendId);
                  return (
                    <button
                      type="button"
                      key={f.id}
                      onClick={() => toggleInvitee(f.friendId)}
                      className={`w-full flex items-center justify-between p-2 rounded-md text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-surface border border-border font-semibold text-foreground'
                          : 'hover:bg-surface-hover text-foreground-secondary'
                      }`}
                    >
                      <span>{friendUser.fullName}</span>
                      {isSelected && <Check className="w-4 h-4 text-primary" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
            <Button variant="ghost" disabled={submitting} onClick={() => setCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={submitting}>
              Create &amp; Enter Room
            </Button>
          </div>
        </form>
      </Dialog>
    </PageContainer>
  );
};
