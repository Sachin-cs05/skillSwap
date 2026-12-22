import React, { useState } from 'react';
import type { StudentSearchItem, PartnerRecommendation } from '@skillswap/shared';
import {
  BookOpen,
  Bookmark,
  Clock,
  ExternalLink,
  GraduationCap,
  Target,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { Avatar } from '../ui/Avatar.js';
import { Badge } from '../ui/Badge.js';
import { Button } from '../ui/Button.js';
import { Card } from '../ui/Card.js';
import { MatchScoreBadge } from './MatchScoreBadge.js';
import { MatchExplanationPill } from './MatchExplanationPill.js';
import { StudentProfileModal } from '../connections/StudentProfileModal.js';
import { api } from '../../services/api.js';

interface StudentCardProps {
  student: StudentSearchItem;
  recommendation?: PartnerRecommendation;
  onRefresh?: () => void;
}

export const StudentCard: React.FC<StudentCardProps> = ({
  student,
  recommendation,
  onRefresh,
}) => {
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isSaved, setIsSaved] = useState(recommendation?.isSaved || false);
  const [status, setStatus] = useState(student.connectionStatus);
  const [requestId, setRequestId] = useState(student.connectionRequestId);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSendRequest = async () => {
    setLoading(true);
    setFeedback(null);
    const res = await api.connections.sendRequest(student.id);
    setLoading(false);
    if (res.error) {
      setFeedback(res.error);
    } else {
      setStatus('REQUEST_SENT');
      setFeedback('Request sent');
      onRefresh?.();
    }
  };

  const handleCancelRequest = async () => {
    if (!requestId) return;
    setLoading(true);
    setFeedback(null);
    const res = await api.connections.cancelRequest(requestId);
    setLoading(false);
    if (res.error) {
      setFeedback(res.error);
    } else {
      setStatus('NONE');
      setRequestId(undefined);
      setFeedback('Cancelled');
      onRefresh?.();
    }
  };

  const handleAcceptRequest = async () => {
    if (!requestId) return;
    setLoading(true);
    setFeedback(null);
    const res = await api.connections.acceptRequest(requestId);
    setLoading(false);
    if (res.error) {
      setFeedback(res.error);
    } else {
      setStatus('FRIENDS');
      setFeedback('Connected');
      onRefresh?.();
    }
  };

  const handleToggleSave = async () => {
    setLoading(true);
    if (isSaved) {
      const res = await api.savedPartners.removeSavedPartner(student.id);
      setLoading(false);
      if (!res.error) setIsSaved(false);
    } else {
      const res = await api.savedPartners.savePartner(student.id);
      setLoading(false);
      if (!res.error) setIsSaved(true);
    }
  };

  return (
    <>
      <Card className="p-5 flex flex-col justify-between gap-4 hover:border-border-strong">
        <div className="space-y-3.5">
          {/* Student Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar src={student.avatarUrl} name={student.fullName} size="md" />
              <div className="min-w-0">
                <h3 className="font-semibold text-foreground text-sm truncate">{student.fullName}</h3>
                <p className="flex items-center gap-1 text-xs text-foreground-secondary truncate mt-0.5">
                  <GraduationCap className="w-3.5 h-3.5 text-foreground-muted shrink-0" aria-hidden="true" />
                  <span className="truncate">{student.college}</span>
                </p>
                <p className="text-xs text-foreground-muted truncate">
                  {student.branch} · {student.semester}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {recommendation && (
                <MatchScoreBadge
                  score={recommendation.matchScore}
                  breakdown={recommendation.scoreBreakdown}
                  size="sm"
                />
              )}
              <button
                type="button"
                onClick={handleToggleSave}
                disabled={loading}
                aria-pressed={isSaved}
                aria-label={isSaved ? 'Remove from saved partners' : 'Save learning partner'}
                title={isSaved ? 'Remove from saved' : 'Save partner'}
                className={`h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  isSaved
                    ? 'bg-accent-subtle text-accent-foreground border-accent-border'
                    : 'bg-surface hover:bg-surface-hover border-border text-foreground-muted hover:text-foreground'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
              </button>
            </div>
          </div>

          {recommendation && recommendation.explanations.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {recommendation.explanations.slice(0, 3).map((exp, idx) => (
                <MatchExplanationPill key={idx} explanation={exp} />
              ))}
            </div>
          )}

          {recommendation?.availability && recommendation.availability.status !== 'UNKNOWN' && (
            <p className="text-xs text-foreground-secondary flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
              <span>{recommendation.availability.summaryLabel}</span>
            </p>
          )}

          {student.bio && (
            <p className="text-xs text-foreground-secondary line-clamp-2 leading-relaxed">
              {student.bio}
            </p>
          )}

          {/* Skills Offered */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground-muted inline-flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Can teach</span>
            </span>
            {student.teachingSkills.length === 0 ? (
              <p className="text-xs text-foreground-muted italic">No skills listed</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {student.teachingSkills.slice(0, 4).map((ts, idx) => (
                  <Badge key={idx} variant="neutral" size="sm">
                    {ts.name}
                  </Badge>
                ))}
                {student.teachingSkills.length > 4 && (
                  <span className="text-xs text-foreground-muted self-center">
                    +{student.teachingSkills.length - 4} more
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Learning Goals */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground-muted inline-flex items-center gap-1">
              <Target className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Wants to learn</span>
            </span>
            {student.learningGoals.length === 0 ? (
              <p className="text-xs text-foreground-muted italic">No goals listed</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {student.learningGoals.slice(0, 4).map((lg, idx) => (
                  <Badge key={idx} variant="outline" size="sm">
                    {lg.name}
                  </Badge>
                ))}
                {student.learningGoals.length > 4 && (
                  <span className="text-xs text-foreground-muted self-center">
                    +{student.learningGoals.length - 4} more
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setProfileModalOpen(true)}
            leftIcon={<ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Preview
          </Button>

          <div className="flex items-center gap-2">
            {feedback && <span className="text-xs text-foreground-secondary">{feedback}</span>}

            {status === 'FRIENDS' && (
              <Badge variant="success" size="sm">
                <UserCheck className="w-3 h-3" aria-hidden="true" />
                Connected
              </Badge>
            )}

            {status === 'REQUEST_SENT' && (
              <Button
                variant="outline"
                size="sm"
                isLoading={loading}
                onClick={handleCancelRequest}
                leftIcon={<Clock className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Cancel Request
              </Button>
            )}

            {status === 'REQUEST_RECEIVED' && (
              <Button
                variant="primary"
                size="sm"
                isLoading={loading}
                onClick={handleAcceptRequest}
                leftIcon={<UserCheck className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Accept
              </Button>
            )}

            {status === 'NONE' && (
              <Button
                variant="primary"
                size="sm"
                isLoading={loading}
                onClick={handleSendRequest}
                leftIcon={<UserPlus className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Connect
              </Button>
            )}
          </div>
        </div>
      </Card>

      {profileModalOpen && (
        <StudentProfileModal
          student={student}
          isOpen={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
          onActionComplete={() => {
            onRefresh?.();
          }}
        />
      )}
    </>
  );
};
