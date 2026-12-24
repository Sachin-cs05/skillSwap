import React from 'react';
import { useNavigate, useRouteError } from 'react-router-dom';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { Card } from './Card.js';
import { Button, ButtonLink } from './Button.js';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  onReset?: () => void;
  homeHref?: string;
  homeLabel?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

interface ErrorFallbackViewProps {
  onRetry: () => void;
  homeHref?: string;
  homeLabel?: string;
}

const ErrorFallbackView: React.FC<ErrorFallbackViewProps> = ({
  onRetry,
  homeHref = '/dashboard',
  homeLabel = 'Back to Dashboard',
}) => {
  return (
    <div
      className="min-h-[60vh] flex items-center justify-center p-4 bg-background text-foreground"
      role="alert"
      aria-live="assertive"
    >
      <Card variant="elevated" className="w-full max-w-md p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto w-12 h-12 rounded-full bg-danger/10 text-danger flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            SkillSwap
          </p>
          <h1 className="text-xl font-semibold text-foreground">
            Something went wrong
          </h1>
          <p className="text-sm text-muted-foreground">
            We hit an unexpected issue while loading this view. Your data is safe—please try again or return to your dashboard.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <Button
            type="button"
            variant="primary"
            onClick={onRetry}
            leftIcon={<RefreshCw className="w-4 h-4" />}
            className="w-full sm:w-auto"
          >
            Try Again
          </Button>
          <ButtonLink
            to={homeHref}
            variant="outline"
            leftIcon={<Home className="w-4 h-4" />}
            className="w-full sm:w-auto"
          >
            {homeLabel}
          </ButtonLink>
        </div>
      </Card>
    </div>
  );
};

/**
 * Branded React ErrorBoundary for catching unexpected render-time errors
 * without exposing raw stack traces to users.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('[ErrorBoundary]', error, errorInfo);
    }
  }

  private handleReset = (): void => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <ErrorFallbackView
          onRetry={this.handleReset}
          homeHref={this.props.homeHref}
          homeLabel={this.props.homeLabel}
        />
      );
    }

    return this.props.children;
  }
}

/**
 * Route-level errorElement for React Router data/render errors.
 */
export const RouteErrorFallback: React.FC = () => {
  const error = useRouteError();
  const navigate = useNavigate();

  if (import.meta.env.DEV && error) {
    console.error('[RouteErrorFallback]', error);
  }

  return (
    <ErrorFallbackView
      onRetry={() => navigate(0)}
      homeHref="/dashboard"
      homeLabel="Back to Dashboard"
    />
  );
};
