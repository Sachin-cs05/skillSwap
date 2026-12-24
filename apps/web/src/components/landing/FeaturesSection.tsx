import React from 'react';
import {
  Compass,
  Calendar,
  MessageSquare,
  BookOpen,
  Code2,
  Presentation,
} from 'lucide-react';
import { Card } from '../ui/Card.js';
import { RevealOnScroll, Tilt3DCard } from '../ui/MotionPrimitives.js';

interface CapabilityItem {
  icon: React.FC<{ className?: string }>;
  title: string;
  description: string;
}

const CAPABILITIES: CapabilityItem[] = [
  {
    icon: Compass,
    title: 'Skill-Based Partner Discovery',
    description:
      'Search students by college, branch, semester, language, and complementary teaching skills or learning goals.',
  },
  {
    icon: Calendar,
    title: 'Study Session Scheduling',
    description:
      'Propose agendas, track invitations and reschedules, export .ics calendars, and log completed study time.',
  },
  {
    icon: MessageSquare,
    title: 'Direct Messaging & 1:1 Calls',
    description:
      'Coordinate in real-time direct conversations with unread tracking, typing indicators, and 1:1 WebRTC audio/video calls.',
  },
  {
    icon: BookOpen,
    title: 'Shared Learning Resources',
    description:
      'Create plain-text study notes, code snippets, reference links, and file uploads scoped privately or to a session.',
  },
  {
    icon: Code2,
    title: 'Collaborative Code Workspaces',
    description:
      'Edit multi-file projects together in Monaco Editor synchronized over Yjs with role permissions, starter templates, and snapshots.',
  },
  {
    icon: Presentation,
    title: 'Study Rooms & Whiteboards',
    description:
      'Sketch diagrams, insert mathematical formulas, save board checkpoints, and restore revisions in role-controlled rooms.',
  },
];

export const FeaturesSection: React.FC = () => {
  return (
    <section id="capabilities" className="py-14 sm:py-20 bg-background border-b border-border scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-2 mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Implemented Capabilities
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Tools built for focused academic work
          </h2>
          <p className="text-sm sm:text-base text-foreground-secondary leading-relaxed">
            Every feature connects directly to your SkillSwap account and permissions—no clutter or simulated activity.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {CAPABILITIES.map((cap, idx) => {
            const Icon = cap.icon;
            return (
              <RevealOnScroll key={cap.title} delay={idx * 0.06}>
                <Tilt3DCard maxTilt={4}>
                  <Card className="h-full p-5 sm:p-6 space-y-3 hover:border-primary/40 hover:shadow-md transition-all">
                    <div className="w-9 h-9 rounded-lg bg-accent-subtle text-accent-foreground border border-accent-border flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-base font-semibold text-foreground">{cap.title}</h3>
                    <p className="text-sm text-foreground-secondary leading-relaxed">
                      {cap.description}
                    </p>
                  </Card>
                </Tilt3DCard>
              </RevealOnScroll>
            );
          })}
        </div>
      </div>
    </section>
  );
};
