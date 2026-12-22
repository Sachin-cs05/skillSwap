import React, { useState, useEffect } from 'react';
import type { StudentSearchItem, CommonTimeSlotDto } from '@skillswap/shared';
import { ArrowLeftRight, Calendar } from 'lucide-react';
import { Alert, Button, Dialog, FormLabel, Input, Select, Textarea } from '../ui/index.js';
import { api } from '../../services/api.js';

interface SkillExchangeModalProps {
  recipient: Pick<StudentSearchItem, 'id' | 'fullName' | 'teachingSkills' | 'learningGoals'>;
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

export const SkillExchangeModal: React.FC<SkillExchangeModalProps> = ({
  recipient,
  isOpen,
  onClose,
  onCreated,
}) => {
  const [myTeaching, setMyTeaching] = useState<string[]>([]);
  const partnerTeaching = recipient.teachingSkills?.map((s) => s.name) || [];

  const [offeredSkillName, setOfferedSkillName] = useState('');
  const [requestedSkillName, setRequestedSkillName] = useState(partnerTeaching[0] || '');
  const [objectives, setObjectives] = useState('');
  const [proposedDateTime, setProposedDateTime] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestedSlots, setSuggestedSlots] = useState<CommonTimeSlotDto[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (!requestedSkillName && partnerTeaching[0]) {
      setRequestedSkillName(partnerTeaching[0]);
    }
    if (!proposedDateTime) {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      tomorrow.setMinutes(0, 0, 0);
      const pad = (n: number) => String(n).padStart(2, '0');
      setProposedDateTime(
        `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T${pad(tomorrow.getHours())}:${pad(tomorrow.getMinutes())}`
      );
    }

    void api.profile.getMyProfile().then((res) => {
      if (res.data?.teachingSkills) {
        const skills = res.data.teachingSkills.map((s) => s.name);
        setMyTeaching(skills);
        if (skills[0]) {
          setOfferedSkillName((prev) => prev || skills[0]);
        }
      }
    });

    void api.availability.getOverlap(recipient.id, 7).then((res) => {
      if (res.data?.suggestedSlots) {
        setSuggestedSlots(res.data.suggestedSlots);
      }
    });
  }, [isOpen, recipient.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!offeredSkillName.trim() || !requestedSkillName.trim()) {
      setError('Please specify both the skill you offer and the skill you want to learn.');
      return;
    }
    if (objectives.trim().length < 5) {
      setError('Please describe your learning objectives (at least 5 characters).');
      return;
    }
    const parsedDate = new Date(proposedDateTime);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
      setError('Please select a valid future date and time.');
      return;
    }

    setSubmitting(true);
    const res = await api.skillExchanges.create({
      recipientId: recipient.id,
      offeredSkillName: offeredSkillName.trim(),
      requestedSkillName: requestedSkillName.trim(),
      objectives: objectives.trim(),
      proposedStartTime: parsedDate.toISOString(),
      durationMinutes,
      notes: notes.trim() || undefined,
    });
    setSubmitting(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    setObjectives('');
    setNotes('');
    onCreated?.();
    onClose();
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={`Propose Skill Exchange with ${recipient.fullName}`}
      description="Structure a mutual peer-teaching session with clear objectives and schedule."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert variant="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <FormLabel htmlFor="exchange-offered-skill" required>
              Skill you will teach
            </FormLabel>
            {myTeaching.length > 0 ? (
              <Select
                id="exchange-offered-skill"
                value={offeredSkillName}
                onChange={(e) => setOfferedSkillName(e.target.value)}
                options={myTeaching.map((s) => ({ value: s, label: s }))}
              />
            ) : (
              <Input
                id="exchange-offered-skill"
                placeholder="e.g., React"
                value={offeredSkillName}
                onChange={(e) => setOfferedSkillName(e.target.value)}
                required
              />
            )}
          </div>

          <div>
            <FormLabel htmlFor="exchange-requested-skill" required>
              Skill you want to learn
            </FormLabel>
            {partnerTeaching.length > 0 ? (
              <Select
                id="exchange-requested-skill"
                value={requestedSkillName}
                onChange={(e) => setRequestedSkillName(e.target.value)}
                options={partnerTeaching.map((s) => ({ value: s, label: s }))}
              />
            ) : (
              <Input
                id="exchange-requested-skill"
                placeholder="e.g., Data Structures"
                value={requestedSkillName}
                onChange={(e) => setRequestedSkillName(e.target.value)}
                required
              />
            )}
          </div>
        </div>

        <div>
          <FormLabel htmlFor="exchange-objectives" required>
            Learning objectives
          </FormLabel>
          <Textarea
            id="exchange-objectives"
            rows={3}
            placeholder="What topics or concepts do you want to cover together?"
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            required
          />
        </div>

        {suggestedSlots.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground-muted flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-primary" />
              Common available windows (click to fill):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {suggestedSlots.slice(0, 4).map((slot, idx) => {
                const startD = new Date(slot.startTime);
                const pad = (n: number) => String(n).padStart(2, '0');
                const localVal = `${startD.getFullYear()}-${pad(startD.getMonth() + 1)}-${pad(startD.getDate())}T${pad(startD.getHours())}:${pad(startD.getMinutes())}`;
                const timeStr = startD.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setProposedDateTime(localVal)}
                    className="px-2 py-1 rounded-md border border-border bg-surface-muted hover:bg-surface-hover text-xs text-foreground cursor-pointer"
                  >
                    {slot.dayLabel} · {timeStr}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <FormLabel htmlFor="exchange-start-time" required>
              Proposed date & time
            </FormLabel>
            <Input
              id="exchange-start-time"
              type="datetime-local"
              value={proposedDateTime}
              onChange={(e) => setProposedDateTime(e.target.value)}
              required
            />
          </div>

          <div>
            <FormLabel htmlFor="exchange-duration" required>
              Duration
            </FormLabel>
            <Select
              id="exchange-duration"
              value={String(durationMinutes)}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              options={[
                { value: '30', label: '30 minutes' },
                { value: '45', label: '45 minutes' },
                { value: '60', label: '60 minutes' },
                { value: '90', label: '90 minutes' },
                { value: '120', label: '120 minutes' },
              ]}
            />
          </div>
        </div>

        <div>
          <FormLabel htmlFor="exchange-notes">Optional notes</FormLabel>
          <Input
            id="exchange-notes"
            placeholder="Any prep notes or preferred format"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={submitting}
            leftIcon={<ArrowLeftRight className="w-4 h-4" />}
          >
            Send Proposal
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
