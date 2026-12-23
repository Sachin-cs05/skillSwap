import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Mail } from 'lucide-react';
import { Alert, Button, Card, Input, PasswordInput } from '../../components/ui/index.js';
import { useAuth } from '../../context/AuthContext.js';

export const LoginPage: React.FC = () => {
  const { login, sessionExpired, clearSessionExpired } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const showSessionExpired = sessionExpired || searchParams.get('expired') === '1';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    clearSessionExpired();

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setLoading(true);
    try {
      const result = await login({ email: email.trim(), password });
      if (result.success) {
        const redirectUrl = searchParams.get('redirect') || '/dashboard';
        navigate(redirectUrl, { replace: true });
      } else {
        setError(result.error || 'Invalid credentials. Please verify your email and password.');
      }
    } catch {
      setError('Unable to reach the server. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-4 py-10 sm:py-14 bg-background">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
            Sign in to SkillSwap
          </h1>
          <p className="text-sm text-foreground-secondary">
            Access your study partners, sessions, and shared workspaces.
          </p>
        </div>

        <Card className="p-6 sm:p-7 space-y-5">
          {showSessionExpired && !error && (
            <Alert variant="warning" onClose={clearSessionExpired}>
              Your session has expired. Please sign in again.
            </Alert>
          )}

          {error && (
            <Alert variant="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              id="login-email"
              label="Student Email"
              type="email"
              autoComplete="email"
              placeholder="you@university.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={<Mail className="w-4 h-4" />}
              required
              autoFocus
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-foreground-secondary"
                >
                  Password <span className="text-danger" aria-hidden="true">*</span>
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-primary hover:text-primary-hover hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <PasswordInput
                id="login-password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              isLoading={loading}
              rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
            >
              Sign In
            </Button>
          </form>

          <div className="pt-4 border-t border-border text-center text-xs sm:text-sm text-foreground-secondary">
            New to SkillSwap?{' '}
            <Link to="/register" className="font-semibold text-primary hover:text-primary-hover hover:underline">
              Create a student account
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
};
