import React from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Clock,
  BookOpen,
  Compass,
  ArrowRight,
  Mail,
  Plus,
  CheckCircle2,
  User,
  Users,
  UserPlus,
  Layers,
  Sparkles,
  MessageSquare,
  RefreshCw,
  Activity,
  ExternalLink,
} from 'lucide-react';
import {
  Button,
  ButtonLink,
  buttonVariants,
  Alert,
  EmptyState,
  PageHeader,
} from '../../components/ui/index.js';
import { PageContainer } from '../../layouts/PageContainer.js';
import { useAuth } from '../../context/AuthContext.js';
import { useSocket } from '../../context/SocketContext.js';
import { useDashboardSummary } from '../../features/dashboard/useDashboardSummary.js';
import { DashboardSummaryCard } from '../../components/dashboard/DashboardSummaryCard.js';
import { SessionCard } from '../../components/sessions/SessionCard.js';
import { SessionStatusBadge } from '../../components/sessions/SessionStatusBadge.js';
import { ResourceCard } from '../../components/workspace/ResourceCard.js';
import type {
  LearningSessionDto,
} from '@skillswap/shared';

const JOIN_WINDOW_BEFORE_MS = 15 * 60 * 1000;

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function getInitials(name?: string | null): string {
  if (!name) return 'P';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function canJoinSessionNow(session: LearningSessionDto): boolean {
  if (session.status !== 'ACCEPTED') return false;
  const now = Date.now();
  const start = new Date(session.startTime).getTime();
  const end = new Date(session.endTime).getTime();
  return now >= start - JOIN_WINDOW_BEFORE_MS && now <= end;
}

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { isConnected: socketConnected, onlineUsers } = useSocket();
  const {
    profile,
    summary,
    loading,
    error,
    partialError,
    setPartialError,
    actionFeedback,
    setActionFeedback,
    fetchDashboardData,
    handleAcceptSession,
    handleDeclineSession,
  } = useDashboardSummary();

  const isProfileComplete = Boolean(
    profile &&
      profile.college &&
      ((profile.teachingSkills?.length ?? 0) > 0 ||
        (profile.learningGoals?.length ?? 0) > 0 ||
        Boolean(profile.bio?.trim()))
  );
  const isPartnerFound = (summary?.connectionsCount ?? 0) > 0;
  const isSessionScheduled =
    ((summary?.upcomingSessionsCount ?? 0) + (summary?.completedSessionsCount ?? 0)) > 0;
  const allStepsComplete = Boolean(summary) && isProfileComplete && isPartnerFound && isSessionScheduled;

  const firstName = user?.fullName?.trim().split(' ')[0] || 'Student';

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={new Date().toLocaleDateString('en-US', {
          weekday: 'long',
          month: 'short',
          day: 'numeric',
        })}
        actions={
          <>
            <ButtonLink to="/sessions" variant="primary" size="sm" leftIcon={<Calendar className="w-3.5 h-3.5" aria-hidden="true" />}>
              Schedule Session
            </ButtonLink>
            <ButtonLink to="/workspace" variant="secondary" size="sm" leftIcon={<BookOpen className="w-3.5 h-3.5" aria-hidden="true" />}>
              Resources
            </ButtonLink>
            <ButtonLink to="/discover" variant="outline" size="sm" leftIcon={<Compass className="w-3.5 h-3.5" aria-hidden="true" />}>
              Find Partners
            </ButtonLink>
          </>
        }
      />

      {/* Email Verification Warning */}
      {user && !user.isEmailVerified && (
        <Alert variant="warning" title="Email Verification Required">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <span>
              Verify your email to continue. Confirm your email address to unlock partner discovery, messaging, study sessions, and collaborative workspaces.
            </span>
            <ButtonLink to="/verify-email" size="sm" variant="outline" leftIcon={<Mail className="w-3.5 h-3.5" aria-hidden="true" />}>
              Verify Email
            </ButtonLink>
          </div>
        </Alert>
      )}

      {/* Error & Partial Error States */}
      {error && (
        <Alert variant="error" title="Unable to load dashboard">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{error}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={fetchDashboardData}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {partialError && !error && (
        <Alert variant="warning" onClose={() => setPartialError(null)}>
          {partialError}
        </Alert>
      )}

      {actionFeedback && (
        <Alert
          variant={actionFeedback.variant}
          onClose={() => setActionFeedback(null)}
        >
          {actionFeedback.message}
        </Alert>
      )}

      {/* 4 Real Overview Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardSummaryCard
          title="Completed Study Hours"
          loading={loading}
          value={summary ? `${summary.totalStudyHours}h` : '—'}
          subtitle={
            summary
              ? summary.completedSessionsCount > 0
                ? 'Completed scheduled study time'
                : 'No completed sessions yet'
              : 'Unavailable'
          }
          icon={<Clock className="w-4 h-4 text-foreground" />}
        />

        <DashboardSummaryCard
          title="Collaborative Sessions"
          loading={loading}
          value={summary ? summary.completedSessionsCount : '—'}
          subtitle={
            summary
              ? `${summary.upcomingSessionsCount} upcoming scheduled`
              : 'Unavailable'
          }
          icon={<Users className="w-4 h-4 text-foreground" />}
        />

        <DashboardSummaryCard
          title="Peer Requests"
          loading={loading}
          value={summary ? summary.pendingConnectionRequestsCount : '—'}
          subtitle={
            summary
              ? `${summary.outgoingConnectionRequestsCount} outgoing · ${summary.connectionsCount} connected`
              : 'Unavailable'
          }
          icon={<UserPlus className="w-4 h-4 text-foreground" />}
        />

        <DashboardSummaryCard
          title="Active Workspaces"
          loading={loading}
          value={summary ? summary.activeWorkspacesCount : '—'}
          subtitle={
            summary
              ? `${summary.activeCodeWorkspacesCount} code · ${summary.activeStudyRoomsCount} study rooms`
              : 'Unavailable'
          }
          icon={<Layers className="w-4 h-4 text-foreground" />}
        />
      </div>

      {/* Onboarding Checklist for incomplete accounts */}
      {!loading && summary && !allStepsComplete && (
        <div className="rounded-xl border border-border bg-card p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-surface-hover text-foreground text-xs font-semibold mb-1 border border-border">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Onboarding Setup</span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
                Complete your peer profile setup
              </h2>
              <p className="text-xs text-foreground-secondary mt-0.5">
                Finish these milestones to discover study partners and schedule sessions.
              </p>
            </div>
            <div className="text-xs font-mono font-medium px-3 py-1 rounded-lg bg-surface-hover text-foreground border border-border">
              {[isProfileComplete, isPartnerFound, isSessionScheduled].filter(Boolean).length} / 3 complete
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <Link
              to="/profile/edit"
              className="group p-4 rounded-lg border border-border bg-background hover:border-border-strong transition-colors flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between">
                <div className="p-2 rounded-md bg-surface-hover text-foreground border border-border">
                  <User className="w-4 h-4" />
                </div>
                {isProfileComplete ? (
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    <CheckCircle2 className="w-3 h-3" /> Done
                  </span>
                ) : (
                  <span className="text-[11px] font-mono text-foreground-muted bg-surface-hover px-2 py-0.5 rounded border border-border">
                    Step 1
                  </span>
                )}
              </div>
              <div>
                <h4 className="font-semibold text-xs sm:text-sm text-foreground">
                  1. Complete your learning profile
                </h4>
                <p className="text-xs text-foreground-muted mt-1 leading-relaxed">
                  Add your college, teaching skills, and subjects to learn.
                </p>
              </div>
            </Link>

            <Link
              to="/discover"
              className="group p-4 rounded-lg border border-border bg-background hover:border-border-strong transition-colors flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between">
                <div className="p-2 rounded-md bg-surface-hover text-foreground border border-border">
                  <Compass className="w-4 h-4" />
                </div>
                {isPartnerFound ? (
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    <CheckCircle2 className="w-3 h-3" /> Done
                  </span>
                ) : (
                  <span className="text-[11px] font-mono text-foreground-muted bg-surface-hover px-2 py-0.5 rounded border border-border">
                    Step 2
                  </span>
                )}
              </div>
              <div>
                <h4 className="font-semibold text-xs sm:text-sm text-foreground">
                  2. Find your first study partner
                </h4>
                <p className="text-xs text-foreground-muted mt-1 leading-relaxed">
                  Send a connection request and get matched with peers.
                </p>
              </div>
            </Link>

            <Link
              to="/sessions"
              className="group p-4 rounded-lg border border-border bg-background hover:border-border-strong transition-colors flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between">
                <div className="p-2 rounded-md bg-surface-hover text-foreground border border-border">
                  <Calendar className="w-4 h-4" />
                </div>
                {isSessionScheduled ? (
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    <CheckCircle2 className="w-3 h-3" /> Done
                  </span>
                ) : (
                  <span className="text-[11px] font-mono text-foreground-muted bg-surface-hover px-2 py-0.5 rounded border border-border">
                    Step 3
                  </span>
                )}
              </div>
              <div>
                <h4 className="font-semibold text-xs sm:text-sm text-foreground">
                  3. Schedule your first session
                </h4>
                <p className="text-xs text-foreground-muted mt-1 leading-relaxed">
                  Pick a time to study, collaborate on code, or review material.
                </p>
              </div>
            </Link>
          </div>
        </div>
      )}

      {/* 2-Column Section: Real Upcoming Sessions & Real Recent Messages */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left Column: Upcoming Study Sessions */}
        <div className="bg-card border border-border rounded-xl p-5 sm:p-6 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h2 className="text-sm font-bold text-foreground">
                Upcoming Study Sessions
              </h2>
              <Link
                to="/sessions"
                className="text-xs font-semibold text-foreground-secondary hover:text-foreground hover:underline"
              >
                View all
              </Link>
            </div>

            {loading ? (
              <div className="space-y-3" aria-busy="true">
                {[1, 2].map((i) => (
                  <div key={i} className="h-16 rounded-lg bg-surface-hover animate-pulse" />
                ))}
              </div>
            ) : error && !summary ? (
              <p className="text-xs text-foreground-muted py-6 text-center">
                Upcoming sessions could not be loaded.
              </p>
            ) : summary?.upcomingSessions && summary.upcomingSessions.length > 0 ? (
              <div className="space-y-2.5">
                {summary.upcomingSessions.slice(0, 4).map((session) => {
                  const startDate = new Date(session.startTime);
                  const endDate = new Date(session.endTime);
                  const durationMins = Math.max(
                    1,
                    Math.round((endDate.getTime() - startDate.getTime()) / 60000)
                  );
                  const joinable = canJoinSessionNow(session);
                  const organizerLabel =
                    session.organizerName ||
                    session.participants?.find((p) => p.role === 'ORGANIZER')?.fullName ||
                    'Organizer';

                  return (
                    <div
                      key={session.id}
                      className="p-3.5 rounded-lg bg-background border border-border hover:border-border-strong flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
                            {session.title}
                          </span>
                          <SessionStatusBadge status={session.status} size="sm" />
                        </div>
                        <div className="text-xs text-foreground-secondary truncate">
                          {session.topic}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-foreground-muted flex-wrap">
                          <span>
                            {startDate.toLocaleDateString([], { month: 'short', day: 'numeric' })} •{' '}
                            {startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span>•</span>
                          <span>{durationMins} mins</span>
                          <span>•</span>
                          <span>Host: {organizerLabel}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {joinable && session.meetingUrl ? (
                          session.meetingUrl.startsWith('http') ? (
                            <a
                              href={session.meetingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={buttonVariants({ variant: 'accent', size: 'sm' })}
                            >
                              <span>Join</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          ) : (
                            <ButtonLink to={session.meetingUrl} variant="accent" size="sm">
                              Join
                            </ButtonLink>
                          )
                        ) : (
                          <ButtonLink to={`/sessions/${session.id}`} variant="secondary" size="sm">
                            {session.status === 'PENDING' ? 'Respond' : 'View'}
                          </ButtonLink>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={<Calendar className="w-6 h-6" />}
                title="No upcoming sessions yet"
                description="Schedule a study block with one of your connected peers."
                action={{
                  label: 'Schedule Session',
                  href: '/sessions',
                  icon: <Plus className="w-4 h-4" />,
                  variant: 'outline',
                }}
              />
            )}
          </div>
        </div>

        {/* Right Column: Genuine Recent Messages */}
        <div className="bg-card border border-border rounded-xl p-5 sm:p-6 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h2 className="text-sm font-bold text-foreground">
                Recent Messages
              </h2>
              <Link
                to="/chat"
                className="text-xs font-semibold text-foreground-secondary hover:text-foreground hover:underline"
              >
                Open Chat
              </Link>
            </div>

            {loading ? (
              <div className="space-y-3" aria-busy="true">
                {[1, 2].map((i) => (
                  <div key={i} className="h-14 rounded-lg bg-surface-hover animate-pulse" />
                ))}
              </div>
            ) : error && !summary ? (
              <p className="text-xs text-foreground-muted py-6 text-center">
                Recent conversations could not be loaded.
              </p>
            ) : summary?.recentConversations && summary.recentConversations.length > 0 ? (
              <div className="space-y-2.5">
                {summary.recentConversations.map((conv) => {
                  const isOnline = socketConnected && (onlineUsers.has(conv.participant.id) || conv.participant.isOnline);
                  const preview = conv.lastMessage
                    ? conv.lastMessage.type === 'CODE'
                      ? 'Shared a code snippet'
                      : conv.lastMessage.content
                    : 'No messages yet';

                  return (
                    <Link
                      key={conv.id}
                      to={`/chat?conversationId=${encodeURIComponent(conv.id)}`}
                      className="flex items-center gap-3 p-3 rounded-lg bg-background border border-border hover:border-border-strong transition-colors"
                    >
                      <div className="relative shrink-0">
                        {conv.participant.avatarUrl ? (
                          <img
                            src={conv.participant.avatarUrl}
                            alt={conv.participant.fullName}
                            className="w-9 h-9 rounded-full object-cover border border-border"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-surface-hover border border-border flex items-center justify-center font-bold text-xs text-foreground">
                            {getInitials(conv.participant.fullName)}
                          </div>
                        )}
                        {isOnline && (
                          <span
                            title="Online"
                            className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-background"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
                            {conv.participant.fullName}
                          </span>
                          <span className="text-[11px] text-foreground-muted shrink-0">
                            {formatRelativeTime(conv.lastMessage?.createdAt || conv.updatedAt)}
                          </span>
                        </div>
                        <p className="text-xs text-foreground-secondary truncate mt-0.5">
                          {preview}
                        </p>
                      </div>

                      {conv.unreadCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-foreground text-background shrink-0">
                          {conv.unreadCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={<MessageSquare className="w-6 h-6" />}
                title="Your conversations will appear here"
                description="Connect with a study partner to start messaging."
                action={{
                  label: 'Find Partners',
                  href: '/discover',
                  icon: <Compass className="w-4 h-4" />,
                  variant: 'outline',
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Pending Session Invitations Alert Section if any */}
      {summary?.pendingInvitations && summary.pendingInvitations.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-surface-hover text-foreground border border-border">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  Pending Session Invitations ({summary.pendingInvitations.length})
                </h3>
                <p className="text-xs text-foreground-muted">
                  Respond to your partners to confirm upcoming study meetups
                </p>
              </div>
            </div>
            <ButtonLink
              to="/sessions?tab=invitations"
              variant="ghost"
              size="sm"
              rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
            >
              View All
            </ButtonLink>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {summary.pendingInvitations.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                onAccept={handleAcceptSession}
                onDecline={handleDeclineSession}
              />
            ))}
          </div>
        </div>
      )}

      {/* Workspace Resources, Recent Activity & Skills Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-foreground">Recent Workspace Resources</h2>
              <p className="text-xs text-foreground-muted">Study notes, code snippets, and shared files</p>
            </div>
            <ButtonLink
              to="/workspace"
              variant="ghost"
              size="sm"
              rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
            >
              Open Resources
            </ButtonLink>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" aria-busy="true">
              {[1, 2].map((i) => (
                <div key={i} className="h-32 rounded-xl bg-surface-hover animate-pulse" />
              ))}
            </div>
          ) : !summary?.recentResources || summary.recentResources.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-6 h-6" />}
              title="No resources yet"
              description="Your workspace is empty. Create study notes, external links, or code snippets to share."
              action={{
                label: 'Create Resource',
                href: '/workspace',
                icon: <Plus className="w-4 h-4" />,
                variant: 'outline',
              }}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {summary.recentResources.slice(0, 4).map((resource) => (
                <ResourceCard key={resource.id} resource={resource} />
              ))}
            </div>
          )}

          {/* Genuine Recent Activity Feed */}
          {!loading && summary && (
            <div className="bg-card border border-border rounded-xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-foreground" />
                <h3 className="text-sm font-bold text-foreground">Recent Activity</h3>
              </div>
              {summary.recentActivity.length > 0 ? (
                <ul className="space-y-2.5">
                  {summary.recentActivity.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start justify-between gap-3 text-xs border-b border-border/60 last:border-b-0 pb-2 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-foreground truncate">{item.title}</p>
                        {item.description && (
                          <p className="text-foreground-muted truncate">{item.description}</p>
                        )}
                      </div>
                      <span className="text-[11px] text-foreground-muted shrink-0">
                        {formatRelativeTime(item.timestamp)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-foreground-muted">
                  No recent activity recorded yet.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Profile Skills & Goals Card */}
        <div className="bg-card border border-border rounded-xl p-5 sm:p-6 space-y-4 shadow-xs self-start">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">Skills &amp; Goals</h3>
            <Link
              to="/profile/edit"
              className="text-xs font-semibold text-foreground-secondary hover:text-foreground hover:underline"
            >
              Edit
            </Link>
          </div>

          <div className="space-y-4">
            <div>
              <span className="text-[11px] font-semibold text-foreground-muted uppercase tracking-wider block mb-2">
                Skills You Teach ({profile?.teachingSkills?.length ?? 0})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {profile?.teachingSkills && profile.teachingSkills.length > 0 ? (
                  profile.teachingSkills.map((s) => (
                    <span
                      key={s.id}
                      className="px-2 py-0.5 rounded text-xs bg-surface-hover text-foreground border border-border font-medium"
                    >
                      {s.name}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-foreground-muted">No teaching skills added yet</span>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-border">
              <span className="text-[11px] font-semibold text-foreground-muted uppercase tracking-wider block mb-2">
                Skills You Want to Learn ({profile?.learningGoals?.length ?? 0})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {profile?.learningGoals && profile.learningGoals.length > 0 ? (
                  profile.learningGoals.map((g) => (
                    <span
                      key={g.id}
                      className="px-2 py-0.5 rounded text-xs bg-background text-foreground border border-border font-medium"
                    >
                      {g.name}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-foreground-muted">No learning goals added yet</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageContainer>
  );
};
