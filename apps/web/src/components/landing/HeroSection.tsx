import React, { useState } from 'react';
import { ArrowRight, Code2, Users, CheckCircle2 } from 'lucide-react';
import { Button, ButtonLink } from '../ui/Button.js';
import { useAuth } from '../../context/AuthContext.js';

export const HeroSection: React.FC = () => {
  const { user } = useAuth();
  const [heroView, setHeroView] = useState<'study' | 'code'>('study');

  const scrollToHowItWorks = () => {
    const el = document.getElementById('how-it-works');
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  };

  return (
    <section id="hero" className="py-12 sm:py-16 lg:py-20 border-b border-border bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left column: clear student value proposition */}
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Peer-to-Peer Academic Collaboration
            </p>

            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-foreground leading-[1.12]">
              Find the right people to learn with.
            </h1>

            <p className="max-w-xl mx-auto lg:mx-0 text-base sm:text-lg text-foreground-secondary leading-relaxed">
              Connect with students who share your learning goals, schedule structured study
              sessions, and collaborate on notes, code, and whiteboards in one focused workspace.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
              <ButtonLink
                to={user ? '/discover' : '/register'}
                variant="primary"
                size="lg"
                className="w-full sm:w-auto"
                rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              >
                {user ? 'Discover Study Partners' : 'Get Started Free'}
              </ButtonLink>

              <Button
                variant="outline"
                size="lg"
                className="w-full sm:w-auto"
                onClick={scrollToHowItWorks}
              >
                See How It Works
              </Button>
            </div>

            <ul className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs sm:text-sm text-foreground-secondary">
              <li className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <span>Email-verified accounts</span>
              </li>
              <li className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <span>Shared code &amp; whiteboards</span>
              </li>
              <li className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <span>1:1 WebRTC audio &amp; video</span>
              </li>
            </ul>
          </div>

          {/* Right column: grounded academic product visual */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="px-4 py-2.5 border-b border-border bg-surface-muted flex items-center justify-between gap-3 flex-wrap">
                <div role="tablist" aria-label="Hero preview mode" className="inline-flex gap-1">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroView === 'study'}
                    onClick={() => setHeroView('study')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      heroView === 'study'
                        ? 'bg-surface text-foreground border border-border font-semibold'
                        : 'text-foreground-secondary hover:text-foreground'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Study Collaboration</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroView === 'code'}
                    onClick={() => setHeroView('code')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      heroView === 'code'
                        ? 'bg-surface text-foreground border border-border font-semibold'
                        : 'text-foreground-secondary hover:text-foreground'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sample Code View</span>
                  </button>
                </div>

                <span className="text-xs font-medium text-foreground-muted">
                  Example Preview
                </span>
              </div>

              {heroView === 'study' ? (
                <div>
                  <div className="aspect-[16/10] w-full bg-surface-muted overflow-hidden">
                    <img
                      src="/images/skillswap-community.jpg"
                      alt="University students collaborating around laptops during a peer study session"
                      className="w-full h-full object-cover"
                      loading="eager"
                    />
                  </div>
                  <div className="px-4 py-3 border-t border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-foreground-secondary">
                    <span>
                      Organize partner discovery, shared study notes, scheduled sessions, and room whiteboards in one workspace.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-4 sm:p-5 space-y-4 bg-card">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        Algorithms Study Workspace
                      </p>
                      <p className="text-xs text-foreground-muted">
                        Monaco Editor with Yjs synchronization &amp; revision history (Example snippet)
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-accent-subtle text-accent-foreground border border-accent-border">
                      Sample
                    </span>
                  </div>

                  <pre className="rounded-lg border border-border bg-background p-3.5 font-mono text-xs text-foreground overflow-x-auto leading-relaxed">
                    <code>{`export function bfs(graph: Map<string, string[]>, start: string): string[] {
  const visited = new Set<string>([start]);
  const queue: string[] = [start];

  while (queue.length > 0) {
    const node = queue.shift()!;
    for (const next of graph.get(node) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return Array.from(visited);
}`}</code>
                  </pre>

                  <p className="text-xs text-foreground-muted">
                    Supports role-based editing (Owner, Editor, Viewer), starter templates, and manual/auto revision snapshots. Arbitrary server-side code execution is intentionally disabled.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
