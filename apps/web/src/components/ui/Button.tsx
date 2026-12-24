import React, { type ButtonHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'destructive'
  | 'accent';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  className?: string;
}

export function buttonVariants({
  variant = 'primary',
  size = 'md',
  iconOnly = false,
  className = '',
}: ButtonStyleOptions = {}): string {
  const resolvedVariant = variant === 'destructive' ? 'danger' : variant;
  const isIconSize = size === 'icon' || iconOnly;

  const baseStyles =
    'inline-flex items-center justify-center font-medium rounded-lg transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 disabled:pointer-events-none select-none cursor-pointer';

  const sizeStyles: Record<ButtonSize, string> = {
    sm: isIconSize ? 'h-8 w-8 p-0 text-xs' : 'h-8 px-3 text-xs gap-1.5',
    md: isIconSize ? 'h-9 w-9 p-0 text-sm' : 'h-9 px-4 text-sm gap-2',
    lg: isIconSize ? 'h-11 w-11 p-0 text-base' : 'h-11 px-5 text-sm sm:text-base gap-2',
    icon: 'h-9 w-9 p-0 text-sm',
  };

  const variantStyles: Record<'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'accent', string> = {
    primary:
      'bg-primary hover:bg-primary-hover text-primary-foreground font-semibold shadow-xs border border-transparent',
    accent:
      'bg-accent-subtle hover:bg-accent/15 text-accent-foreground border border-accent-border font-semibold',
    secondary:
      'bg-surface-muted hover:bg-surface-hover text-foreground border border-border hover:border-border-strong font-medium',
    outline:
      'bg-transparent hover:bg-surface-hover text-foreground border border-border hover:border-border-strong font-medium',
    ghost:
      'bg-transparent hover:bg-surface-hover text-foreground-secondary hover:text-foreground font-medium border border-transparent',
    danger:
      'bg-danger-subtle hover:bg-danger/15 text-danger-foreground border border-danger/25 font-medium',
  };

  return `${baseStyles} ${sizeStyles[size]} ${variantStyles[resolvedVariant]} ${className}`;
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  iconOnly?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      iconOnly = false,
      leftIcon,
      rightIcon,
      className = '',
      disabled,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const isIconSize = size === 'icon' || iconOnly;

    return (
      <button
        ref={ref}
        type={type}
        className={buttonVariants({ variant, size, iconOnly, className })}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0 text-current" aria-hidden="true" />
        ) : (
          leftIcon
        )}
        {children !== undefined && children !== null && (
          <span className={isIconSize && !leftIcon && !isLoading ? 'inline-flex items-center justify-center' : ''}>
            {children}
          </span>
        )}
        {!isLoading && rightIcon}
      </button>
    );
  }
);

Button.displayName = 'Button';

export interface ButtonLinkProps extends LinkProps, ButtonStyleOptions {
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

/**
 * Navigation link visually styled as a Button without nesting <button> inside <a>.
 */
export const ButtonLink = React.forwardRef<HTMLAnchorElement, ButtonLinkProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'md',
      iconOnly = false,
      leftIcon,
      rightIcon,
      className = '',
      ...props
    },
    ref
  ) => (
    <Link
      ref={ref}
      className={buttonVariants({ variant, size, iconOnly, className })}
      {...props}
    >
      {leftIcon}
      <span>{children}</span>
      {rightIcon}
    </Link>
  )
);

ButtonLink.displayName = 'ButtonLink';
