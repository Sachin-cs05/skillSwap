import React, { useState } from 'react';
import type { ReportCategory, ReportTargetType } from '@skillswap/shared';
import { Flag } from 'lucide-react';
import { Alert, Button, Dialog, FormLabel, Select, Textarea } from '../ui/index.js';
import { api } from '../../services/api.js';

interface ReportDialogProps {
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  isOpen: boolean;
  onClose: () => void;
  onSubmitted?: () => void;
}

export const ReportDialog: React.FC<ReportDialogProps> = ({
  targetType,
  targetId,
  targetLabel,
  isOpen,
  onClose,
  onSubmitted,
}) => {
  const [category, setCategory] = useState<ReportCategory>('HARASSMENT');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await api.trust.submitReport({
      targetType,
      targetId,
      category,
      description: description.trim() || undefined,
    });
    setSubmitting(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    setDescription('');
    onSubmitted?.();
    onClose();
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={`Report ${targetLabel}`}
      description="Reports are confidential and reviewed by a moderator. Your identity is never shared with the reported user."
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert variant="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Select
          label="Reason"
          value={category}
          onChange={(e) => setCategory(e.target.value as ReportCategory)}
          options={[
            { value: 'HARASSMENT', label: 'Harassment or abusive behavior' },
            { value: 'SPAM', label: 'Spam or unsolicited promotion' },
            { value: 'IMPERSONATION', label: 'Impersonation' },
            { value: 'INAPPROPRIATE_CONTENT', label: 'Inappropriate content' },
            { value: 'PRIVACY', label: 'Privacy concern' },
            { value: 'OTHER', label: 'Other' },
          ]}
        />

        <div>
          <FormLabel htmlFor="report-description">Details (optional)</FormLabel>
          <Textarea
            id="report-description"
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Provide brief context to help reviewers..."
          />
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="danger"
            isLoading={submitting}
            leftIcon={<Flag className="w-3.5 h-3.5" />}
          >
            Submit Report
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
