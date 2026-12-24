import React from 'react';
import { motion } from 'framer-motion';
import { ArrowLeftRight, CheckCircle2, Code2, Sparkles, Video } from 'lucide-react';
import { Card, Tilt3DCard } from '../ui/index.js';

interface AuthShowcaseShellProps {
  headline: string;
  subheadline: string;
  formTitle: string;
  formSubtitle: string;
  formMaxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Option 1 Split-Screen 3D Showcase + Glassmorphic Auth Form layout shared
 * across Login and Register pages.
 */
export const AuthShowcaseShell: React.FC<AuthShowcaseShellProps> = ({
  headline,
  subheadline,
  formTitle,
  formSubtitle,
  formMaxWidthClass = 'max-w-md',
  children,
}) => {
  return (
    <div className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Column: 3D Interactive SkillSwap Showcase */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-6 space-y-6 text-center lg:text-left"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border bg-surface/90 text-xs font-medium text-foreground shadow-xs">
            <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
            <span>Learn together. Grow together.</span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight leading-[1.15]">
              {headline}
            </h1>
            <p className="text-sm sm:text-base text-foreground-secondary max-w-lg mx-auto lg:mx-0 leading-relaxed">
              {subheadline}
            </p>
          </div>

          {/* 3D Tilt Interactive Match Preview Card */}
          <div className="hidden sm:block max-w-md mx-auto lg:mx-0">
            <Tilt3DCard maxTilt={5}>
              <div className="glass-panel rounded-2xl border border-border p-5 shadow-lg space-y-4 text-left">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
                    <Sparkles className="w-4 h-4 text-primary" aria-hidden="true" />
                    <span>Live Skill Match</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-subtle text-accent-foreground border border-accent-border">
                    94% Match
                  </span>
                </div>

                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 text-xs">
                  <div className="rounded-xl border border-border bg-surface/90 px-3 py-2.5">
                    <p className="text-[11px] text-foreground-muted">You Teach</p>
                    <p className="font-semibold text-foreground mt-0.5">React &amp; TypeScript</p>
                  </div>

                  <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
                    <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>

                  <div className="rounded-xl border border-border bg-surface/90 px-3 py-2.5">
                    <p className="text-[11px] text-foreground-muted">You Learn</p>
                    <p className="font-semibold text-foreground mt-0.5">DSA &amp; System Design</p>
                  </div>
                </div>

                <div className="pt-2 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2 text-xs text-foreground-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                    <span>Yjs Code Rooms</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                    <span>1:1 WebRTC Calls</span>
                  </span>
                </div>
              </div>
            </Tilt3DCard>
          </div>

          <ul className="hidden lg:flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-foreground-secondary">
            <li className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
              <span>Email-verified peers</span>
            </li>
            <li className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
              <span>Whiteboards &amp; shared notes</span>
            </li>
            <li className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
              <span>Structured study sessions</span>
            </li>
          </ul>
        </motion.div>

        {/* Right Column: Frosted Glassmorphic Form Card */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className={`lg:col-span-6 w-full ${formMaxWidthClass} mx-auto`}
        >
          <Card variant="glass" className="p-6 sm:p-7 space-y-5 shadow-xl">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
                {formTitle}
              </h2>
              <p className="text-xs sm:text-sm text-foreground-secondary">
                {formSubtitle}
              </p>
            </div>
            {children}
          </Card>
        </motion.div>
      </div>
    </div>
  );
};
