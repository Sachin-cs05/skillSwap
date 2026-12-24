import React, { type HTMLAttributes } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  hoverEffect?: boolean;
  variant?: 'default' | 'muted' | 'elevated' | 'glass';
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  hoverEffect = false,
  variant = 'default',
  ...props
}) => {
  const variantStyles: Record<NonNullable<CardProps['variant']>, string> = {
    default: 'bg-card border border-border shadow-xs',
    muted: 'bg-surface-muted border border-border-subtle',
    elevated: 'bg-surface-elevated border border-border shadow-md',
    glass: 'bg-surface-elevated/80 backdrop-blur-md border border-border shadow-md',
  };

  return (
    <div
      className={`text-foreground rounded-xl p-5 sm:p-6 transition-all duration-150 ${variantStyles[variant]} ${
        hoverEffect ? 'hover:border-border-strong hover:bg-surface-hover/50 hover:-translate-y-0.5 hover:shadow-sm cursor-pointer' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
