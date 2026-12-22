import { authApi, preferencesApi } from './auth.api.js';
import { profileApi, availabilityApi, progressApi } from './profile.api.js';
import {
  connectionsApi,
  discoveryApi,
  studentsApi,
  blocksApi,
  savedPartnersApi,
  skillExchangesApi,
  trustApi,
} from './social.api.js';
import { conversationsApi, callsApi, notificationsApi } from './realtime.api.js';
import {
  sessionsApi,
  resourcesApi,
  dashboardApi,
  searchApi,
  calendarExportApi,
} from './learning.api.js';
import type { HealthCheckData } from '@skillswap/shared';
import { apiRequest, type ApiResult } from './client.js';
import { codeWorkspacesApi, studyRoomsApi } from './collaboration.api.js';

export { API_BASE_URL, apiRequest, apiDownloadBlob, type ApiResult } from './client.js';
export {
  authApi,
  preferencesApi,
  profileApi,
  availabilityApi,
  progressApi,
  connectionsApi,
  discoveryApi,
  studentsApi,
  blocksApi,
  savedPartnersApi,
  skillExchangesApi,
  trustApi,
  conversationsApi,
  callsApi,
  notificationsApi,
  sessionsApi,
  resourcesApi,
  dashboardApi,
  searchApi,
  calendarExportApi,
  codeWorkspacesApi,
  studyRoomsApi,
};

export const apiService = {
  async getHealth(): Promise<ApiResult<HealthCheckData>> {
    return apiRequest<HealthCheckData>('/health');
  },
  auth: authApi,
  profile: profileApi,
  connections: connectionsApi,
  discovery: discoveryApi,
  students: studentsApi,
  blocks: blocksApi,
  savedPartners: savedPartnersApi,
  conversations: conversationsApi,
  calls: callsApi,
  notifications: notificationsApi,
  sessions: sessionsApi,
  resources: resourcesApi,
  dashboard: dashboardApi,
  codeWorkspaces: codeWorkspacesApi,
  studyRooms: studyRoomsApi,
  search: searchApi,
  preferences: preferencesApi,
  calendarExport: calendarExportApi,
  skillExchanges: skillExchangesApi,
  availability: availabilityApi,
  progress: progressApi,
  trust: trustApi,
};

export const api = apiService;
