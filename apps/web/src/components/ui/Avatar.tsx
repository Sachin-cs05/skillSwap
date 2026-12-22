import React, { useState } from 'react';

export interface AvatarProps {
  src?: string | null;
  name?: string | null;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

function getInitials(name?: string | null): string {
  if (!name || !name.trim()) return 'ST';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  alt,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const sizeMap: Record<NonNullable<AvatarProps['size']>, string> = {
    xs: 'w-6 h-6 text-[11px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-16 h-16 text-lg',
  };

  const label = alt || (name ? `${name} avatar` : 'Student avatar');

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={label}
        onError={() => setImgFailed(true)}
        className={`${sizeMap[size]} rounded-full object-cover border border-border bg-surface-muted shrink-0 ${className}`}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={label}
      className={`${sizeMap[size]} inline-flex items-center justify-center rounded-full bg-accent-subtle text-accent-foreground border border-accent-border font-semibold select-none shrink-0 ${className}`}
    >
      {getInitials(name)}
    </span>
  );
};
