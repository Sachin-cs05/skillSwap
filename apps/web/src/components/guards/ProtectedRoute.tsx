import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { Spinner } from '../ui/Spinner.js';
import { ButtonLink } from '../ui/Button.js';

interface ProtectedRouteProps {
  children?: React.ReactNode;
  requireVerified?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requireVerified = false,
}) => {
  const { user, loading, sessionExpired } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <Spinner size="lg" label="Authenticating session..." />
      </div>
    );
  }

  if (!user) {
    const redirectUrl = encodeURIComponent(location.pathname + location.search);
    const expiredParam = sessionExpired ? '&expired=1' : '';
    return <Navigate to={`/login?redirect=${redirectUrl}${expiredParam}`} replace />;
  }

  if (requireVerified && !user.isEmailVerified) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 sm:p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 mx-auto rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <Mail className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-foreground">
              Verify your email to continue.
            </h1>
            <p className="text-xs sm:text-sm text-foreground-secondary leading-relaxed">
              Verify your email address to unlock partner discovery, connections, messaging, study sessions, study rooms, collaborative workspaces, and shared resources.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
            <ButtonLink to="/verify-email" className="w-full sm:w-auto" leftIcon={<Mail className="w-4 h-4" />}>
              Verify Email
            </ButtonLink>
            <ButtonLink to="/dashboard" variant="outline" className="w-full sm:w-auto">
              Back to Dashboard
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
