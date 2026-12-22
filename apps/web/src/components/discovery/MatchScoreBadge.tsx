import React, { useState } from 'react';
import { Info } from 'lucide-react';

interface MatchScoreBadgeProps {
  score: number;
  breakdown?: {
    teachToLearn: number;
    reciprocal: number;
    sharedGoals: number;
    language: number;
  };
  size?: 'sm' | 'md' | 'lg';
}

export const MatchScoreBadge: React.FC<MatchScoreBadgeProps> = ({
  score,
  breakdown,
  size = 'md',
}) => {
  const [showTooltip, setShowTooltip] = useState(false);

  const label = score >= 80 ? 'High overlap' : score >= 50 ? 'Good overlap' : 'Shared focus';

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5',
    lg: 'text-sm px-3 py-1.5 gap-2',
  }[size];

  return (
    <div
      className="relative inline-block"
      onMouseLeave={() => setShowTooltip(false)}
    >
      <button
        type="button"
        className={`inline-flex items-center font-medium rounded-md border border-accent-border bg-accent-subtle text-accent-foreground transition-colors hover:bg-accent/15 cursor-pointer ${sizeClasses}`}
        onClick={() => setShowTooltip((prev) => !prev)}
        onMouseEnter={() => setShowTooltip(true)}
        aria-expanded={breakdown ? showTooltip : undefined}
        title="View matching factors"
      >
        <span className="font-mono font-semibold">{score} pts</span>
        <span className="hidden sm:inline text-foreground-secondary font-normal">({label})</span>
        {breakdown && <Info className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />}
      </button>

      {showTooltip && breakdown && (
        <div
          role="tooltip"
          className="absolute right-0 top-full mt-1.5 z-30 w-56 p-3 rounded-xl bg-surface-elevated border border-border shadow-lg text-xs space-y-2 text-foreground"
        >
          <div className="font-semibold text-foreground border-b border-border pb-1.5 flex justify-between items-center">
            <span>Matching Factors</span>
            <span className="font-mono font-bold text-primary">{score} / 100</span>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-foreground-secondary">Teach-to-Learn:</span>
              <span className="font-mono font-medium text-foreground">+{breakdown.teachToLearn}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-foreground-secondary">Mutual Exchange:</span>
              <span className="font-mono font-medium text-foreground">+{breakdown.reciprocal}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-foreground-secondary">Shared Goals:</span>
              <span className="font-mono font-medium text-foreground">+{breakdown.sharedGoals}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-foreground-secondary">Common Language:</span>
              <span className="font-mono font-medium text-foreground">+{breakdown.language}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
