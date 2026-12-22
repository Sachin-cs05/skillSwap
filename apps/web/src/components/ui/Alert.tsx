import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export interface AlertProps {
  variant?: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
  onClose?: () => void;
  className?: string;
}

export const Alert: React.FC<AlertProps> = ({
  variant = 'info',
  title,
  children,
  onClose,
  className = '',
}) => {
  const config = {
    info: {
      bg: 'bg-surface-muted border-border text-foreground',
      icon: <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />,
      titleColor: 'text-foreground',
    },
    success: {
      bg: 'bg-success-subtle border-success/25 text-success-foreground',
      icon: <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" aria-hidden="true" />,
      titleColor: 'text-success-foreground',
    },
    warning: {
      bg: 'bg-warning-subtle border-warning/25 text-warning-foreground',
      icon: <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />,
      titleColor: 'text-warning-foreground',
    },
    error: {
      bg: 'bg-danger-subtle border-danger/25 text-danger-foreground',
      icon: <AlertCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" aria-hidden="true" />,
      titleColor: 'text-danger-foreground',
    },
  }[variant];

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-lg border p-3.5 text-sm ${config.bg} ${className}`}
    >
      {config.icon}
      <div className="flex-1 min-w-0">
        {title && <h5 className={`font-semibold text-xs mb-0.5 ${config.titleColor}`}>{title}</h5>}
        <div className="leading-relaxed text-xs sm:text-sm">{children}</div>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="text-foreground-muted hover:text-foreground transition-colors cursor-pointer rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Dismiss alert"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
