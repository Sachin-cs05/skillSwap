import type {
  StudentProfileDto,
  UpdateProfileInput,
  SkillDto,
  SkillProficiency,
  GoalPriority,
  UserAvailabilityDto,
  AvailabilityOverlapResult,
  LearningProgressSummaryDto,
  LearningMilestoneDto,
  CreateMilestoneInput,
  UpdateMilestoneInput,
  SessionOutcomeDto,
  UpsertSessionOutcomeInput,
  SessionFeedbackDto,
  SubmitSessionFeedbackInput,
} from '@skillswap/shared';
import { apiRequest, type ApiResult } from './client.js';

export const profileApi = {
  async getMyProfile(): Promise<ApiResult<StudentProfileDto>> {
    return apiRequest<StudentProfileDto>('/profile/me');
  },

  async updateMyProfile(input: UpdateProfileInput): Promise<ApiResult<StudentProfileDto>> {
    return apiRequest<StudentProfileDto>('/profile/me', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async getSkills(query?: string): Promise<ApiResult<SkillDto[]>> {
    const q = query ? `?q=${encodeURIComponent(query)}` : '';
    return apiRequest<SkillDto[]>(`/profile/skills${q}`);
  },

  async setTeachingSkills(
    skills: { name: string; category?: string; proficiency: SkillProficiency }[]
  ): Promise<ApiResult<StudentProfileDto>> {
    return apiRequest<StudentProfileDto>('/profile/teaching-skills', {
      method: 'PUT',
      body: JSON.stringify({ skills }),
    });
  },

  async setLearningGoals(
    goals: { name: string; category?: string; targetDescription?: string; priority: GoalPriority }[]
  ): Promise<ApiResult<StudentProfileDto>> {
    return apiRequest<StudentProfileDto>('/profile/learning-goals', {
      method: 'PUT',
      body: JSON.stringify({ goals }),
    });
  },
};

export const availabilityApi = {
  async getMe(): Promise<ApiResult<UserAvailabilityDto>> {
    return apiRequest<UserAvailabilityDto>('/availability/me');
  },

  async updateMe(input: UserAvailabilityDto): Promise<ApiResult<UserAvailabilityDto>> {
    return apiRequest<UserAvailabilityDto>('/availability/me', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  async getOverlap(
    targetUserId: string,
    horizonDays = 7
  ): Promise<ApiResult<AvailabilityOverlapResult>> {
    return apiRequest<AvailabilityOverlapResult>(
      `/availability/overlap/${targetUserId}?horizonDays=${horizonDays}`
    );
  },
};

export const progressApi = {
  async getSummary(): Promise<ApiResult<LearningProgressSummaryDto>> {
    return apiRequest<LearningProgressSummaryDto>('/progress/summary');
  },

  async createMilestone(input: CreateMilestoneInput): Promise<ApiResult<LearningMilestoneDto>> {
    return apiRequest<LearningMilestoneDto>('/progress/milestones', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async updateMilestone(
    milestoneId: string,
    input: UpdateMilestoneInput
  ): Promise<ApiResult<LearningMilestoneDto>> {
    return apiRequest<LearningMilestoneDto>(`/progress/milestones/${milestoneId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async deleteMilestone(milestoneId: string): Promise<ApiResult<{ deleted: boolean }>> {
    return apiRequest<{ deleted: boolean }>(`/progress/milestones/${milestoneId}`, {
      method: 'DELETE',
    });
  },

  async getSessionOutcome(sessionId: string): Promise<ApiResult<SessionOutcomeDto | null>> {
    return apiRequest<SessionOutcomeDto | null>(`/progress/sessions/${sessionId}/outcomes`);
  },

  async upsertSessionOutcome(
    sessionId: string,
    input: UpsertSessionOutcomeInput
  ): Promise<ApiResult<SessionOutcomeDto>> {
    return apiRequest<SessionOutcomeDto>(`/progress/sessions/${sessionId}/outcomes`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  async getSessionFeedback(sessionId: string): Promise<ApiResult<SessionFeedbackDto[]>> {
    return apiRequest<SessionFeedbackDto[]>(`/progress/sessions/${sessionId}/feedback`);
  },

  async submitSessionFeedback(
    sessionId: string,
    input: SubmitSessionFeedbackInput
  ): Promise<ApiResult<SessionFeedbackDto>> {
    return apiRequest<SessionFeedbackDto>(`/progress/sessions/${sessionId}/feedback`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
};
