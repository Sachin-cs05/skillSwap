import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, Send } from 'lucide-react';
import { Alert, Button, ButtonLink, Card, Input } from '../../components/ui/index.js';
import { apiService } from '../../services/api.js';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    setLoading(true);
    try {
      const result = await apiService.auth.forgotPassword(email.trim());
      if (result.error) {
        setError(result.error);
      } else {
        setSubmitted(true);
      }
    } catch {
      setError('Unable to reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-4 py-12 bg-background">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
            Reset Password
          </h1>
          <p className="text-sm text-foreground-secondary">
            Request a single-use password reset link for your SkillSwap account.
          </p>
        </div>

        <Card className="p-6 sm:p-7 space-y-5">
          {error && (
            <Alert variant="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          {submitted ? (
            <div className="space-y-5">
              <Alert variant="success" title="Reset Instructions Dispatched">
                If an account exists for <strong>{email}</strong>, a password reset link has been sent. Single-use links expire after 15 minutes.
              </Alert>

              <ButtonLink
                to="/login"
                variant="secondary"
                className="w-full"
                leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
              >
                Return to Sign In
              </ButtonLink>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Email Address"
                type="email"
                autoComplete="email"
                placeholder="you@university.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                leftIcon={<Mail className="w-4 h-4" />}
                required
                autoFocus
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                isLoading={loading}
                leftIcon={<Send className="w-4 h-4" aria-hidden="true" />}
              >
                Send Reset Link
              </Button>

              <div className="text-center pt-3 border-t border-border">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground-secondary hover:text-foreground"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back to Sign In</span>
                </Link>
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
};
