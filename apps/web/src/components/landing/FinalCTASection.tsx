import React from 'react';
import { ArrowRight } from 'lucide-react';
import { ButtonLink } from '../ui/Button.js';
import { useAuth } from '../../context/AuthContext.js';

export const FinalCTASection: React.FC = () => {
  const { user } = useAuth();

  return (
    <section className="py-14 sm:py-20 bg-background-secondary">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-border bg-card p-8 sm:p-10 text-center space-y-5 shadow-xs">
          <div className="space-y-2 max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
              Start building consistent study habits with peers
            </h2>
            <p className="text-sm sm:text-base text-foreground-secondary leading-relaxed">
              Create your student profile, verify your email, and collaborate across sessions, shared notes, code workspaces, and whiteboards.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            {user ? (
              <ButtonLink
                to="/dashboard"
                variant="primary"
                size="lg"
                className="w-full sm:w-auto"
                rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              >
                Go to Dashboard
              </ButtonLink>
            ) : (
              <>
                <ButtonLink
                  to="/register"
                  variant="primary"
                  size="lg"
                  className="w-full sm:w-auto"
                  rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                >
                  Create Student Account
                </ButtonLink>
                <ButtonLink
                  to="/login"
                  variant="outline"
                  size="lg"
                  className="w-full sm:w-auto"
                >
                  Sign In
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
