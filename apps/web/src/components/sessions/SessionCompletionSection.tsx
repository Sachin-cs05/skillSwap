import React, { useState, useEffect, useCallback } from 'react';
import type {
  LearningSessionDto,
  SessionFeedbackDto,
} from '@skillswap/shared';
import { BookOpen, CheckCircle2, Star } from 'lucide-react';
import { Alert, Badge, Button, Card, FormLabel, Input, Select, Textarea } from '../ui/index.js';
import { api } from '../../services/api.js';

interface SessionCompletionSectionProps {
  session: LearningSessionDto;
  currentUserId: string;
}

export const SessionCompletionSection: React.FC<SessionCompletionSectionProps> = ({
  session,
  currentUserId,
}) => {
  const [topicsCovered, setTopicsCovered] = useState('');
  const [completedObjectives, setCompletedObjectives] = useState('');
  const [unfinishedObjectives, setUnfinishedObjectives] = useState('');
  const [reflection, setReflection] = useState('');
  const [nextSteps, setNextSteps] = useState('');
  const [privateNotes, setPrivateNotes] = useState('');
  const [savingOutcome, setSavingOutcome] = useState(false);
  const [outcomeMsg, setOutcomeMsg] = useState<string | null>(null);
  const [outcomeErr, setOutcomeErr] = useState<string | null>(null);

  const otherParticipants = session.participants.filter(
    (p) => p.userId !== currentUserId && p.status === 'ACCEPTED'
  );
  const [revieweeId, setRevieweeId] = useState(otherParticipants[0]?.userId || '');
  const [clarityRating, setClarityRating] = useState(5);
  const [preparationRating, setPreparationRating] = useState(5);
  const [communicationRating, setCommunicationRating] = useState(5);
  const [collaborationRating, setCollaborationRating] = useState(5);
  const [overallRating, setOverallRating] = useState(5);
  const [comment, setComment] = useState('');
  const [feedbackList, setFeedbackList] = useState<SessionFeedbackDto[]>([]);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [feedbackErr, setFeedbackErr] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [outRes, fbRes] = await Promise.all([
      api.progress.getSessionOutcome(session.id),
      api.progress.getSessionFeedback(session.id),
    ]);
    if (outRes.data) {
      setTopicsCovered(outRes.data.topicsCovered || '');
      setCompletedObjectives(outRes.data.completedObjectives || '');
      setUnfinishedObjectives(outRes.data.unfinishedObjectives || '');
      setReflection(outRes.data.reflection || '');
      setNextSteps(outRes.data.nextSteps || '');
      setPrivateNotes(outRes.data.privateNotes || '');
    }
    if (fbRes.data) {
      setFeedbackList(fbRes.data);
    }
  }, [session.id]);

  useEffect(() => {
    if (session.status === 'COMPLETED') {
      void loadData();
    }
  }, [session.status, loadData]);

  if (session.status !== 'COMPLETED') return null;

  const handleSaveOutcome = async (e: React.FormEvent) => {
    e.preventDefault();
    setOutcomeErr(null);
    setOutcomeMsg(null);
    if (topicsCovered.trim().length < 2) {
      setOutcomeErr('Please enter the topics covered.');
      return;
    }
    setSavingOutcome(true);
    const res = await api.progress.upsertSessionOutcome(session.id, {
      topicsCovered: topicsCovered.trim(),
      completedObjectives: completedObjectives.trim() || undefined,
      unfinishedObjectives: unfinishedObjectives.trim() || undefined,
      reflection: reflection.trim() || undefined,
      nextSteps: nextSteps.trim() || undefined,
      privateNotes: privateNotes.trim() || undefined,
    });
    setSavingOutcome(false);
    if (res.error) setOutcomeErr(res.error);
    else setOutcomeMsg('Learning outcome saved.');
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackErr(null);
    setFeedbackMsg(null);
    if (!revieweeId) {
      setFeedbackErr('Select a participant to review.');
      return;
    }
    setSubmittingFeedback(true);
    const res = await api.progress.submitSessionFeedback(session.id, {
      revieweeId,
      clarityRating,
      preparationRating,
      communicationRating,
      collaborationRating,
      overallRating,
      comment: comment.trim() || undefined,
    });
    setSubmittingFeedback(false);
    if (res.error) {
      setFeedbackErr(res.error);
    } else {
      setFeedbackMsg('Feedback submitted.');
      setComment('');
      void loadData();
    }
  };

  const alreadyReviewedSelected = feedbackList.some(
    (f) => f.reviewerId === currentUserId && f.revieweeId === revieweeId
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Learning Outcome Card */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary" />
            Session Learning Outcome
          </h2>
          <Badge variant="success" size="sm">Completed Session</Badge>
        </div>

        {outcomeErr && <Alert variant="error" onClose={() => setOutcomeErr(null)}>{outcomeErr}</Alert>}
        {outcomeMsg && <Alert variant="success" onClose={() => setOutcomeMsg(null)}>{outcomeMsg}</Alert>}

        <form onSubmit={handleSaveOutcome} className="space-y-3">
          <div>
            <FormLabel htmlFor="outcome-topics" required>Topics covered</FormLabel>
            <Input
              id="outcome-topics"
              value={topicsCovered}
              onChange={(e) => setTopicsCovered(e.target.value)}
              placeholder="e.g., Binary trees, BFS vs DFS"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FormLabel htmlFor="outcome-completed">Completed objectives</FormLabel>
              <Textarea
                id="outcome-completed"
                rows={2}
                value={completedObjectives}
                onChange={(e) => setCompletedObjectives(e.target.value)}
                placeholder="What you mastered"
              />
            </div>
            <div>
              <FormLabel htmlFor="outcome-unfinished">Needs more practice</FormLabel>
              <Textarea
                id="outcome-unfinished"
                rows={2}
                value={unfinishedObjectives}
                onChange={(e) => setUnfinishedObjectives(e.target.value)}
                placeholder="Remaining gaps"
              />
            </div>
          </div>
          <div>
            <FormLabel htmlFor="outcome-next">Next learning step</FormLabel>
            <Input
              id="outcome-next"
              value={nextSteps}
              onChange={(e) => setNextSteps(e.target.value)}
              placeholder="e.g., Solve 5 graph traversal problems"
            />
          </div>
          <div>
            <FormLabel htmlFor="outcome-reflection">Reflection & private notes</FormLabel>
            <Textarea
              id="outcome-reflection"
              rows={2}
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              placeholder="Key takeaways from this session"
            />
          </div>
          <Button type="submit" variant="primary" size="sm" isLoading={savingOutcome} leftIcon={<CheckCircle2 className="w-4 h-4" />}>
            Save Learning Outcome
          </Button>
        </form>
      </Card>

      {/* Peer Feedback Card */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <Star className="w-4 h-4 text-primary" />
            Peer Feedback
          </h2>
          <span className="text-xs text-foreground-muted">Participant-private</span>
        </div>

        {feedbackErr && <Alert variant="error" onClose={() => setFeedbackErr(null)}>{feedbackErr}</Alert>}
        {feedbackMsg && <Alert variant="success" onClose={() => setFeedbackMsg(null)}>{feedbackMsg}</Alert>}

        {otherParticipants.length > 0 && !alreadyReviewedSelected && (
          <form onSubmit={handleSubmitFeedback} className="space-y-3">
            <Select
              label="Study partner"
              value={revieweeId}
              onChange={(e) => setRevieweeId(e.target.value)}
              options={otherParticipants.map((p) => ({ value: p.userId, label: p.fullName }))}
            />
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {[
                { label: 'Clarity', val: clarityRating, set: setClarityRating },
                { label: 'Prep', val: preparationRating, set: setPreparationRating },
                { label: 'Comm.', val: communicationRating, set: setCommunicationRating },
                { label: 'Collab.', val: collaborationRating, set: setCollaborationRating },
                { label: 'Overall', val: overallRating, set: setOverallRating },
              ].map((item) => (
                <Select
                  key={item.label}
                  label={item.label}
                  value={String(item.val)}
                  onChange={(e) => item.set(Number(e.target.value))}
                  options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n}/5` }))}
                />
              ))}
            </div>
            <Textarea
              label="Constructive feedback (optional)"
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share helpful, specific feedback..."
            />
            <Button type="submit" variant="primary" size="sm" isLoading={submittingFeedback}>
              Submit Feedback
            </Button>
          </form>
        )}

        {feedbackList.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-border">
            <p className="text-xs font-semibold text-foreground-muted uppercase tracking-wider">
              Session Feedback Records
            </p>
            {feedbackList.map((fb) => (
              <div key={fb.id} className="p-3 rounded-lg bg-surface-muted border border-border-subtle text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">
                    {fb.reviewerId === currentUserId ? `You → ${fb.revieweeName}` : `${fb.reviewerName} → You`}
                  </span>
                  <Badge variant="neutral" size="sm">Overall {fb.overallRating}/5</Badge>
                </div>
                {fb.comment && <p className="text-foreground-secondary">{fb.comment}</p>}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
