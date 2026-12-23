import type {
  LearningSessionDto,
  CreateSessionInput,
  ProposeRescheduleInput,
  RescheduleProposalDto,
  AvailabilityConflict,
  LearningResourceDto,
  CreateResourceInput,
  UpdateResourceInput,
  DashboardSummaryDto,
  GlobalSearchResponse,
  SearchEntityType,
} from '@skillswap/shared';
import { API_BASE_URL, apiDownloadBlob, apiRequest, type ApiResult } from './client.js';

export const sessionsApi = {
  async create(input: CreateSessionInput): Promise<ApiResult<LearningSessionDto>> {
    return apiRequest<LearningSessionDto>('/sessions', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async list(params?: {
    status?: string;
    period?: 'upcoming' | 'past';
  }): Promise<ApiResult<LearningSessionDto[]>> {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.period) q.set('period', params.period);
    const queryStr = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<LearningSessionDto[]>(`/sessions${queryStr}`);
  },

  async get(sessionId: string): Promise<ApiResult<LearningSessionDto>> {
    return apiRequest<LearningSessionDto>(`/sessions/${sessionId}`);
  },

  async accept(sessionId: string): Promise<ApiResult<LearningSessionDto>> {
    return apiRequest<LearningSessionDto>(`/sessions/${sessionId}/accept`, { method: 'POST' });
  },

  async decline(sessionId: string, reason?: string): Promise<ApiResult<LearningSessionDto>> {
    return apiRequest<LearningSessionDto>(`/sessions/${sessionId}/decline`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async proposeReschedule(
    sessionId: string,
    input: ProposeRescheduleInput
  ): Promise<ApiResult<RescheduleProposalDto>> {
    return apiRequest<RescheduleProposalDto>(`/sessions/${sessionId}/reschedule`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async respondReschedule(
    sessionId: string,
    proposalId: string,
    action: 'ACCEPT' | 'REJECT'
  ): Promise<ApiResult<LearningSessionDto>> {
    return apiRequest<LearningSessionDto>(`/sessions/${sessionId}/reschedule/${proposalId}`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  async cancel(sessionId: string, reason?: string): Promise<ApiResult<LearningSessionDto>> {
    return apiRequest<LearningSessionDto>(`/sessions/${sessionId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async complete(sessionId: string): Promise<ApiResult<LearningSessionDto>> {
    return apiRequest<LearningSessionDto>(`/sessions/${sessionId}/complete`, { method: 'POST' });
  },

  async checkAvailability(
    startTime: string,
    endTime: string,
    excludeSessionId?: string
  ): Promise<ApiResult<AvailabilityConflict>> {
    const q = new URLSearchParams({ startTime, endTime });
    if (excludeSessionId) q.set('excludeSessionId', excludeSessionId);
    return apiRequest<AvailabilityConflict>(`/sessions/availability?${q.toString()}`);
  },

  async getCalendar(month?: number, year?: number): Promise<ApiResult<LearningSessionDto[]>> {
    const q = new URLSearchParams();
    if (month !== undefined) q.set('month', month.toString());
    if (year !== undefined) q.set('year', year.toString());
    const queryStr = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<LearningSessionDto[]>(`/sessions/calendar${queryStr}`);
  },
};

export const resourcesApi = {
  async create(
    input: CreateResourceInput,
    file?: File,
    onProgress?: (percent: number) => void
  ): Promise<ApiResult<LearningResourceDto>> {
    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', input.type);
      formData.append('title', input.title);
      if (input.description) formData.append('description', input.description);
      if (input.content) formData.append('content', input.content);
      if (input.url) formData.append('url', input.url);
      if (input.language) formData.append('language', input.language);
      if (input.sessionId) formData.append('sessionId', input.sessionId);
      if (input.targetUserId) formData.append('targetUserId', input.targetUserId);
      if (input.isPrivate !== undefined) formData.append('isPrivate', String(input.isPrivate));

      if (onProgress && typeof XMLHttpRequest !== 'undefined') {
        return new Promise<ApiResult<LearningResourceDto>>((resolve) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', `${API_BASE_URL}/resources`);
          xhr.withCredentials = true;

          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
              onProgress(Math.round((event.loaded / event.total) * 100));
            }
          };

          xhr.onload = () => {
            try {
              const json = JSON.parse(xhr.responseText) as {
                data?: LearningResourceDto;
                error?: { message?: string };
              };
              if (xhr.status >= 200 && xhr.status < 300) {
                resolve({ data: json.data ?? null, error: null, status: xhr.status });
              } else {
                resolve({
                  data: null,
                  error: json.error?.message || 'Upload failed',
                  status: xhr.status,
                });
              }
            } catch {
              resolve({ data: null, error: 'Upload failed', status: xhr.status });
            }
          };

          xhr.onerror = () => {
            resolve({ data: null, error: 'Network error during upload', status: 0 });
          };

          xhr.send(formData);
        });
      }

      return apiRequest<LearningResourceDto>('/resources', { method: 'POST', body: formData });
    }

    return apiRequest<LearningResourceDto>('/resources', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async list(filters?: {
    type?: string;
    notesOnly?: boolean;
    sessionId?: string;
  }): Promise<ApiResult<LearningResourceDto[]>> {
    const q = new URLSearchParams();
    if (filters?.type) q.set('type', filters.type);
    if (filters?.notesOnly) q.set('notesOnly', 'true');
    if (filters?.sessionId) q.set('sessionId', filters.sessionId);
    const queryStr = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<LearningResourceDto[]>(`/resources${queryStr}`);
  },

  async get(resourceId: string): Promise<ApiResult<LearningResourceDto>> {
    return apiRequest<LearningResourceDto>(`/resources/${resourceId}`);
  },

  async getSessionResources(sessionId: string): Promise<ApiResult<LearningResourceDto[]>> {
    return apiRequest<LearningResourceDto[]>(`/resources/session/${sessionId}`);
  },

  async update(
    resourceId: string,
    input: UpdateResourceInput
  ): Promise<ApiResult<LearningResourceDto>> {
    return apiRequest<LearningResourceDto>(`/resources/${resourceId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async delete(resourceId: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/resources/${resourceId}`, { method: 'DELETE' });
  },

  getDownloadUrl(resourceId: string): string {
    return `${API_BASE_URL}/resources/${resourceId}/download`;
  },

  async downloadResource(
    resourceId: string,
    fileName?: string
  ): Promise<{ success: boolean; error?: string }> {
    const triggerDownload = (blob: Blob, name: string) => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    };

    try {
      const presignedResult = await apiRequest<{ downloadUrl: string; expiresInSeconds: number }>(
        `/resources/${resourceId}/download?format=json`
      );

      if (presignedResult.data?.downloadUrl) {
        const downloadRes = await fetch(presignedResult.data.downloadUrl);
        if (!downloadRes.ok) {
          const freshResult = await apiRequest<{ downloadUrl: string; expiresInSeconds: number }>(
            `/resources/${resourceId}/download?format=json`
          );
          if (freshResult.data?.downloadUrl) {
            const retryRes = await fetch(freshResult.data.downloadUrl);
            if (retryRes.ok) {
              triggerDownload(await retryRes.blob(), fileName || 'download');
              return { success: true };
            }
          }
          return { success: false, error: 'Download link expired. Please retry.' };
        }
        triggerDownload(await downloadRes.blob(), fileName || 'download');
        return { success: true };
      }

      window.open(`${API_BASE_URL}/resources/${resourceId}/download`, '_blank');
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Download failed' };
    }
  },
};

export const dashboardApi = {
  async getSummary(): Promise<ApiResult<DashboardSummaryDto>> {
    return apiRequest<DashboardSummaryDto>('/dashboard/summary');
  },
};

export const searchApi = {
  async query(
    q: string,
    type: SearchEntityType = 'all',
    limit = 20
  ): Promise<ApiResult<GlobalSearchResponse>> {
    const params = new URLSearchParams({ q, type, limit: String(limit) });
    return apiRequest<GlobalSearchResponse>(`/search?${params.toString()}`);
  },
};

function triggerBlobDownload(blob: Blob, filename: string): void {
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(downloadUrl);
}

export const calendarExportApi = {
  async downloadSessionIcs(sessionId: string, title?: string): Promise<void> {
    const blob = await apiDownloadBlob(
      `/sessions/${sessionId}/export.ics`,
      'Failed to export session calendar (.ics)'
    );
    const safeName = title
      ? `${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}.ics`
      : `skillswap_session_${sessionId}.ics`;
    triggerBlobDownload(blob, safeName);
  },

  async downloadCalendarIcs(): Promise<void> {
    const blob = await apiDownloadBlob(
      '/sessions/calendar/export.ics',
      'Failed to export calendar (.ics)'
    );
    triggerBlobDownload(blob, 'skillswap_schedule.ics');
  },
};
