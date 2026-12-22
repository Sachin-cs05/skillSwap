import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, MailCheck, Send } from 'lucide-react';
import { Alert, Button, ButtonLink, Card, Input, Spinner } from '../../components/ui/index.js';
import { apiService } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.js';

export const VerifyEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const { user, refreshUser } = useAuth();

  const [verifying, setVerifying] = useState(Boolean(token));
  const [verified, setVerified] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [resendEmail, setResendEmail] = useState(user?.email || '');
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.email && !resendEmail) {
      setResendEmail(user.email);
    }
  }, [user?.email, resendEmail]);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;
    setVerifying(true);
    setVerifyError(null);

    apiService.auth
      .verifyEmail(token)
      .then((result) => {
        if (cancelled) return;
        if (result.error) {
          setVerifyError(result.error);
        } else {
          setVerified(true);
          refreshUser();
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVerifyError('Unable to validate verification token. Please request a new link.');
        }
      })
      .finally(() => {
        if (!cancelled) setVerifying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, refreshUser]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResendError(null);
    setResendMessage(null);

    if (!resendEmail.trim()) {
      setResendError('Please enter your email address.');
      return;
    }

    setResending(true);
    try {
      const result = await apiService.auth.resendVerification(resendEmail.trim());
      if (result.error) {
        setResendError(result.error);
      } else {
        setResendMessage('Verification link dispatched. Please check your inbox or local development logs.');
      }
    } catch {
      setResendError('Unable to request a verification email right now.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-4 py-12 bg-background">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
            Email Verification
          </h1>
          <p className="text-sm text-foreground-secondary">
            Confirm your email address to unlock discovery, messaging, sessions, and workspaces.
          </p>
        </div>

        <Card className="p-6 sm:p-7 space-y-5">
          {verifying ? (
            <div className="text-center py-8 space-y-3">
              <Spinner size="lg" />
              <p className="text-sm text-foreground-secondary">Validating verification link...</p>
            </div>
          ) : verified ? (
            <div className="text-center space-y-5">
              <div className="w-12 h-12 rounded-full bg-success-subtle border border-success/25 text-success-foreground flex items-center justify-center mx-auto">
                <MailCheck className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-semibold text-foreground">Email Address Verified</h2>
                <p className="text-sm text-foreground-secondary">
                  Your email address has been confirmed. Full collaboration workflows are now available.
                </p>
              </div>
              <ButtonLink
                to="/dashboard"
                variant="primary"
                size="lg"
                className="w-full"
                rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              >
                Continue to Dashboard
              </ButtonLink>
            </div>
          ) : (
            <div className="space-y-5">
              {verifyError && (
                <Alert variant="error" title="Invalid or Expired Token">
                  {verifyError}
                </Alert>
              )}

              {user?.isEmailVerified ? (
                <Alert variant="success" title="Email Already Verified">
                  Your email address is verified and active.
                </Alert>
              ) : (
                <div className="space-y-4">
                  <Alert variant="info">
                    Verification confirms ownership of your email inbox before accessing peer discovery and real-time collaboration.
                  </Alert>

                  {resendMessage && (
                    <Alert variant="success" onClose={() => setResendMessage(null)}>
                      {resendMessage}
                    </Alert>
                  )}

                  {resendError && (
                    <Alert variant="error" onClose={() => setResendError(null)}>
                      {resendError}
                    </Alert>
                  )}

                  <form onSubmit={handleResend} className="space-y-4">
                    <Input
                      label="Account Email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@university.edu"
                      value={resendEmail}
                      onChange={(e) => setResendEmail(e.target.value)}
                      required
                    />

                    <Button
                      type="submit"
                      variant="primary"
                      className="w-full"
                      isLoading={resending}
                      leftIcon={<Send className="w-4 h-4" aria-hidden="true" />}
                    >
                      Resend Verification Email
                    </Button>
                  </form>
                </div>
              )}

              <div className="text-center pt-3 border-t border-border">
                <Link
                  to={user ? '/dashboard' : '/login'}
                  className="text-xs font-medium text-foreground-secondary hover:text-foreground"
                >
                  {user ? 'Return to Dashboard' : 'Back to Sign In'}
                </Link>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
