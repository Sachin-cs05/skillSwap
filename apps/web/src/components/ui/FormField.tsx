import React from 'react';

export interface FormLabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
}

export const FormLabel: React.FC<FormLabelProps> = ({
  children,
  required,
  className = '',
  ...props
}) => (
  <label
    className={`block text-xs font-medium text-foreground-secondary ${className}`}
    {...props}
  >
    {children}
    {required && (
      <span className="text-danger ml-0.5" aria-hidden="true">
        *
      </span>
    )}
    {required && <span className="sr-only"> (required)</span>}
  </label>
);

export interface FormErrorProps extends React.HTMLAttributes<HTMLParagraphElement> {
  id?: string;
}

export const FormError: React.FC<FormErrorProps> = ({ children, className = '', ...props }) => {
  if (!children) return null;
  return (
    <p role="alert" className={`text-xs text-danger font-medium ${className}`} {...props}>
      {children}
    </p>
  );
};

export interface FormHelperTextProps extends React.HTMLAttributes<HTMLParagraphElement> {
  id?: string;
}

export const FormHelperText: React.FC<FormHelperTextProps> = ({
  children,
  className = '',
  ...props
}) => {
  if (!children) return null;
  return (
    <p className={`text-xs text-foreground-muted ${className}`} {...props}>
      {children}
    </p>
  );
};
