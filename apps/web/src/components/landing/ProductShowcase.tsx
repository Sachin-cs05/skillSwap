import React, { useState } from 'react';
import { Calendar, Compass, Code2, Presentation } from 'lucide-react';
import { Tabs, type TabItem } from '../ui/Tabs.js';
import { Badge } from '../ui/Badge.js';

type ShowcaseTabId = 'discovery' | 'sessions' | 'code' | 'whiteboard';

const PREVIEW_TABS: TabItem[] = [
  { id: 'discovery', label: 'Discovery', icon: <Compass className="w-4 h-4" /> },
  { id: 'sessions', label: 'Sessions', icon: <Calendar className="w-4 h-4" /> },
  { id: 'code', label: 'Code Workspace', icon: <Code2 className="w-4 h-4" /> },
  { id: 'whiteboard', label: 'Study Room', icon: <Presentation className="w-4 h-4" /> },
];

export const ProductShowcase: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ShowcaseTabId>('discovery');

  return (
    <section id="showcase" className="py-14 sm:py-20 bg-background-secondary border-b border-border scroll-mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="max-w-2xl space-y-2">
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Product Preview
              </p>
              <Badge variant="outline" size="sm">
                Demonstration Preview · Sample Data
              </Badge>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
              Inside the SkillSwap workspace
            </h2>
            <p className="text-sm sm:text-base text-foreground-secondary leading-relaxed">
              Preview the layout of key workflows using synthetic demonstration examples. Live data appears once you sign in.
            </p>
          </div>

          <Tabs
            tabs={PREVIEW_TABS}
            activeTab={activeTab}
            onChange={(id) => setActiveTab(id as ShowcaseTabId)}
            ariaLabel="Product preview sections"
          />
        </div>

        <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="px-4 py-2.5 border-b border-border bg-surface-muted flex items-center justify-between text-xs text-foreground-muted">
            <span>SkillSwap Workspace Preview</span>
            <span>Synthetic demonstration content</span>
          </div>

          <div className="p-5 sm:p-6">
            {activeTab === 'discovery' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg border border-border bg-background space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">Sample Student A</p>
                      <p className="text-xs text-foreground-secondary">Computer Science · Semester 5</p>
                    </div>
                    <Badge variant="accent" size="sm">Complementary Goals</Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className="px-2 py-0.5 rounded bg-surface-muted border border-border text-foreground-secondary">
                      Teaches: Data Structures
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-muted border border-border text-foreground-secondary">
                      Learns: SQL Indexing
                    </span>
                  </div>
                  <p className="text-xs text-foreground-muted">
                    Compatibility factors explain shared subjects, language preference, and academic overlap rather than opaque scores.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-border bg-background space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">Sample Student B</p>
                      <p className="text-xs text-foreground-secondary">Electrical Engineering · Semester 4</p>
                    </div>
                    <Badge variant="neutral" size="sm">Email Verified</Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className="px-2 py-0.5 rounded bg-surface-muted border border-border text-foreground-secondary">
                      Teaches: Linear Algebra
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-muted border border-border text-foreground-secondary">
                      Learns: Python Scientific Stack
                    </span>
                  </div>
                  <p className="text-xs text-foreground-muted">
                    Filter results by institution, branch, language, or learning mode before sending a connection request.
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'sessions' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg border border-border bg-background space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">Database Normalization Review</p>
                    <Badge variant="success" size="sm">Accepted</Badge>
                  </div>
                  <p className="text-xs text-foreground-secondary">
                    60 min · Online workspace · Includes agenda &amp; .ics calendar download
                  </p>
                  <p className="text-xs text-foreground-muted pt-1">
                    Completed sessions automatically contribute to dashboard study-hour totals.
                  </p>
                </div>
                <div className="p-4 rounded-lg border border-border bg-background space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">Calculus Problem Set Walkthrough</p>
                    <Badge variant="warning" size="sm">Pending</Badge>
                  </div>
                  <p className="text-xs text-foreground-secondary">
                    45 min · Invitees can accept, decline, or propose a new schedule slot
                  </p>
                  <p className="text-xs text-foreground-muted pt-1">
                    Conflicts and invalid time ranges are validated before saving.
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'code' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Shared Code Editor (Monaco + Yjs)</p>
                    <p className="text-xs text-foreground-secondary">
                      Multi-file tabs, Owner/Editor/Viewer permissions, starter templates, and revision restore.
                    </p>
                  </div>
                  <Badge variant="outline" size="sm">Editor &amp; Revisions Only</Badge>
                </div>
                <pre className="rounded-lg border border-border bg-background p-3.5 font-mono text-xs text-foreground overflow-x-auto">
                  <code>{`// binary_search.ts (Demonstration snippet)
export function binarySearch(nums: number[], target: number): number {
  let left = 0, right = nums.length - 1;
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}`}</code>
                </pre>
              </div>
            )}

            {activeTab === 'whiteboard' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Study Room &amp; Whiteboard Canvas</p>
                    <p className="text-xs text-foreground-secondary">
                      Draw shapes, freehand notes, and deterministic math formulas; save board checkpoints and inspect room resources.
                    </p>
                  </div>
                  <Badge variant="outline" size="sm">Local Camera Preview Supported</Badge>
                </div>
                <div className="rounded-lg border border-dashed border-border bg-background p-6 text-center space-y-2">
                  <p className="text-sm font-medium text-foreground">Interactive Vector Whiteboard Surface</p>
                  <p className="text-xs text-foreground-secondary max-w-lg mx-auto">
                    Participants join with room-verified permissions (Owner, Editor, or Viewer). Role changes and room closure are enforced in real time on both REST and Socket.IO handlers.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
