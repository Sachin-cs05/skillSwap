import React, { useState, useEffect, useCallback } from 'react';
import type { LearningProgressSummaryDto, MilestoneStatus } from '@skillswap/shared';
import { CheckCircle2, Plus, Target, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, Card, Input, SectionHeader, Select } from '../ui/index.js';
import { api } from '../../services/api.js';

export const LearningProgressSection: React.FC = () => {
  const [summary, setSummary] = useState<LearningProgressSummaryDto | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newSkill, setNewSkill] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    const res = await api.progress.getSummary();
    setLoading(false);
    if (res.error) setError(res.error);
    else if (res.data) setSummary(res.data);
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle.trim().length < 2) return;
    setSaving(true);
    setError(null);
    const res = await api.progress.createMilestone({
      title: newTitle.trim(),
      skillName: newSkill.trim() || undefined,
    });
    setSaving(false);
    if (res.error) setError(res.error);
    else {
      setNewTitle('');
      setNewSkill('');
      void loadSummary();
    }
  };

  const handleStatusChange = async (id: string, status: MilestoneStatus) => {
    const res = await api.progress.updateMilestone(id, { status });
    if (res.error) setError(res.error);
    else void loadSummary();
  };

  const handleDelete = async (id: string) => {
    const res = await api.progress.deleteMilestone(id);
    if (res.error) setError(res.error);
    else void loadSummary();
  };

  if (loading || !summary) return null;

  return (
    <Card className="p-6 space-y-5">
      <SectionHeader
        title="Learning Milestones & Progress"
        description="Track concrete study milestones and recent session takeaways."
        actions={
          <Badge variant="neutral" size="sm">
            {summary.completedMilestones}/{summary.totalMilestones} completed ({summary.progressPercent}%)
          </Badge>
        }
      />

      {error && <Alert variant="error" onClose={() => setError(null)}>{error}</Alert>}

      {summary.totalMilestones > 0 && (
        <div className="w-full h-2 rounded-full bg-surface-muted overflow-hidden" aria-label={`Progress ${summary.progressPercent}%`}>
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${summary.progressPercent}%` }}
          />
        </div>
      )}

      <form onSubmit={handleAddMilestone} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
        <div className="sm:col-span-2">
          <Input
            label="New learning milestone"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="e.g., Practice graph BFS/DFS traversal"
          />
        </div>
        <Input
          label="Topic (optional)"
          value={newSkill}
          onChange={(e) => setNewSkill(e.target.value)}
          placeholder="e.g., Data Structures"
        />
        <Button type="submit" variant="secondary" isLoading={saving} leftIcon={<Plus className="w-4 h-4" />}>
          Add Milestone
        </Button>
      </form>

      {summary.milestones.length === 0 ? (
        <div className="p-4 rounded-lg border border-dashed border-border text-xs text-foreground-muted flex items-center gap-2">
          <Target className="w-4 h-4 shrink-0" />
          <span>Add milestones above to track your progress across learning goals.</span>
        </div>
      ) : (
        <ul className="space-y-2">
          {summary.milestones.map((m) => (
            <li
              key={m.id}
              className="p-3 rounded-lg bg-surface-muted border border-border-subtle flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    m.status === 'COMPLETED' ? 'text-success' : 'text-foreground-muted'
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{m.title}</p>
                  {m.skillName && <p className="text-xs text-foreground-muted">{m.skillName}</p>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  aria-label={`Status for ${m.title}`}
                  value={m.status}
                  onChange={(e) => void handleStatusChange(m.id, e.target.value as MilestoneStatus)}
                  options={[
                    { value: 'NOT_STARTED', label: 'Not started' },
                    { value: 'IN_PROGRESS', label: 'In progress' },
                    { value: 'COMPLETED', label: 'Completed' },
                  ]}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => void handleDelete(m.id)}
                  aria-label={`Delete ${m.title}`}
                >
                  <Trash2 className="w-4 h-4 text-foreground-muted" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {summary.recentOutcomes.length > 0 && (
        <div className="pt-3 border-t border-border space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
            Recent Session Outcomes & Next Steps
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {summary.recentOutcomes.slice(0, 4).map((o) => (
              <div key={o.id} className="p-3 rounded-lg bg-surface border border-border-subtle text-xs space-y-1">
                <p className="font-semibold text-foreground">{o.topicsCovered}</p>
                {o.nextSteps && (
                  <p className="text-foreground-secondary">Next: {o.nextSteps}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
};
