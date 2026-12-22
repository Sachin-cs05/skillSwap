import React from 'react';

export interface PageContainerProps {
  children: React.ReactNode;
  maxWidth?: 'standard' | 'narrow' | 'wide' | 'full';
  className?: string;
}

/**
 * Standardized authenticated page container enforcing predictable padding
 * and readable max widths without constraining specialized workspaces.
 */
export const PageContainer: React.FC<PageContainerProps> = ({
  children,
  maxWidth = 'standard',
  className = '',
}) => {
  const widthMap: Record<NonNullable<PageContainerProps['maxWidth']>, string> = {
    narrow: 'max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8',
    standard: 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8',
    wide: 'max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6',
    full: 'flex-1 flex flex-col min-w-0 min-h-0',
  };

  return <div className={`w-full ${widthMap[maxWidth]} ${className}`}>{children}</div>;
};
