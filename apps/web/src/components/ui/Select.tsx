import React, { useId, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { FormError, FormHelperText, FormLabel } from './FormField.js';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options?: SelectOption[];
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, helperText, options, children, className = '', id, required, ...props }, ref) => {
    const generatedId = useId();
    const selectId = id || generatedId;
    const errorId = error ? `${selectId}-error` : undefined;
    const helperId = !error && helperText ? `${selectId}-helper` : undefined;
    const describedBy = [props['aria-describedby'], errorId || helperId].filter(Boolean).join(' ') || undefined;

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <FormLabel htmlFor={selectId} required={required}>
            {label}
          </FormLabel>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            required={required}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={`w-full appearance-none rounded-lg border bg-surface px-3.5 py-2 pr-9 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 focus-visible:border-ring disabled:opacity-50 disabled:cursor-not-allowed ${
              error
                ? 'border-danger focus-visible:ring-danger/25 focus-visible:border-danger'
                : 'border-border hover:border-border-strong'
            } ${className}`}
            {...props}
          >
            {options
              ? options.map((opt) => (
                  <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                    {opt.label}
                  </option>
                ))
              : children}
          </select>
          <ChevronDown
            className="w-4 h-4 text-foreground-muted pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
        </div>
        {error && <FormError id={errorId}>{error}</FormError>}
        {!error && helperText && <FormHelperText id={helperId}>{helperText}</FormHelperText>}
      </div>
    );
  }
);

Select.displayName = 'Select';
