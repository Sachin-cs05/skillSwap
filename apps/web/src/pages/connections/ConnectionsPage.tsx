import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import type {
  FriendConnectionDto,
  FriendRequestDto,
  SavedPartnerDto,
  UserBlockDto,
  StudentSearchItem,
  SkillExchangeDto,
} from '@skillswap/shared';
import {
  ArrowLeftRight,
  Bookmark,
  Calendar,
  Check,
  ExternalLink,
  GraduationCap,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  FormLabel,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Tabs,
} from '../../components/ui/index.js';
import { PageContainer } from '../../layouts/PageContainer.js';
import { StudentProfileModal } from '../../components/connections/StudentProfileModal.js';
import { SkillExchangeModal } from '../../components/connections/SkillExchangeModal.js';
import { useAuth } from '../../context/AuthContext.js';
import { api } from '../../services/api.js';

export const ConnectionsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'friends' | 'requests' | 'exchanges' | 'saved' | 'blocked'>('friends');
  const [requestsSubTab, setRequestsSubTab] = useState<'incoming' | 'outgoing'>('incoming');

  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [friends, setFriends] = useState<FriendConnectionDto[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestDto[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestDto[]>([]);
  const [exchanges, setExchanges] = useState<SkillExchangeDto[]>([]);
  const [savedPartners, setSavedPartners] = useState<SavedPartnerDto[]>([]);
  const [blockedStudents, setBlockedStudents] = useState<UserBlockDto[]>([]);

  const [selectedStudent, setSelectedStudent] = useState<StudentSearchItem | null>(null);
  const [exchangeTarget, setExchangeTarget] = useState<StudentSearchItem | null>(null);
  const [counterTarget, setCounterTarget] = useState<SkillExchangeDto | null>(null);
  const [counterTime, setCounterTime] = useState('');
  const [counterDuration, setCounterDuration] = useState(60);
  const [counterNotes, setCounterNotes] = useState('');
  const [unfriendConfirmTarget, setUnfriendConfirmTarget] = useState<{ id: string; name: string } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchTabContent = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (activeTab === 'friends') {
      const res = await api.connections.getFriends(searchQuery || undefined);
      setLoading(false);
      if (res.error) setError(res.error);
      else if (res.data) setFriends(res.data);
    } else if (activeTab === 'requests') {
      const [inRes, outRes] = await Promise.all([
        api.connections.getIncomingRequests(),
        api.connections.getOutgoingRequests(),
      ]);
      setLoading(false);
      if (inRes.error || outRes.error) {
        setError(inRes.error || outRes.error);
      }
      if (inRes.data) setIncomingRequests(inRes.data);
      if (outRes.data) setOutgoingRequests(outRes.data);
    } else if (activeTab === 'exchanges') {
      const res = await api.skillExchanges.list();
      setLoading(false);
      if (res.error) setError(res.error);
      else if (res.data) setExchanges(res.data);
    } else if (activeTab === 'saved') {
      const res = await api.savedPartners.getSavedPartners();
      setLoading(false);
      if (res.error) setError(res.error);
      else if (res.data) setSavedPartners(res.data);
    } else if (activeTab === 'blocked') {
      const res = await api.blocks.getBlockedStudents();
      setLoading(false);
      if (res.error) setError(res.error);
      else if (res.data) setBlockedStudents(res.data);
    }
  }, [activeTab, searchQuery]);

  useEffect(() => {
    fetchTabContent();
  }, [fetchTabContent]);

  const handleAcceptRequest = async (requestId: string) => {
    setActionLoading(true);
    setError(null);
    const res = await api.connections.acceptRequest(requestId);
    setActionLoading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
    fetchTabContent();
  };

  const handleDeclineRequest = async (requestId: string) => {
    setActionLoading(true);
    setError(null);
    const res = await api.connections.declineRequest(requestId);
    setActionLoading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
  };

  const handleCancelOutgoing = async (requestId: string) => {
    setActionLoading(true);
    setError(null);
    const res = await api.connections.cancelRequest(requestId);
    setActionLoading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setOutgoingRequests((prev) => prev.filter((r) => r.id !== requestId));
  };

  const handleConfirmRemoveFriend = async () => {
    if (!unfriendConfirmTarget) return;
    setActionLoading(true);
    setError(null);
    const res = await api.connections.removeFriend(unfriendConfirmTarget.id);
    setActionLoading(false);
    if (res.error) {
      setError(res.error);
      setUnfriendConfirmTarget(null);
      return;
    }
    setFriends((prev) => prev.filter((f) => f.id !== unfriendConfirmTarget.id));
    setUnfriendConfirmTarget(null);
  };

  const handleRemoveSaved = async (studentId: string) => {
    setActionLoading(true);
    setError(null);
    const res = await api.savedPartners.removeSavedPartner(studentId);
    setActionLoading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setSavedPartners((prev) => prev.filter((s) => s.savedStudentId !== studentId));
  };

  const handleUnblock = async (studentId: string) => {
    setActionLoading(true);
    setError(null);
    const res = await api.blocks.unblockStudent(studentId);
    setActionLoading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setBlockedStudents((prev) => prev.filter((b) => b.blockedId !== studentId));
  };

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Connections"
        description="Manage connected study partners, pending requests, saved bookmarks, and blocked accounts."
        actions={
          <Button
            variant="outline"
            size="icon"
            onClick={fetchTabContent}
            disabled={loading}
            aria-label="Refresh connections"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </Button>
        }
      />

      {error && (
        <Alert variant="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Tabs
        activeTab={activeTab}
        onChange={(tab) => setActiveTab(tab as typeof activeTab)}
        ariaLabel="Connections categories"
        tabs={[
          { id: 'friends', label: 'Connected', icon: <Users className="w-4 h-4" />, badge: friends.length || undefined },
          { id: 'requests', label: 'Requests', icon: <UserPlus className="w-4 h-4" />, badge: incomingRequests.length || undefined },
          {
            id: 'exchanges',
            label: 'Skill Exchanges',
            icon: <ArrowLeftRight className="w-4 h-4" />,
            badge:
              exchanges.filter(
                (ex) =>
                  (ex.status === 'PENDING' && ex.recipientId === user?.id) ||
                  (ex.status === 'COUNTER_PROPOSED' && ex.respondedById !== user?.id)
              ).length || undefined,
          },
          { id: 'saved', label: 'Saved', icon: <Bookmark className="w-4 h-4" />, badge: savedPartners.length || undefined },
          { id: 'blocked', label: 'Blocked', icon: <ShieldAlert className="w-4 h-4" /> },
        ]}
      />

      {/* Connected Students Tab */}
      {activeTab === 'friends' && (
        <div className="space-y-5">
          <div className="max-w-md">
            <Input
              aria-label="Search connected students"
              placeholder="Search connected students..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
              {[...Array(3)].map((_, i) => (
                <Card key={i} className="p-5 h-44 space-y-3">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </Card>
              ))}
            </div>
          ) : friends.length === 0 ? (
            <EmptyState
              icon={<Users className="w-6 h-6" />}
              title="No connected partners yet"
              description="Explore compatible study partners in Discover to send connection requests."
              action={{ label: 'Find Study Partners', href: '/discover' }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {friends.map((item) => (
                <Card key={item.id} className="p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={item.student.avatarUrl} name={item.student.fullName} size="md" />
                        <div className="min-w-0">
                          <h3 className="font-semibold text-foreground text-sm truncate">
                            {item.student.fullName}
                          </h3>
                          <p className="flex items-center gap-1 text-xs text-foreground-secondary truncate">
                            <GraduationCap className="w-3.5 h-3.5 text-foreground-muted shrink-0" aria-hidden="true" />
                            <span className="truncate">{item.student.college}</span>
                          </p>
                          <p className="text-xs text-foreground-muted truncate">
                            {item.student.branch} · {item.student.semester}
                          </p>
                        </div>
                      </div>

                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => navigate(`/chat?userId=${encodeURIComponent(item.student.id)}`)}
                        aria-label={`Message ${item.student.fullName}`}
                        title="Message"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </Button>
                    </div>

                    {item.student.teachingSkills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.student.teachingSkills.slice(0, 3).map((s, idx) => (
                          <Badge key={idx} variant="neutral" size="sm">
                            {s.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedStudent(item.student)}
                        leftIcon={<ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />}
                      >
                        Profile
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setExchangeTarget(item.student)}
                        leftIcon={<ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />}
                      >
                        Exchange
                      </Button>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setUnfriendConfirmTarget({ id: item.id, name: item.student.fullName })}
                      leftIcon={<UserMinus className="w-3.5 h-3.5" aria-hidden="true" />}
                      className="text-foreground-secondary hover:text-danger-foreground"
                    >
                      Remove
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Requests Tab (Incoming / Outgoing) */}
      {activeTab === 'requests' && (
        <div className="space-y-5">
          <Tabs
            activeTab={requestsSubTab}
            onChange={(tab) => setRequestsSubTab(tab as 'incoming' | 'outgoing')}
            ariaLabel="Request direction"
            tabs={[
              { id: 'incoming', label: 'Incoming', badge: incomingRequests.length },
              { id: 'outgoing', label: 'Outgoing', badge: outgoingRequests.length },
            ]}
          />

          {requestsSubTab === 'incoming' ? (
            incomingRequests.length === 0 ? (
              <EmptyState
                icon={<UserPlus className="w-6 h-6" />}
                title="No incoming requests"
                description="Incoming study partner invitations will appear here."
                action={{ label: 'Discover Partners', href: '/discover', variant: 'outline' }}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {incomingRequests.map((req) => (
                  <Card key={req.id} className="p-5 space-y-4">
                    <div className="flex items-center gap-3">
                      <Avatar src={req.sender.avatarUrl} name={req.sender.fullName} size="md" />
                      <div className="min-w-0">
                        <h3 className="font-semibold text-foreground text-sm truncate">
                          {req.sender.fullName}
                        </h3>
                        <p className="text-xs text-foreground-muted truncate">{req.sender.college}</p>
                      </div>
                    </div>

                    {req.sender.teachingSkills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {req.sender.teachingSkills.slice(0, 3).map((s, idx) => (
                          <Badge key={idx} variant="neutral" size="sm">
                            {s.name}
                          </Badge>
                        ))}
                      </div>
                    )}

                    <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        isLoading={actionLoading}
                        onClick={() => handleDeclineRequest(req.id)}
                      >
                        Decline
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={actionLoading}
                        onClick={() => handleAcceptRequest(req.id)}
                        leftIcon={<Check className="w-3.5 h-3.5" aria-hidden="true" />}
                      >
                        Accept
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )
          ) : outgoingRequests.length === 0 ? (
            <EmptyState
              icon={<UserPlus className="w-6 h-6" />}
              title="No outgoing requests"
              description="Connection requests you send to other students appear here until accepted."
              action={{ label: 'Discover Partners', href: '/discover', variant: 'outline' }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {outgoingRequests.map((req) => (
                <Card key={req.id} className="p-5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={req.receiver.avatarUrl} name={req.receiver.fullName} size="md" />
                    <div className="min-w-0">
                      <h3 className="font-semibold text-foreground text-sm truncate">
                        {req.receiver.fullName}
                      </h3>
                      <p className="text-xs text-foreground-muted truncate">{req.receiver.college}</p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    isLoading={actionLoading}
                    onClick={() => handleCancelOutgoing(req.id)}
                    leftIcon={<X className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Cancel
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Skill Exchanges Tab */}
      {activeTab === 'exchanges' && (
        <div className="space-y-4">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy="true">
              {[...Array(2)].map((_, i) => (
                <Card key={i} className="p-5 h-44 space-y-3">
                  <Skeleton className="h-5 w-1/2" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/3" />
                </Card>
              ))}
            </div>
          ) : exchanges.length === 0 ? (
            <EmptyState
              icon={<ArrowLeftRight className="w-6 h-6" />}
              title="No skill exchanges yet"
              description="Propose a structured skill exchange from any connected partner card to schedule a mutual learning session."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {exchanges.map((ex) => {
                const isProposer = ex.proposerId === user?.id;
                const partnerName = isProposer ? ex.recipientName : ex.proposerName;
                const canRespond =
                  (ex.status === 'PENDING' && !isProposer) ||
                  (ex.status === 'COUNTER_PROPOSED' && ex.respondedById !== user?.id);
                const canCancel =
                  (isProposer && ['PENDING', 'COUNTER_PROPOSED'].includes(ex.status)) ||
                  ex.status === 'ACCEPTED';
                const effectiveTime = ex.counterStartTime || ex.proposedStartTime;
                const effectiveDuration = ex.counterDurationMinutes || ex.durationMinutes;

                return (
                  <Card key={ex.id} className="p-5 space-y-3 flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-foreground-muted">
                            {isProposer ? `To ${partnerName}` : `From ${partnerName}`}
                          </p>
                          <h3 className="text-sm font-semibold text-foreground">
                            {ex.offeredSkill.name} ↔ {ex.requestedSkill.name}
                          </h3>
                        </div>
                        <Badge
                          variant={
                            ex.status === 'ACCEPTED' || ex.status === 'COMPLETED'
                              ? 'success'
                              : ex.status === 'DECLINED' || ex.status === 'CANCELLED'
                                ? 'danger'
                                : 'warning'
                          }
                          size="sm"
                        >
                          {ex.status.replace('_', ' ')}
                        </Badge>
                      </div>

                      <p className="text-xs text-foreground-secondary leading-relaxed">{ex.objectives}</p>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-foreground-muted">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {new Date(effectiveTime).toLocaleString()} ({effectiveDuration} min)
                        </span>
                      </div>

                      {ex.counterNotes && (
                        <p className="text-xs text-foreground-secondary bg-surface-muted p-2 rounded border border-border-subtle">
                          Counter-proposal note: {ex.counterNotes}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-border flex flex-wrap items-center gap-2">
                      {canRespond && (
                        <>
                          <Button
                            size="sm"
                            variant="primary"
                            isLoading={actionLoading}
                            onClick={async () => {
                              setActionLoading(true);
                              const res = await api.skillExchanges.accept(ex.id);
                              setActionLoading(false);
                              if (res.error) setError(res.error);
                              else void fetchTabContent();
                            }}
                          >
                            Accept & Schedule
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={actionLoading}
                            onClick={() => {
                              setCounterTarget(ex);
                              setCounterDuration(effectiveDuration);
                              setCounterNotes('');
                              const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
                              const pad = (n: number) => String(n).padStart(2, '0');
                              setCounterTime(
                                `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
                              );
                            }}
                          >
                            Counter-Propose
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={actionLoading}
                            onClick={async () => {
                              setActionLoading(true);
                              const res = await api.skillExchanges.decline(ex.id);
                              setActionLoading(false);
                              if (res.error) setError(res.error);
                              else void fetchTabContent();
                            }}
                          >
                            Decline
                          </Button>
                        </>
                      )}

                      {ex.linkedSessionId && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/sessions/${ex.linkedSessionId}`)}
                        >
                          Open Linked Session
                        </Button>
                      )}

                      {canCancel && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={actionLoading}
                          onClick={async () => {
                            setActionLoading(true);
                            const res = await api.skillExchanges.cancel(ex.id);
                            setActionLoading(false);
                            if (res.error) setError(res.error);
                            else void fetchTabContent();
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Saved Partners Tab */}
      {activeTab === 'saved' && (
        <div>
          {savedPartners.length === 0 ? (
            <EmptyState
              icon={<Bookmark className="w-6 h-6" />}
              title="No saved partners"
              description="Bookmark potential study partners in Discover to review them here later."
              action={{ label: 'Discover Students', href: '/discover' }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {savedPartners.map((item) => (
                <Card key={item.id} className="p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <Avatar src={item.student.avatarUrl} name={item.student.fullName} size="md" />
                      <div className="min-w-0">
                        <h3 className="font-semibold text-foreground text-sm truncate">
                          {item.student.fullName}
                        </h3>
                        <p className="text-xs text-foreground-muted truncate">{item.student.college}</p>
                      </div>
                    </div>
                    {item.notes && (
                      <p className="text-xs text-foreground-secondary bg-surface-muted p-2.5 rounded-lg border border-border-subtle">
                        &ldquo;{item.notes}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedStudent(item.student)}
                      leftIcon={<ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Profile
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      isLoading={actionLoading}
                      onClick={() => handleRemoveSaved(item.savedStudentId)}
                      className="text-danger-foreground"
                    >
                      Remove
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Blocked Students Tab */}
      {activeTab === 'blocked' && (
        <div>
          {blockedStudents.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="w-6 h-6" />}
              title="No blocked accounts"
              description="Students you block cannot send requests, message you, or view shared collaboration spaces."
            />
          ) : (
            <div className="max-w-2xl space-y-3">
              {blockedStudents.map((item) => (
                <Card key={item.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground text-sm truncate">
                      {item.blockedStudent.fullName}
                    </p>
                    <p className="text-xs text-foreground-muted">
                      Blocked on {new Date(item.createdAt).toLocaleDateString()}
                    </p>
                    {item.reason && (
                      <p className="text-xs text-foreground-secondary mt-0.5">
                        Reason: {item.reason}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    isLoading={actionLoading}
                    onClick={() => handleUnblock(item.blockedId)}
                  >
                    Unblock
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {selectedStudent && (
        <StudentProfileModal
          student={selectedStudent}
          isOpen={Boolean(selectedStudent)}
          onClose={() => setSelectedStudent(null)}
          onActionComplete={fetchTabContent}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(unfriendConfirmTarget)}
        onClose={() => setUnfriendConfirmTarget(null)}
        onConfirm={handleConfirmRemoveFriend}
        title="Remove Connection?"
        description={`Remove ${unfriendConfirmTarget?.name || 'this student'} from your connected study partners? You can reconnect later by sending a new request.`}
        confirmLabel="Remove Connection"
        variant="danger"
        isLoading={actionLoading}
      />
      {exchangeTarget && (
        <SkillExchangeModal
          recipient={exchangeTarget}
          isOpen={Boolean(exchangeTarget)}
          onClose={() => setExchangeTarget(null)}
          onCreated={() => {
            setActiveTab('exchanges');
          }}
        />
      )}

      {counterTarget && (
        <Dialog
          isOpen={Boolean(counterTarget)}
          onClose={() => setCounterTarget(null)}
          title="Counter-Propose Schedule"
          size="sm"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setActionLoading(true);
              const res = await api.skillExchanges.counterPropose(counterTarget.id, {
                counterStartTime: new Date(counterTime).toISOString(),
                counterDurationMinutes: counterDuration,
                counterNotes: counterNotes.trim() || undefined,
              });
              setActionLoading(false);
              if (res.error) setError(res.error);
              else {
                setCounterTarget(null);
                void fetchTabContent();
              }
            }}
            className="space-y-4"
          >
            <div>
              <FormLabel htmlFor="counter-time" required>
                Suggested date & time
              </FormLabel>
              <Input
                id="counter-time"
                type="datetime-local"
                value={counterTime}
                onChange={(e) => setCounterTime(e.target.value)}
                required
              />
            </div>
            <div>
              <FormLabel htmlFor="counter-duration" required>
                Duration
              </FormLabel>
              <Select
                id="counter-duration"
                value={String(counterDuration)}
                onChange={(e) => setCounterDuration(Number(e.target.value))}
                options={[
                  { value: '30', label: '30 minutes' },
                  { value: '45', label: '45 minutes' },
                  { value: '60', label: '60 minutes' },
                  { value: '90', label: '90 minutes' },
                ]}
              />
            </div>
            <div>
              <FormLabel htmlFor="counter-note">Note</FormLabel>
              <Input
                id="counter-note"
                value={counterNotes}
                onChange={(e) => setCounterNotes(e.target.value)}
                placeholder="Reason for new time"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCounterTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" isLoading={actionLoading}>
                Send Counter-Proposal
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </PageContainer>
  );
};
