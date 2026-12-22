import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'brand' | 'accent' | 'success' | 'warning' | 'danger' | 'neutral' | 'outline';
  size?: 'sm' | 'md';
  dot?: boolean;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'md',
  dot = false,
  className = '',
}) => {
  const variantStyles = {
    brand: 'bg-primary text-primary-foreground border-transparent',
    accent: 'bg-accent-subtle text-accent-foreground border-accent-border',
    neutral: 'bg-surface-muted text-foreground border-border',
    outline: 'bg-transparent text-foreground-secondary border-border',
    success: 'bg-success-subtle text-success-foreground border-success/25',
    warning: 'bg-warning-subtle text-warning-foreground border-warning/25',
    danger: 'bg-danger-subtle text-danger-foreground border-danger/25',
  };

  const dotColors = {
    brand: 'bg-primary-foreground',
    accent: 'bg-primary',
    neutral: 'bg-foreground-muted',
    outline: 'bg-foreground-muted',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
  };

  const sizeStyles = {
    sm: 'text-xs px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-md border ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[variant]}`} aria-hidden="true" />}
      {children}
    </span>
  );
};
