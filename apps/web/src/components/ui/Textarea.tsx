import React, { useId, type TextareaHTMLAttributes } from 'react';
import { FormError, FormHelperText, FormLabel } from './FormField.js';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, helperText, className = '', id, required, rows = 4, ...props }, ref) => {
    const generatedId = useId();
    const textareaId = id || generatedId;
    const errorId = error ? `${textareaId}-error` : undefined;
    const helperId = !error && helperText ? `${textareaId}-helper` : undefined;
    const describedBy = [props['aria-describedby'], errorId || helperId].filter(Boolean).join(' ') || undefined;

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <FormLabel htmlFor={textareaId} required={required}>
            {label}
          </FormLabel>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`w-full rounded-lg border bg-surface px-3.5 py-2 text-sm text-foreground placeholder:text-foreground-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 focus-visible:border-ring disabled:opacity-50 disabled:cursor-not-allowed ${
            error
              ? 'border-danger focus-visible:ring-danger/25 focus-visible:border-danger'
              : 'border-border hover:border-border-strong'
          } ${className}`}
          {...props}
        />
        {error && <FormError id={errorId}>{error}</FormError>}
        {!error && helperText && <FormHelperText id={helperId}>{helperText}</FormHelperText>}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
