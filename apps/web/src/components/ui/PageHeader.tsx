import React from 'react';

export interface DividerProps {
  orientation?: 'horizontal' | 'vertical';
  label?: string;
  className?: string;
}

export const Divider: React.FC<DividerProps> = ({
  orientation = 'horizontal',
  label,
  className = '',
}) => {
  if (orientation === 'vertical') {
    return (
      <div
        role="separator"
        aria-orientation="vertical"
        className={`w-px self-stretch bg-border ${className}`}
      />
    );
  }

  if (label) {
    return (
      <div role="separator" className={`relative flex items-center py-2 ${className}`}>
        <div className="flex-grow border-t border-border" />
        <span className="shrink px-3 text-xs font-medium text-foreground-muted">{label}</span>
        <div className="flex-grow border-t border-border" />
      </div>
    );
  }

  return <hr className={`border-0 border-t border-border ${className}`} />;
};

export interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  backLink?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  actions,
  backLink,
  className = '',
}) => (
  <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${className}`}>
    <div className="space-y-1 min-w-0">
      {backLink && <div className="mb-1">{backLink}</div>}
      <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight leading-tight">
        {title}
      </h1>
      {description && (
        <p className="text-sm text-foreground-secondary leading-relaxed max-w-2xl">
          {description}
        </p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export interface SectionHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  description,
  actions,
  className = '',
}) => (
  <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${className}`}>
    <div className="min-w-0">
      <h2 className="text-lg sm:text-xl font-semibold text-foreground tracking-tight leading-snug">
        {title}
      </h2>
      {description && (
        <p className="text-xs sm:text-sm text-foreground-secondary mt-0.5">{description}</p>
      )}
    </div>
    {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = 'h-4 w-full' }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse rounded-md bg-surface-muted border border-border-subtle ${className}`}
  />
);
