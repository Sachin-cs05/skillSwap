import React, { useId, type InputHTMLAttributes } from 'react';
import { FormError } from './FormField.js';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: React.ReactNode;
  description?: string;
  error?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ label, description, error, className = '', id, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id || generatedId;
    const errorId = error ? `${inputId}-error` : undefined;

    return (
      <div className="space-y-1">
        <div className="flex items-start gap-2.5">
          <input
            ref={ref}
            id={inputId}
            type="checkbox"
            aria-invalid={error ? true : undefined}
            aria-describedby={errorId}
            className={`mt-0.5 h-4 w-4 shrink-0 rounded border-border bg-surface text-primary accent-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${className}`}
            {...props}
          />
          <div className="text-sm leading-snug">
            <label htmlFor={inputId} className="font-medium text-foreground cursor-pointer select-none">
              {label}
            </label>
            {description && <p className="text-xs text-foreground-muted mt-0.5">{description}</p>}
          </div>
        </div>
        {error && <FormError id={errorId}>{error}</FormError>}
      </div>
    );
  }
);

Checkbox.displayName = 'Checkbox';

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface RadioGroupProps {
  name: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: RadioOption[];
  error?: string;
  className?: string;
}

export const RadioGroup: React.FC<RadioGroupProps> = ({
  name,
  label,
  value,
  onChange,
  options,
  error,
  className = '',
}) => {
  const groupId = useId();
  const errorId = error ? `${groupId}-error` : undefined;

  return (
    <fieldset className={`space-y-2 ${className}`} aria-describedby={errorId}>
      {label && <legend className="text-xs font-medium text-foreground-secondary">{label}</legend>}
      <div className="space-y-2">
        {options.map((opt) => {
          const optId = `${groupId}-${opt.value}`;
          return (
            <label
              key={opt.value}
              htmlFor={optId}
              className={`flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer transition-colors ${
                value === opt.value
                  ? 'border-primary bg-accent-subtle/60'
                  : 'border-border bg-surface hover:border-border-strong'
              } ${opt.disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <input
                id={optId}
                type="radio"
                name={name}
                value={opt.value}
                checked={value === opt.value}
                disabled={opt.disabled}
                onChange={() => onChange(opt.value)}
                className="mt-0.5 h-4 w-4 text-primary accent-primary focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="text-sm leading-snug">
                <span className="block font-medium text-foreground">{opt.label}</span>
                {opt.description && (
                  <span className="block text-xs text-foreground-muted mt-0.5">{opt.description}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
      {error && <FormError id={errorId}>{error}</FormError>}
    </fieldset>
  );
};
