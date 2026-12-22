import type {
  FriendRequestDto,
  FriendConnectionDto,
  PartnerRecommendation,
  StudentSearchItem,
  UserBlockDto,
  SavedPartnerDto,
  PaginatedResult,
  SkillExchangeDto,
  CreateSkillExchangeInput,
  CounterProposeSkillExchangeInput,
  ReportDto,
  CreateReportInput,
  UpdateReportStatusInput,
  PrivacySettingsDto,
} from '@skillswap/shared';
import { apiRequest, type ApiResult } from './client.js';

export const connectionsApi = {
  async sendRequest(
    receiverId: string,
    message?: string
  ): Promise<ApiResult<{ status: string; message: string }>> {
    return apiRequest<{ status: string; message: string }>('/connections/requests', {
      method: 'POST',
      body: JSON.stringify({ receiverId, message }),
    });
  },

  async getIncomingRequests(): Promise<ApiResult<FriendRequestDto[]>> {
    return apiRequest<FriendRequestDto[]>('/connections/requests/incoming');
  },

  async getOutgoingRequests(): Promise<ApiResult<FriendRequestDto[]>> {
    return apiRequest<FriendRequestDto[]>('/connections/requests/outgoing');
  },

  async acceptRequest(requestId: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/connections/requests/${requestId}/accept`, { method: 'POST' });
  },

  async declineRequest(requestId: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/connections/requests/${requestId}/decline`, { method: 'POST' });
  },

  async cancelRequest(requestId: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/connections/requests/${requestId}`, { method: 'DELETE' });
  },

  async getFriends(search?: string): Promise<ApiResult<FriendConnectionDto[]>> {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return apiRequest<FriendConnectionDto[]>(`/connections${query}`);
  },

  async removeFriend(connectionId: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/connections/${connectionId}`, { method: 'DELETE' });
  },
};

export const discoveryApi = {
  async getRecommendedPartners(filters?: {
    q?: string;
    skill?: string;
    college?: string;
    branch?: string;
    semester?: string;
    language?: string;
    preferredMode?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiResult<PaginatedResult<PartnerRecommendation>>> {
    const params = new URLSearchParams();
    if (filters?.q) params.set('q', filters.q);
    if (filters?.skill) params.set('skill', filters.skill);
    if (filters?.college) params.set('college', filters.college);
    if (filters?.branch) params.set('branch', filters.branch);
    if (filters?.semester) params.set('semester', filters.semester);
    if (filters?.language) params.set('language', filters.language);
    if (filters?.preferredMode) params.set('preferredMode', filters.preferredMode);
    if (filters?.page) params.set('page', filters.page.toString());
    if (filters?.limit) params.set('limit', filters.limit.toString());

    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiRequest<PaginatedResult<PartnerRecommendation>>(`/discovery/partners${qs}`);
  },
};

export const studentsApi = {
  async search(filters?: {
    q?: string;
    college?: string;
    branch?: string;
    semester?: string;
    teachingSkill?: string;
    learningGoal?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiResult<PaginatedResult<StudentSearchItem>>> {
    const params = new URLSearchParams();
    if (filters?.q) params.set('q', filters.q);
    if (filters?.college) params.set('college', filters.college);
    if (filters?.branch) params.set('branch', filters.branch);
    if (filters?.semester) params.set('semester', filters.semester);
    if (filters?.teachingSkill) params.set('teachingSkill', filters.teachingSkill);
    if (filters?.learningGoal) params.set('learningGoal', filters.learningGoal);
    if (filters?.page) params.set('page', filters.page.toString());
    if (filters?.limit) params.set('limit', filters.limit.toString());

    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiRequest<PaginatedResult<StudentSearchItem>>(`/students${qs}`);
  },

  async getPublicDetails(studentId: string): Promise<ApiResult<StudentSearchItem>> {
    return apiRequest<StudentSearchItem>(`/students/${studentId}`);
  },
};

export const blocksApi = {
  async blockStudent(studentId: string, reason?: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/blocks/${studentId}`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async unblockStudent(studentId: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/blocks/${studentId}`, { method: 'DELETE' });
  },

  async getBlockedStudents(): Promise<ApiResult<UserBlockDto[]>> {
    return apiRequest<UserBlockDto[]>('/blocks');
  },
};

export const savedPartnersApi = {
  async savePartner(studentId: string, notes?: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/saved-partners/${studentId}`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  },

  async removeSavedPartner(studentId: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/saved-partners/${studentId}`, { method: 'DELETE' });
  },

  async getSavedPartners(): Promise<ApiResult<SavedPartnerDto[]>> {
    return apiRequest<SavedPartnerDto[]>('/saved-partners');
  },
};

export const skillExchangesApi = {
  async list(): Promise<ApiResult<SkillExchangeDto[]>> {
    return apiRequest<SkillExchangeDto[]>('/skill-exchanges');
  },

  async create(input: CreateSkillExchangeInput): Promise<ApiResult<SkillExchangeDto>> {
    return apiRequest<SkillExchangeDto>('/skill-exchanges', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async get(exchangeId: string): Promise<ApiResult<SkillExchangeDto>> {
    return apiRequest<SkillExchangeDto>(`/skill-exchanges/${exchangeId}`);
  },

  async accept(exchangeId: string): Promise<ApiResult<SkillExchangeDto>> {
    return apiRequest<SkillExchangeDto>(`/skill-exchanges/${exchangeId}/accept`, { method: 'POST' });
  },

  async decline(exchangeId: string): Promise<ApiResult<SkillExchangeDto>> {
    return apiRequest<SkillExchangeDto>(`/skill-exchanges/${exchangeId}/decline`, { method: 'POST' });
  },

  async counterPropose(
    exchangeId: string,
    input: CounterProposeSkillExchangeInput
  ): Promise<ApiResult<SkillExchangeDto>> {
    return apiRequest<SkillExchangeDto>(`/skill-exchanges/${exchangeId}/counter-propose`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async cancel(exchangeId: string): Promise<ApiResult<SkillExchangeDto>> {
    return apiRequest<SkillExchangeDto>(`/skill-exchanges/${exchangeId}/cancel`, { method: 'POST' });
  },
};

export const trustApi = {
  async submitReport(input: CreateReportInput): Promise<ApiResult<ReportDto>> {
    return apiRequest<ReportDto>('/trust/reports', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async listMyReports(): Promise<ApiResult<ReportDto[]>> {
    return apiRequest<ReportDto[]>('/trust/reports/me');
  },

  async listModerationReports(status?: string): Promise<ApiResult<ReportDto[]>> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<ReportDto[]>(`/trust/moderation/reports${qs}`);
  },

  async updateModerationReport(
    reportId: string,
    input: UpdateReportStatusInput
  ): Promise<ApiResult<ReportDto>> {
    return apiRequest<ReportDto>(`/trust/moderation/reports/${reportId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async getPrivacySettings(): Promise<ApiResult<PrivacySettingsDto>> {
    return apiRequest<PrivacySettingsDto>('/trust/privacy');
  },

  async updatePrivacySettings(input: PrivacySettingsDto): Promise<ApiResult<PrivacySettingsDto>> {
    return apiRequest<PrivacySettingsDto>('/trust/privacy', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  async deleteAccount(password: string): Promise<ApiResult<{ deleted: boolean }>> {
    return apiRequest<{ deleted: boolean }>('/trust/account/delete', {
      method: 'POST',
      body: JSON.stringify({ password, confirmation: 'DELETE' }),
    });
  },
};
