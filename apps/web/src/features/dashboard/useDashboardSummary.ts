import { useCallback, useEffect, useRef, useState } from 'react';
import { apiService } from '../../services/api.js';
import type { DashboardSummaryDto, StudentProfileDto } from '@skillswap/shared';

export interface DashboardActionFeedback {
  variant: 'success' | 'error';
  message: string;
}

export function useDashboardSummary() {
  const [profile, setProfile] = useState<StudentProfileDto | null>(null);
  const [summary, setSummary] = useState<DashboardSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [partialError, setPartialError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<DashboardActionFeedback | null>(null);

  const requestCounterRef = useRef(0);

  const fetchDashboardData = useCallback(async () => {
    const reqId = ++requestCounterRef.current;
    setLoading(true);
    setError(null);
    setPartialError(null);

    try {
      const [profileRes, summaryRes] = await Promise.all([
        apiService.profile.getMyProfile(),
        apiService.dashboard.getSummary(),
      ]);

      // Ignore stale responses if a newer fetch has started
      if (reqId !== requestCounterRef.current) return;

      if (profileRes.data) {
        setProfile(profileRes.data);
      }

      if (summaryRes.data) {
        setSummary(summaryRes.data);
        if (profileRes.error && profileRes.status !== 404) {
          setPartialError('Some profile details could not be loaded. Summary metrics remain available.');
        }
      } else {
        setError(summaryRes.error || 'Unable to load dashboard summary. Please try again.');
      }
    } catch (err: unknown) {
      if (reqId !== requestCounterRef.current) return;
      setError(err instanceof Error ? err.message : 'Unable to load dashboard summary.');
    } finally {
      if (reqId === requestCounterRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleAcceptSession = useCallback(async (sessionId: string) => {
    setActionFeedback(null);
    const res = await apiService.sessions.accept(sessionId);
    if (res.error) {
      setActionFeedback({ variant: 'error', message: res.error });
      return;
    }
    setActionFeedback({ variant: 'success', message: 'Study session accepted.' });
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleDeclineSession = useCallback(async (sessionId: string) => {
    setActionFeedback(null);
    const res = await apiService.sessions.decline(sessionId);
    if (res.error) {
      setActionFeedback({ variant: 'error', message: res.error });
      return;
    }
    setActionFeedback({ variant: 'success', message: 'Study session declined.' });
    fetchDashboardData();
  }, [fetchDashboardData]);

  return {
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
  };
}
