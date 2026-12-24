import React from 'react';
import { Outlet } from 'react-router-dom';
import { OfflineBanner } from '../components/common/OfflineBanner.js';
import { IncomingCallDialog } from '../components/calls/IncomingCallDialog.js';
import { CallModal } from '../components/calls/CallModal.js';
import { ErrorBoundary } from '../components/ui/ErrorBoundary.js';
import { MotionProvider } from '../components/ui/MotionPrimitives.js';

/**
 * Root non-visual frame keeping global call dialogs, offline status, and shared
 * route outlets mounted without introducing duplicate <main> landmarks.
 */
export const RootLayout: React.FC = () => {
  return (
    <MotionProvider>
      <div className="min-h-screen flex flex-col bg-background text-foreground transition-colors duration-150">
        <OfflineBanner />
        <Outlet />
        <ErrorBoundary fallback={null}>
          <IncomingCallDialog />
          <CallModal />
        </ErrorBoundary>
      </div>
    </MotionProvider>
  );
};
