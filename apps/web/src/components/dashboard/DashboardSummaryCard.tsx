import React from 'react';
import { Skeleton } from '../ui/PageHeader.js';
import { AnimatedCounter, Tilt3DCard } from '../ui/MotionPrimitives.js';

interface DashboardSummaryCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  loading?: boolean;
}

export const DashboardSummaryCard: React.FC<DashboardSummaryCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  loading = false,
}) => {
  return (
    <Tilt3DCard maxTilt={4}>
      <div className="h-full bg-card border border-border rounded-xl p-5 shadow-xs hover:border-border-strong hover:shadow-sm transition-all flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground-secondary">{title}</span>
          <div
            className="p-2 rounded-lg bg-surface-muted text-foreground-secondary border border-border-subtle shrink-0"
            aria-hidden="true"
          >
            {icon}
          </div>
        </div>

        {loading ? (
          <div className="space-y-2 py-1" aria-busy="true">
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-3.5 w-32" />
          </div>
        ) : (
          <div>
            <div className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
              <AnimatedCounter value={value} />
            </div>
            {subtitle && <p className="text-xs text-foreground-muted mt-1">{subtitle}</p>}
          </div>
        )}
      </div>
    </Tilt3DCard>
  );
};
