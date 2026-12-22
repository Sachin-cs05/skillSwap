import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { LearningSessionDto } from '@skillswap/shared';
import { apiService } from '../../services/api.js';
import { SessionCard } from '../../components/sessions/SessionCard.js';
import { SessionForm } from '../../components/sessions/SessionForm.js';
import { CalendarView } from '../../components/sessions/CalendarView.js';
import { RescheduleDialog } from '../../components/sessions/RescheduleDialog.js';
import { Alert, Button, Dialog, EmptyState, PageHeader, Tabs } from '../../components/ui/index.js';
import { PageContainer } from '../../layouts/PageContainer.js';
import {
  Calendar,
  Plus,
  Clock,
  Mail,
  History,
  Download,
} from 'lucide-react';

export const SessionsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') || 'upcoming';
  const initialPartnerId = searchParams.get('partnerId') || undefined;

  const validTabs: Array<'upcoming' | 'calendar' | 'invitations' | 'past'> = ['upcoming', 'calendar', 'invitations', 'past'];
  const [activeTab, setActiveTab] = useState<'upcoming' | 'calendar' | 'invitations' | 'past'>(
    validTabs.includes(currentTab as 'upcoming') ? (currentTab as 'upcoming' | 'calendar' | 'invitations' | 'past') : 'upcoming'
  );

  const [sessions, setSessions] = useState<LearningSessionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(Boolean(initialPartnerId));
  const [reschedulingSession, setReschedulingSession] = useState<LearningSessionDto | null>(null);

  const handleExportCalendar = async () => {
    setIsExporting(true);
    setActionFeedback(null);
    try {
      await apiService.calendarExport.downloadCalendarIcs();
    } catch (err: unknown) {
      setActionFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to export calendar (.ics). Please try again.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const fetchSessions = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiService.sessions.list();
      if (res.data) {
        setSessions(res.data);
      } else if (res.error) {
        setError(res.error);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load sessions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  const handleTabChange = (tab: 'upcoming' | 'calendar' | 'invitations' | 'past') => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  // Invitation actions
  const handleAccept = async (sessionId: string) => {
    setActionFeedback(null);
    const res = await apiService.sessions.accept(sessionId);
    if (res.error) {
      setActionFeedback({ variant: 'error', message: res.error });
      return;
    }
    setActionFeedback({ variant: 'success', message: 'Session invitation accepted.' });
    fetchSessions();
  };

  const handleDecline = async (sessionId: string) => {
    setActionFeedback(null);
    const res = await apiService.sessions.decline(sessionId);
    if (res.error) {
      setActionFeedback({ variant: 'error', message: res.error });
      return;
    }
    setActionFeedback({ variant: 'success', message: 'Session invitation declined.' });
    fetchSessions();
  };

  const handleCancelSession = async (sessionId: string) => {
    if (!window.confirm('Are you sure you want to cancel this learning session?')) return;
    setActionFeedback(null);
    const res = await apiService.sessions.cancel(sessionId);
    if (res.error) {
      setActionFeedback({ variant: 'error', message: res.error });
      return;
    }
    setActionFeedback({ variant: 'success', message: 'Learning session cancelled.' });
    fetchSessions();
  };

  const handleCompleteSession = async (sessionId: string) => {
    setActionFeedback(null);
    const res = await apiService.sessions.complete(sessionId);
    if (res.error) {
      setActionFeedback({ variant: 'error', message: res.error });
      return;
    }
    setActionFeedback({ variant: 'success', message: 'Session marked as completed.' });
    fetchSessions();
  };

  const now = new Date();

  // Filter lists based on tab
  const upcomingSessions = sessions.filter(
    (s) => new Date(s.endTime) >= now && ['ACCEPTED', 'PENDING', 'RESCHEDULE_REQUESTED'].includes(s.status)
  );

  const pendingInvitations = sessions.filter(
    (s) => s.status === 'PENDING' && new Date(s.endTime) >= now
  );

  const pastSessions = sessions.filter(
    (s) => new Date(s.endTime) < now || ['COMPLETED', 'DECLINED', 'CANCELLED'].includes(s.status)
  );

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Study Sessions"
        description="Schedule, track invitations, export .ics calendars, and review completed sessions."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
              onClick={handleExportCalendar}
              isLoading={isExporting}
            >
              Export Calendar (.ics)
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
              onClick={() => setIsCreateModalOpen(true)}
            >
              Schedule Session
            </Button>
          </>
        }
      />

      {error && (
        <Alert variant="error">
          <div className="flex items-center justify-between gap-3">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={fetchSessions}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {actionFeedback && (
        <Alert variant={actionFeedback.variant} onClose={() => setActionFeedback(null)}>
          {actionFeedback.message}
        </Alert>
      )}

      <Tabs
        activeTab={activeTab}
        onChange={(tab) => handleTabChange(tab as typeof activeTab)}
        ariaLabel="Study sessions categories"
        tabs={[
          { id: 'upcoming', label: 'Upcoming', icon: <Clock className="w-4 h-4" />, badge: upcomingSessions.length || undefined },
          { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-4 h-4" /> },
          { id: 'invitations', label: 'Invitations', icon: <Mail className="w-4 h-4" />, badge: pendingInvitations.length || undefined },
          { id: 'past', label: 'History', icon: <History className="w-4 h-4" /> },
        ]}
      />

      {/* Tab Contents */}
      {loading ? (
        <div className="py-20 text-center text-foreground-muted text-sm">
          Loading learning sessions...
        </div>
      ) : activeTab === 'calendar' ? (
        <CalendarView
          sessions={sessions}
          onAccept={handleAccept}
          onDecline={handleDecline}
          onCancel={handleCancelSession}
          onOpenReschedule={(s) => setReschedulingSession(s)}
          onComplete={handleCompleteSession}
        />
      ) : activeTab === 'upcoming' ? (
        upcomingSessions.length === 0 ? (
          <EmptyState
            icon={<Calendar className="w-8 h-8" />}
            title="No upcoming sessions"
            description="You have no active upcoming sessions. Schedule a session with one of your connected learning partners!"
            action={{
              label: 'Schedule a Session',
              icon: <Plus className="w-4 h-4" />,
              onClick: () => setIsCreateModalOpen(true),
            }}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {upcomingSessions.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                onAccept={handleAccept}
                onDecline={handleDecline}
                onCancel={handleCancelSession}
                onOpenReschedule={(s) => setReschedulingSession(s)}
                onComplete={handleCompleteSession}
              />
            ))}
          </div>
        )
      ) : activeTab === 'invitations' ? (
        pendingInvitations.length === 0 ? (
          <EmptyState
            icon={<Mail className="w-8 h-8" />}
            title="No pending invitations"
            description="You are all caught up! When partners invite you to learning sessions, they will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pendingInvitations.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                onAccept={handleAccept}
                onDecline={handleDecline}
                onCancel={handleCancelSession}
                onOpenReschedule={(s) => setReschedulingSession(s)}
              />
            ))}
          </div>
        )
      ) : (
        /* Past Sessions Tab */
        pastSessions.length === 0 ? (
          <EmptyState
            icon={<History className="w-8 h-8" />}
            title="No session history yet"
            description="Completed and past study sessions will be recorded here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pastSessions.map((session) => (
              <SessionCard key={session.id} session={session} />
            ))}
          </div>
        )
      )}

      <Dialog
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Schedule Study Session"
        description="Invite connected peers for an online or in-person study block."
        size="xl"
      >
        <SessionForm
          initialInviteeId={initialPartnerId}
          onSuccess={() => {
            setIsCreateModalOpen(false);
            fetchSessions();
          }}
          onCancel={() => setIsCreateModalOpen(false)}
        />
      </Dialog>

      {/* Reschedule Proposal Dialog */}
      {reschedulingSession && (
        <RescheduleDialog
          session={reschedulingSession}
          isOpen={Boolean(reschedulingSession)}
          onClose={() => setReschedulingSession(null)}
          onSuccess={() => fetchSessions()}
        />
      )}
    </PageContainer>
  );
};
