import React from 'react';
import { UserCheck, Compass, CalendarCheck, Presentation } from 'lucide-react';
import { RevealOnScroll } from '../ui/MotionPrimitives.js';

interface StepItem {
  step: string;
  title: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}

const STEPS: StepItem[] = [
  {
    step: '01',
    title: 'Create a learning profile',
    description: 'Add your institution, semester, subjects you can teach, and topics you are studying.',
    icon: UserCheck,
  },
  {
    step: '02',
    title: 'Discover compatible study partners',
    description: 'Browse recommended peers ranked by shared goals, teaching skills, and filters.',
    icon: Compass,
  },
  {
    step: '03',
    title: 'Connect and schedule a session',
    description: 'Send connection requests, coordinate in chat, and book structured study blocks with .ics exports.',
    icon: CalendarCheck,
  },
  {
    step: '04',
    title: 'Collaborate using learning tools',
    description: 'Work together in shared resource hubs, Monaco code workspaces, and whiteboard study rooms.',
    icon: Presentation,
  },
];

export const HowItWorksSection: React.FC = () => {
  return (
    <section
      id="how-it-works"
      className="py-14 sm:py-20 bg-background-secondary border-b border-border scroll-mt-16"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-2 mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Workflow
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            How peer learning works
          </h2>
          <p className="text-sm sm:text-base text-foreground-secondary leading-relaxed">
            A clear workflow from setting your academic focus to working together in live study spaces.
          </p>
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <RevealOnScroll key={item.step} delay={idx * 0.08}>
                <li className="flex flex-col gap-3 pt-4 border-t-2 border-border hover:border-primary/60 transition-colors group">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-lg bg-surface border border-border flex items-center justify-center text-primary group-hover:scale-105 group-hover:border-primary/40 transition-transform">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-foreground-muted">
                      Step {item.step}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-foreground">{item.title}</h3>
                  <p className="text-sm text-foreground-secondary leading-relaxed">
                    {item.description}
                  </p>
                </li>
              </RevealOnScroll>
            );
          })}
        </ol>
      </div>
    </section>
  );
};
