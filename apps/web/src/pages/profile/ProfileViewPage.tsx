import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  Clock,
  Edit3,
  Eye,
  Globe,
  GraduationCap,
  Layers,
  Lock,
} from 'lucide-react';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  PageHeader,
  SectionHeader,
  Spinner,
} from '../../components/ui/index.js';
import { PageContainer } from '../../layouts/PageContainer.js';
import { LearningProgressSection } from '../../components/profile/LearningProgressSection.js';
import { apiService } from '../../services/api.js';
import type { StudentProfileDto } from '@skillswap/shared';

export const ProfileViewPage: React.FC = () => {
  const [profile, setProfile] = useState<StudentProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewPublic, setPreviewPublic] = useState(false);

  const loadProfile = () => {
    setLoading(true);
    setError(null);
    apiService.profile
      .getMyProfile()
      .then((res) => {
        if (res.data) {
          setProfile(res.data);
        } else {
          setError(res.error || 'Unable to load student profile.');
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load profile.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadProfile();
  }, []);

  if (loading) {
    return (
      <PageContainer>
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" label="Loading student profile..." />
        </div>
      </PageContainer>
    );
  }

  if (error || !profile) {
    return (
      <PageContainer maxWidth="narrow">
        <div className="space-y-4">
          <Alert variant="error" title="Profile Unavailable">
            {error || 'Unable to retrieve your student profile.'}
          </Alert>
          <div className="flex items-center gap-2">
            <Button variant="primary" size="sm" onClick={loadProfile}>
              Retry
            </Button>
            <ButtonLink to="/dashboard" variant="outline" size="sm">
              Back to Dashboard
            </ButtonLink>
          </div>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="narrow" className="space-y-6">
      <PageHeader
        title={previewPublic ? 'Peer Public Preview' : 'Academic Profile'}
        description={
          previewPublic
            ? 'Preview of fields visible to other SkillSwap students according to your visibility setting.'
            : 'Your academic identity, subjects you teach, and learning goals.'
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Eye className="w-4 h-4" aria-hidden="true" />}
              onClick={() => setPreviewPublic((prev) => !prev)}
            >
              {previewPublic ? 'Show Private Details' : 'Preview Public View'}
            </Button>
            {!previewPublic && (
              <ButtonLink
                to="/profile/edit"
                variant="primary"
                size="sm"
                leftIcon={<Edit3 className="w-4 h-4" aria-hidden="true" />}
              >
                Edit Profile
              </ButtonLink>
            )}
          </>
        }
      />

      {/* Core Identity Card */}
      <Card className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <Avatar src={profile.avatarUrl} name={profile.fullName} size="xl" />

          <div className="space-y-2 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-foreground truncate">{profile.fullName}</h2>
              <Badge variant={previewPublic ? 'accent' : 'neutral'} size="sm">
                {previewPublic ? 'Public Preview' : `Visibility: ${profile.visibility.replace('_', ' ')}`}
              </Badge>
            </div>

            {profile.bio ? (
              <p className="text-sm text-foreground-secondary leading-relaxed">{profile.bio}</p>
            ) : (
              <p className="text-sm text-foreground-muted italic">
                No biography added yet.
              </p>
            )}

            {!previewPublic && profile.email && (
              <p className="inline-flex items-center gap-1.5 text-xs text-foreground-muted">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Private email: {profile.email} (not shown to other students)</span>
              </p>
            )}
          </div>
        </div>

        {/* Academic Details */}
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-5 border-t border-border">
          <div className="p-3 rounded-lg bg-surface-muted border border-border-subtle space-y-1">
            <dt className="text-xs text-foreground-muted flex items-center gap-1.5 font-medium">
              <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Institution</span>
            </dt>
            <dd className="text-sm font-semibold text-foreground truncate" title={profile.college}>
              {profile.college}
            </dd>
          </div>

          <div className="p-3 rounded-lg bg-surface-muted border border-border-subtle space-y-1">
            <dt className="text-xs text-foreground-muted flex items-center gap-1.5 font-medium">
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Degree</span>
            </dt>
            <dd className="text-sm font-semibold text-foreground truncate" title={profile.degree}>
              {profile.degree}
            </dd>
          </div>

          <div className="p-3 rounded-lg bg-surface-muted border border-border-subtle space-y-1">
            <dt className="text-xs text-foreground-muted flex items-center gap-1.5 font-medium">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Department</span>
            </dt>
            <dd className="text-sm font-semibold text-foreground truncate" title={profile.branch}>
              {profile.branch}
            </dd>
          </div>

          <div className="p-3 rounded-lg bg-surface-muted border border-border-subtle space-y-1">
            <dt className="text-xs text-foreground-muted flex items-center gap-1.5 font-medium">
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Semester</span>
            </dt>
            <dd className="text-sm font-semibold text-foreground truncate" title={profile.semester}>
              {profile.semester}
            </dd>
          </div>
        </dl>

        {/* Languages & Study Mode */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-border text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-foreground-secondary font-medium">
              <Globe className="w-4 h-4 text-foreground-muted" aria-hidden="true" />
              Languages:
            </span>
            {profile.languages.length > 0 ? (
              profile.languages.map((lang) => (
                <Badge key={lang} variant="outline" size="sm">
                  {lang}
                </Badge>
              ))
            ) : (
              <span className="text-foreground-muted italic">Not specified</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-foreground-muted" aria-hidden="true" />
            <span className="text-foreground-secondary">Preferred mode:</span>
            <Badge variant="neutral" size="sm">
              {profile.preferredLearningMode.replace('_', ' ')}
            </Badge>
          </div>
        </div>
      </Card>

      {/* Teaching Skills & Learning Goals */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <SectionHeader
            title="Skills I Can Teach"
            description="Subjects you can explain or mentor."
            actions={<Badge variant="neutral" size="sm">{profile.teachingSkills.length}</Badge>}
          />

          {profile.teachingSkills.length === 0 ? (
            <div className="p-5 text-center border border-dashed border-border rounded-lg text-xs sm:text-sm text-foreground-muted">
              No teaching skills added yet.{' '}
              {!previewPublic && (
                <Link to="/profile/edit" className="text-primary font-medium hover:underline">
                  Add skills
                </Link>
              )}
            </div>
          ) : (
            <ul className="space-y-2">
              {profile.teachingSkills.map((ts) => (
                <li
                  key={ts.id}
                  className="p-3 rounded-lg bg-surface-muted border border-border-subtle flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-sm text-foreground block truncate">{ts.name}</span>
                    {ts.category && <span className="text-xs text-foreground-muted">{ts.category}</span>}
                  </div>
                  <Badge variant="outline" size="sm">
                    {ts.proficiency}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="space-y-4">
          <SectionHeader
            title="Learning Goals"
            description="Topics you are actively studying."
            actions={<Badge variant="neutral" size="sm">{profile.learningGoals.length}</Badge>}
          />

          {profile.learningGoals.length === 0 ? (
            <div className="p-5 text-center border border-dashed border-border rounded-lg text-xs sm:text-sm text-foreground-muted">
              No learning goals added yet.{' '}
              {!previewPublic && (
                <Link to="/profile/edit" className="text-primary font-medium hover:underline">
                  Add learning goals
                </Link>
              )}
            </div>
          ) : (
            <ul className="space-y-2">
              {profile.learningGoals.map((lg) => (
                <li
                  key={lg.id}
                  className="p-3 rounded-lg bg-surface-muted border border-border-subtle space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm text-foreground truncate">{lg.name}</span>
                    <Badge variant="outline" size="sm">
                      {lg.priority}
                    </Badge>
                  </div>
                  {lg.targetDescription && (
                    <p className="text-xs text-foreground-secondary">{lg.targetDescription}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {!previewPublic && <LearningProgressSection />}
    </PageContainer>
  );
};
