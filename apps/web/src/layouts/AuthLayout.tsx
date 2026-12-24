import React from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Layers, Moon, Sun, ArrowLeft } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.js';
import { useAuth } from '../context/AuthContext.js';

/**
 * Dedicated authentication & standalone flow layout (Login, Register, Recovery,
 * Verify Email, 404). Avoids showing full application navigation chrome.
 */
export const AuthLayout: React.FC = () => {
  const { effectiveTheme, toggleTheme } = useTheme();
  const { user } = useAuth();

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-primary focus:text-primary-foreground focus:text-sm focus:font-semibold focus:shadow-md"
      >
        Skip to main content
      </a>

      <header className="w-full border-b border-border bg-surface/95 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto h-14 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg p-1 -ml-1">
            <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
              <Layers className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="text-base sm:text-lg font-bold tracking-tight text-foreground">
              Skill<span className="text-primary font-semibold">Swap</span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            {user && (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-foreground-secondary hover:text-foreground hover:bg-surface-hover transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Dashboard</span>
              </Link>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-border bg-surface hover:bg-surface-hover text-foreground-secondary hover:text-foreground transition-colors cursor-pointer"
              aria-label={`Switch to ${effectiveTheme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${effectiveTheme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {effectiveTheme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="relative flex-1 flex flex-col overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-hero-grid opacity-40"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[260px] rounded-full bg-primary/10 blur-3xl"
        />
        <div className="relative flex-1 flex flex-col">
          <Outlet />
        </div>
      </main>
    </div>
  );
};
