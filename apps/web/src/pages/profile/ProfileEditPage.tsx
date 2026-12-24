import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Save, Trash2 } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Dialog,
  Input,
  PageHeader,
  SectionHeader,
  Select,
  Spinner,
  Textarea,
} from '../../components/ui/index.js';
import { PageContainer } from '../../layouts/PageContainer.js';
import { apiService } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.js';
import type {
  PreferredLearningMode,
  ProfileVisibility,
  SkillProficiency,
  GoalPriority,
  AvailabilitySlotDto,
} from '@skillswap/shared';

export const ProfileEditPage: React.FC = () => {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [college, setCollege] = useState('');
  const [degree, setDegree] = useState('');
  const [branch, setBranch] = useState('');
  const [semester, setSemester] = useState('');
  const [bio, setBio] = useState('');
  const [languages, setLanguages] = useState<string[]>([]);
  const [newLanguage, setNewLanguage] = useState('');
  const [preferredLearningMode, setPreferredLearningMode] = useState<PreferredLearningMode>('HYBRID');
  const [visibility, setVisibility] = useState<ProfileVisibility>('PUBLIC');

  const [availabilityTimezone, setAvailabilityTimezone] = useState<string>(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  );
  const [preferredSessionMinutes, setPreferredSessionMinutes] = useState<number>(60);
  const [availabilitySlots, setAvailabilitySlots] = useState<AvailabilitySlotDto[]>([]);
  const [newSlotDay, setNewSlotDay] = useState<number>(1);
  const [newSlotStart, setNewSlotStart] = useState<string>('18:00');
  const [newSlotEnd, setNewSlotEnd] = useState<string>('20:00');

  // Privacy & Account Deletion (Task 7.4)
  const [discoverable, setDiscoverable] = useState(true);
  const [showOnlineStatus, setShowOnlineStatus] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [teachingSkills, setTeachingSkills] = useState<
    { name: string; category?: string; proficiency: SkillProficiency }[]
  >([]);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillProficiency, setNewSkillProficiency] = useState<SkillProficiency>('INTERMEDIATE');

  const [learningGoals, setLearningGoals] = useState<
    { name: string; category?: string; targetDescription?: string; priority: GoalPriority }[]
  >([]);
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalDescription, setNewGoalDescription] = useState('');
  const [newGoalPriority, setNewGoalPriority] = useState<GoalPriority>('MEDIUM');

  useEffect(() => {
    apiService.profile
      .getMyProfile()
      .then((res) => {
        if (res.data) {
          const p = res.data;
          setFullName(p.fullName);
          setAvatarUrl(p.avatarUrl || '');
          setCollege(p.college);
          setDegree(p.degree);
          setBranch(p.branch);
          setSemester(p.semester);
          setBio(p.bio || '');
          setLanguages(p.languages || []);
          setPreferredLearningMode(p.preferredLearningMode);
          setVisibility(p.visibility);
          setTeachingSkills(
            p.teachingSkills.map((ts) => ({
              name: ts.name,
              category: ts.category || 'General',
              proficiency: ts.proficiency,
            }))
          );
          setLearningGoals(
            p.learningGoals.map((lg) => ({
              name: lg.name,
              category: lg.category || 'General',
              targetDescription: lg.targetDescription || '',
              priority: lg.priority,
            }))
          );
          void apiService.availability.getMe().then((availResult) => {
            if (availResult.data) {
              setAvailabilityTimezone(availResult.data.timezone || 'UTC');
              setPreferredSessionMinutes(availResult.data.preferredSessionMinutes || 60);
              setAvailabilitySlots(availResult.data.slots || []);
            }
          });
          void apiService.trust.getPrivacySettings().then((privRes) => {
            if (privRes.data) {
              setDiscoverable(privRes.data.discoverable);
              setShowOnlineStatus(privRes.data.showOnlineStatus);
            }
          });
          setIsDirty(false);
        } else {
          setError(res.error || 'Failed to load profile details.');
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load profile.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const markDirty = () => {
    if (!isDirty) setIsDirty(true);
  };

  const handleBackOrCancel = () => {
    if (isDirty) {
      setDiscardConfirmOpen(true);
    } else {
      navigate('/profile');
    }
  };

  const handleAddLanguage = () => {
    const trimmed = newLanguage.trim();
    if (trimmed && !languages.includes(trimmed)) {
      setLanguages([...languages, trimmed]);
      setNewLanguage('');
      markDirty();
    }
  };

  const handleRemoveLanguage = (langToRemove: string) => {
    setLanguages(languages.filter((l) => l !== langToRemove));
    markDirty();
  };

  const handleAddTeachingSkill = () => {
    const trimmed = newSkillName.trim();
    if (!trimmed) return;
    if (teachingSkills.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('You have already added this teaching skill.');
      return;
    }
    setTeachingSkills([...teachingSkills, { name: trimmed, proficiency: newSkillProficiency }]);
    setNewSkillName('');
    setError(null);
    markDirty();
  };

  const handleRemoveTeachingSkill = (index: number) => {
    setTeachingSkills(teachingSkills.filter((_, i) => i !== index));
    markDirty();
  };

  const handleUpdateTeachingSkillProficiency = (index: number, proficiency: SkillProficiency) => {
    setTeachingSkills(
      teachingSkills.map((skill, i) => (i === index ? { ...skill, proficiency } : skill))
    );
    markDirty();
  };

  const handleAddLearningGoal = () => {
    const trimmed = newGoalName.trim();
    if (!trimmed) return;
    if (learningGoals.some((g) => g.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('You have already added this learning goal.');
      return;
    }
    setLearningGoals([
      ...learningGoals,
      {
        name: trimmed,
        targetDescription: newGoalDescription.trim() || undefined,
        priority: newGoalPriority,
      },
    ]);
    setNewGoalName('');
    setNewGoalDescription('');
    setError(null);
    markDirty();
  };

  const handleRemoveLearningGoal = (index: number) => {
    setLearningGoals(learningGoals.filter((_, i) => i !== index));
    markDirty();
  };

  const handleUpdateLearningGoal = (
    index: number,
    updates: Partial<{ priority: GoalPriority; targetDescription: string }>
  ) => {
    setLearningGoals(
      learningGoals.map((goal, i) => (i === index ? { ...goal, ...updates } : goal))
    );
    markDirty();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    setError(null);
    setSuccess(null);

    if (!fullName.trim() || !college.trim() || !degree.trim() || !branch.trim() || !semester.trim()) {
      setError('Please fill in all required personal and academic fields.');
      return;
    }

    // Commit any staged draft entries in the inputs so users don't lose typed skills/goals if they click Save directly
    const pendingLang = newLanguage.trim();
    const effectiveLanguages =
      pendingLang && !languages.includes(pendingLang) ? [...languages, pendingLang] : languages;

    const pendingSkill = newSkillName.trim();
    let effectiveTeachingSkills = teachingSkills;
    if (pendingSkill) {
      if (teachingSkills.some((s) => s.name.toLowerCase() === pendingSkill.toLowerCase())) {
        setError('You have already added this teaching skill.');
        return;
      }
      effectiveTeachingSkills = [
        ...teachingSkills,
        { name: pendingSkill, proficiency: newSkillProficiency },
      ];
    }

    const pendingGoal = newGoalName.trim();
    let effectiveLearningGoals = learningGoals;
    if (pendingGoal) {
      if (learningGoals.some((g) => g.name.toLowerCase() === pendingGoal.toLowerCase())) {
        setError('You have already added this learning goal.');
        return;
      }
      effectiveLearningGoals = [
        ...learningGoals,
        {
          name: pendingGoal,
          targetDescription: newGoalDescription.trim() || undefined,
          priority: newGoalPriority,
        },
      ];
    }

    setSaving(true);
    try {
      const profileResult = await apiService.profile.updateMyProfile({
        fullName: fullName.trim(),
        avatarUrl: avatarUrl.trim() || null,
        college: college.trim(),
        degree: degree.trim(),
        branch: branch.trim(),
        semester: semester.trim(),
        bio: bio.trim() || null,
        languages: effectiveLanguages,
        preferredLearningMode,
        visibility,
      });
      if (profileResult.error) throw new Error(profileResult.error);

      const skillsResult = await apiService.profile.setTeachingSkills(effectiveTeachingSkills);
      if (skillsResult.error) throw new Error(skillsResult.error);

      const goalsResult = await apiService.profile.setLearningGoals(effectiveLearningGoals);
      if (goalsResult.error) throw new Error(goalsResult.error);

      setLanguages(effectiveLanguages);
      setNewLanguage('');
      setTeachingSkills(effectiveTeachingSkills);
      setNewSkillName('');
      setLearningGoals(effectiveLearningGoals);
      setNewGoalName('');
      setNewGoalDescription('');

      const availSave = await apiService.availability.updateMe({
        timezone: availabilityTimezone,
        preferredSessionMinutes,
        slots: availabilitySlots,
      });
      if (availSave.error) throw new Error(availSave.error);

      const privSave = await apiService.trust.updatePrivacySettings({
        discoverable,
        showOnlineStatus,
      });
      if (privSave.error) throw new Error(privSave.error);

      await refreshUser();
      setIsDirty(false);
      setSuccess('Profile and skills saved successfully.');
      setTimeout(() => navigate('/profile'), 800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <PageContainer maxWidth="narrow">
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" label="Loading profile editor..." />
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="narrow" className="space-y-6">
      <PageHeader
        title="Edit Academic Profile"
        description="Update your academic background, privacy visibility, teaching skills, and learning goals."
        backLink={
          <Button
            variant="ghost"
            size="sm"
            onClick={handleBackOrCancel}
            leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
            className="-ml-2"
          >
            Back to Profile
          </Button>
        }
        actions={
          <Button
            type="button"
            variant="primary"
            onClick={handleSubmit}
            isLoading={saving}
            leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
          >
            Save Changes
          </Button>
        }
      />

      {error && (
        <Alert variant="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert variant="success" onClose={() => setSuccess(null)}>
          {success}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Personal & Academic Information */}
        <Card className="space-y-5">
          <SectionHeader
            title="Personal & Academic Details"
            description="Shown on your profile card according to your visibility setting."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                markDirty();
              }}
              required
            />
            <Input
              label="Avatar Image URL (Optional)"
              placeholder="https://..."
              value={avatarUrl}
              onChange={(e) => {
                setAvatarUrl(e.target.value);
                markDirty();
              }}
              helperText="Direct image URL, or leave blank for initials."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="College or University"
              value={college}
              onChange={(e) => {
                setCollege(e.target.value);
                markDirty();
              }}
              required
            />
            <Input
              label="Degree"
              value={degree}
              onChange={(e) => {
                setDegree(e.target.value);
                markDirty();
              }}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Branch / Department"
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value);
                markDirty();
              }}
              required
            />
            <Input
              label="Semester / Year"
              value={semester}
              onChange={(e) => {
                setSemester(e.target.value);
                markDirty();
              }}
              required
            />
          </div>

          <Textarea
            label="Biography"
            rows={3}
            maxLength={500}
            value={bio}
            onChange={(e) => {
              setBio(e.target.value);
              markDirty();
            }}
            placeholder="Share your study focus, coursework, or preferred collaboration pace..."
            helperText={`${bio.length} / 500 characters`}
          />
        </Card>

        {/* Section 2: Preferences & Privacy */}
        <Card className="space-y-5">
          <SectionHeader
            title="Study Preferences & Privacy"
            description="Control who can view your profile and how you prefer to study."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Preferred Learning Mode"
              value={preferredLearningMode}
              onChange={(e) => {
                setPreferredLearningMode(e.target.value as PreferredLearningMode);
                markDirty();
              }}
              options={[
                { value: 'HYBRID', label: 'Hybrid (Online & In-Person)' },
                { value: 'ONLINE', label: 'Online Study Sessions Only' },
                { value: 'IN_PERSON', label: 'In-Person Campus Meetups Only' },
              ]}
            />

            <Select
              label="Profile Visibility"
              value={visibility}
              onChange={(e) => {
                setVisibility(e.target.value as ProfileVisibility);
                markDirty();
              }}
              options={[
                { value: 'PUBLIC', label: 'Public (All SkillSwap Students)' },
                { value: 'CAMPUS_ONLY', label: 'Campus Only (Same College)' },
                { value: 'CONNECTIONS_ONLY', label: 'Connections Only' },
              ]}
            />
          </div>

          <div className="space-y-2.5 pt-2">
            <div className="flex flex-col sm:flex-row gap-2 items-end">
              <div className="flex-1 w-full">
                <Input
                  label="Languages Spoken"
                  placeholder="e.g. English, Spanish, Hindi"
                  value={newLanguage}
                  onChange={(e) => setNewLanguage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddLanguage();
                    }
                  }}
                />
              </div>
              <Button type="button" variant="secondary" size="md" onClick={handleAddLanguage}>
                Add Language
              </Button>
            </div>

            {languages.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {languages.map((lang) => (
                  <span
                    key={lang}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-muted border border-border text-xs font-medium text-foreground"
                  >
                    <span>{lang}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveLanguage(lang)}
                      aria-label={`Remove ${lang}`}
                      className="text-foreground-muted hover:text-foreground cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* Section 3: Teaching Skills */}
        <Card className="space-y-4">
          <SectionHeader
            title="Skills I Can Teach"
            description="Topics you can mentor or explain to partners."
            actions={<Badge variant="neutral" size="sm">{teachingSkills.length} added</Badge>}
          />

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 rounded-lg bg-surface-muted border border-border-subtle items-end">
            <div className="sm:col-span-7">
              <Input
                label="Skill Name"
                placeholder="e.g. Data Structures, React, Linear Algebra"
                value={newSkillName}
                onChange={(e) => {
                  setNewSkillName(e.target.value);
                  markDirty();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTeachingSkill();
                  }
                }}
              />
            </div>
            <div className="sm:col-span-3">
              <Select
                label="Proficiency"
                value={newSkillProficiency}
                onChange={(e) => setNewSkillProficiency(e.target.value as SkillProficiency)}
                options={[
                  { value: 'BEGINNER', label: 'Beginner' },
                  { value: 'INTERMEDIATE', label: 'Intermediate' },
                  { value: 'ADVANCED', label: 'Advanced' },
                ]}
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={handleAddTeachingSkill}
                leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
              >
                Add
              </Button>
            </div>
          </div>

          {teachingSkills.length > 0 && (
            <ul className="space-y-2">
              {teachingSkills.map((skill, index) => (
                <li
                  key={`${skill.name}-${index}`}
                  className="p-3 rounded-lg bg-surface-muted border border-border-subtle flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="font-medium text-sm text-foreground truncate">{skill.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Proficiency for ${skill.name}`}
                      value={skill.proficiency}
                      onChange={(e) =>
                        handleUpdateTeachingSkillProficiency(index, e.target.value as SkillProficiency)
                      }
                      className="h-8 rounded-md border border-border bg-surface px-2 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="BEGINNER">Beginner</option>
                      <option value="INTERMEDIATE">Intermediate</option>
                      <option value="ADVANCED">Advanced</option>
                    </select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveTeachingSkill(index)}
                      aria-label={`Remove ${skill.name}`}
                    >
                      <Trash2 className="w-4 h-4 text-foreground-muted" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Section 4: Learning Goals */}
        <Card className="space-y-4">
          <SectionHeader
            title="Learning Goals"
            description="Courses or skills you want to focus on."
            actions={<Badge variant="neutral" size="sm">{learningGoals.length} added</Badge>}
          />

          <div className="space-y-3 p-4 rounded-lg bg-surface-muted border border-border-subtle">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <Input
                  label="Topic or Course Goal"
                  placeholder="e.g. Operating Systems, System Design"
                  value={newGoalName}
                  onChange={(e) => {
                    setNewGoalName(e.target.value);
                    markDirty();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddLearningGoal();
                    }
                  }}
                />
              </div>
              <div className="sm:col-span-4">
                <Select
                  label="Priority"
                  value={newGoalPriority}
                  onChange={(e) => setNewGoalPriority(e.target.value as GoalPriority)}
                  options={[
                    { value: 'LOW', label: 'Low Priority' },
                    { value: 'MEDIUM', label: 'Medium Priority' },
                    { value: 'HIGH', label: 'High Priority' },
                  ]}
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 items-end">
              <div className="flex-1 w-full">
                <Input
                  label="Goal Notes (Optional)"
                  placeholder="e.g. Preparing for midterm exams"
                  value={newGoalDescription}
                  onChange={(e) => {
                    setNewGoalDescription(e.target.value);
                    markDirty();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddLearningGoal();
                    }
                  }}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={handleAddLearningGoal}
                leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
              >
                Add Goal
              </Button>
            </div>
          </div>

          {learningGoals.length > 0 && (
            <ul className="space-y-2">
              {learningGoals.map((goal, index) => (
                <li
                  key={`${goal.name}-${index}`}
                  className="p-3 rounded-lg bg-surface-muted border border-border-subtle space-y-2"
                >
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                    <span className="font-medium text-sm text-foreground truncate flex-1">{goal.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Priority for ${goal.name}`}
                        value={goal.priority}
                        onChange={(e) =>
                          handleUpdateLearningGoal(index, { priority: e.target.value as GoalPriority })
                        }
                        className="h-8 rounded-md border border-border bg-surface px-2 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="LOW">Low Priority</option>
                        <option value="MEDIUM">Medium Priority</option>
                        <option value="HIGH">High Priority</option>
                      </select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveLearningGoal(index)}
                        aria-label={`Remove ${goal.name}`}
                      >
                        <Trash2 className="w-4 h-4 text-foreground-muted" />
                      </Button>
                    </div>
                  </div>
                  <input
                    type="text"
                    aria-label={`Notes for ${goal.name}`}
                    placeholder="Optional notes..."
                    value={goal.targetDescription || ''}
                    onChange={(e) =>
                      handleUpdateLearningGoal(index, { targetDescription: e.target.value })
                    }
                    className="w-full h-8 rounded-md border border-border bg-surface px-2.5 text-xs text-foreground placeholder:text-foreground-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Weekly Availability */}
        <Card className="p-6 space-y-5">
          <SectionHeader
            title="Weekly Study Availability"
            description="Set your recurring weekly study windows so compatible partners can see common meeting times."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Your Timezone (IANA)"
              value={availabilityTimezone}
              onChange={(e) => {
                setAvailabilityTimezone(e.target.value);
                markDirty();
              }}
              placeholder="e.g. America/New_York or Asia/Kolkata"
            />
            <Select
              label="Preferred Session Duration"
              value={String(preferredSessionMinutes)}
              onChange={(e) => {
                setPreferredSessionMinutes(Number(e.target.value));
                markDirty();
              }}
              options={[
                { value: '30', label: '30 minutes' },
                { value: '45', label: '45 minutes' },
                { value: '60', label: '60 minutes' },
                { value: '90', label: '90 minutes' },
                { value: '120', label: '120 minutes' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <Select
              label="Weekday"
              value={String(newSlotDay)}
              onChange={(e) => setNewSlotDay(Number(e.target.value))}
              options={[
                { value: '0', label: 'Sunday' },
                { value: '1', label: 'Monday' },
                { value: '2', label: 'Tuesday' },
                { value: '3', label: 'Wednesday' },
                { value: '4', label: 'Thursday' },
                { value: '5', label: 'Friday' },
                { value: '6', label: 'Saturday' },
              ]}
            />
            <Input
              label="Start"
              type="time"
              value={newSlotStart}
              onChange={(e) => setNewSlotStart(e.target.value)}
            />
            <Input
              label="End"
              type="time"
              value={newSlotEnd}
              onChange={(e) => setNewSlotEnd(e.target.value)}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (!newSlotStart || !newSlotEnd || newSlotStart === newSlotEnd) return;
                setAvailabilitySlots((prev) => [
                  ...prev,
                  {
                    dayOfWeek: newSlotDay,
                    startTime: newSlotStart,
                    endTime: newSlotEnd,
                    isEnabled: true,
                  },
                ]);
                markDirty();
              }}
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Window
            </Button>
          </div>

          {availabilitySlots.length > 0 && (
            <ul className="space-y-2">
              {availabilitySlots.map((slot, idx) => {
                const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                return (
                  <li
                    key={idx}
                    className="p-2.5 rounded-lg bg-surface-muted border border-border-subtle flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="neutral" size="sm">
                        {dayNames[slot.dayOfWeek] || 'Day'}
                      </Badge>
                      <span className="font-medium text-foreground">
                        {slot.startTime} – {slot.endTime}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setAvailabilitySlots((prev) => prev.filter((_, i) => i !== idx));
                        markDirty();
                      }}
                      aria-label="Remove availability window"
                    >
                      <Trash2 className="w-4 h-4 text-foreground-muted" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Privacy & Account Controls (Task 7.4) */}
        <Card className="p-6 space-y-4">
          <SectionHeader
            title="Privacy & Account Controls"
            description="Control how you appear in partner discovery and real-time presence."
          />
          <div className="space-y-3">
            <Checkbox
              label="Appear in partner discovery recommendations"
              checked={discoverable}
              onChange={(e) => {
                setDiscoverable(e.target.checked);
                markDirty();
              }}
            />
            <Checkbox
              label="Show my online status to connected study partners"
              checked={showOnlineStatus}
              onChange={(e) => {
                setShowOnlineStatus(e.target.checked);
                markDirty();
              }}
            />
          </div>
          <div className="pt-3 border-t border-border flex items-center justify-between gap-4">
            <div className="text-xs text-foreground-secondary">
              Permanently delete your account, profile, and personal learning history.
            </div>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                setDeleteError(null);
                setDeletePassword('');
                setDeleteConfirmText('');
                setDeleteDialogOpen(true);
              }}
            >
              Delete Account
            </Button>
          </div>
        </Card>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button variant="ghost" onClick={handleBackOrCancel} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={saving}
            leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
          >
            Save All Changes
          </Button>
        </div>
      </form>

      <ConfirmDialog
        isOpen={discardConfirmOpen}
        onClose={() => setDiscardConfirmOpen(false)}
        onConfirm={() => {
          setDiscardConfirmOpen(false);
          navigate('/profile');
        }}
        title="Discard Unsaved Changes?"
        description="You have unsaved edits to your student profile. Leaving now will discard them."
        confirmLabel="Discard Changes"
        cancelLabel="Keep Editing"
        variant="danger"
      />

      <Dialog
        isOpen={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Delete Your Account?"
        description="This permanently deletes your profile, availability, milestones, and active sessions. Type DELETE and enter your password to confirm."
        size="sm"
      >
        <div className="space-y-4">
          {deleteError && (
            <Alert variant="error" onClose={() => setDeleteError(null)}>
              {deleteError}
            </Alert>
          )}
          <Input
            label="Current Password"
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Enter your password"
          />
          <Input
            label='Type "DELETE" to confirm'
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="DELETE"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteDialogOpen(false)} disabled={deletingAccount}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={deletingAccount}
              disabled={deleteConfirmText !== 'DELETE' || !deletePassword}
              onClick={async () => {
                setDeletingAccount(true);
                setDeleteError(null);
                const res = await apiService.trust.deleteAccount(deletePassword);
                setDeletingAccount(false);
                if (res.error) {
                  setDeleteError(res.error);
                  return;
                }
                navigate('/');
              }}
            >
              Permanently Delete
            </Button>
          </div>
        </div>
      </Dialog>
    </PageContainer>
  );
};
