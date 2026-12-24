import type {
  ConversationDto,
  MessageDto,
  SendMessageInput,
  CallSessionDto,
  CallType,
  CallStatus,
  IceServerConfig,
  NotificationDto,
} from '@skillswap/shared';
import { apiRequest, type ApiResult } from './client.js';

export const conversationsApi = {
  async list(): Promise<ApiResult<ConversationDto[]>> {
    return apiRequest<ConversationDto[]>('/conversations');
  },

  async getOrCreateDirect(targetUserId: string): Promise<ApiResult<ConversationDto>> {
    return apiRequest<ConversationDto>('/conversations/direct', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
  },

  async getMessages(conversationId: string, limit = 40, before?: string): Promise<ApiResult<MessageDto[]>> {
    const params = new URLSearchParams();
    if (limit) params.set('limit', limit.toString());
    if (before) params.set('before', before);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiRequest<MessageDto[]>(`/conversations/${conversationId}/messages${qs}`);
  },

  async sendMessage(
    conversationId: string,
    input: SendMessageInput
  ): Promise<ApiResult<MessageDto>> {
    return apiRequest<MessageDto>(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async markAsRead(conversationId: string): Promise<ApiResult<{ markedCount: number; readAt: string }>> {
    return apiRequest<{ markedCount: number; readAt: string }>(`/conversations/${conversationId}/read`, {
      method: 'POST',
    });
  },
};

export const callsApi = {
  async initiate(receiverId: string, type: CallType = 'VIDEO'): Promise<ApiResult<CallSessionDto>> {
    return apiRequest<CallSessionDto>('/calls', {
      method: 'POST',
      body: JSON.stringify({ receiverId, type }),
    });
  },

  async get(callId: string): Promise<ApiResult<CallSessionDto>> {
    return apiRequest<CallSessionDto>(`/calls/${callId}`);
  },

  async end(callId: string): Promise<ApiResult<CallSessionDto>> {
    return apiRequest<CallSessionDto>(`/calls/${callId}/end`, { method: 'POST' });
  },

  async updateStatus(callId: string, status: CallStatus): Promise<ApiResult<CallSessionDto>> {
    return apiRequest<CallSessionDto>(`/calls/${callId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async getIceConfig(): Promise<ApiResult<{ iceServers: IceServerConfig[] }>> {
    return fetchIceConfigSingleFlight();
  },
};

const ICE_CONFIG_CACHE_TTL_MS = 60_000;
const ICE_CONFIG_MAX_429_RETRIES = 2;
const ICE_CONFIG_MAX_RETRY_DELAY_MS = 10_000;

let cachedIceConfig: {
  data: { iceServers: IceServerConfig[] };
  expiresAt: number;
} | null = null;
let inFlightIceConfigPromise: Promise<ApiResult<{ iceServers: IceServerConfig[] }>> | null = null;

export function clearIceConfigCache(): void {
  cachedIceConfig = null;
  inFlightIceConfigPromise = null;
}

if (typeof window !== 'undefined') {
  window.addEventListener('peerlume:session-expired', clearIceConfigCache);
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchIceConfigWithBoundedRetry(): Promise<ApiResult<{ iceServers: IceServerConfig[] }>> {
  let lastResult: ApiResult<{ iceServers: IceServerConfig[] }> = {
    data: null,
    error: 'Unable to fetch ICE configuration.',
    status: 0,
  };

  for (let attempt = 0; attempt <= ICE_CONFIG_MAX_429_RETRIES; attempt++) {
    const res = await apiRequest<{ iceServers: IceServerConfig[] }>('/calls/config');
    if (res.data?.iceServers) {
      cachedIceConfig = {
        data: res.data,
        expiresAt: Date.now() + ICE_CONFIG_CACHE_TTL_MS,
      };
      return res;
    }

    lastResult = res;
    if (res.status !== 429 || attempt === ICE_CONFIG_MAX_429_RETRIES) {
      break;
    }

    const baseDelay =
      res.retryAfterMs !== undefined
        ? Math.max(250, res.retryAfterMs)
        : 1000 * Math.pow(2, attempt);
    const boundedDelay = Math.min(baseDelay, ICE_CONFIG_MAX_RETRY_DELAY_MS);
    await sleepMs(boundedDelay);
  }

  return lastResult;
}

async function fetchIceConfigSingleFlight(): Promise<ApiResult<{ iceServers: IceServerConfig[] }>> {
  if (cachedIceConfig && cachedIceConfig.expiresAt > Date.now()) {
    return {
      data: cachedIceConfig.data,
      error: null,
      status: 200,
    };
  }

  if (!inFlightIceConfigPromise) {
    inFlightIceConfigPromise = fetchIceConfigWithBoundedRetry().finally(() => {
      inFlightIceConfigPromise = null;
    });
  }

  return inFlightIceConfigPromise;
}

export const notificationsApi = {
  async list(
    page = 1,
    pageSize = 20,
    unreadOnly = false
  ): Promise<ApiResult<{ items: NotificationDto[]; total: number; unreadCount: number }>> {
    const params = new URLSearchParams({
      page: page.toString(),
      pageSize: pageSize.toString(),
      unreadOnly: unreadOnly.toString(),
    });
    return apiRequest<{ items: NotificationDto[]; total: number; unreadCount: number }>(
      `/notifications?${params.toString()}`
    );
  },

  async getUnreadCount(): Promise<ApiResult<{ unreadCount: number }>> {
    return apiRequest<{ unreadCount: number }>('/notifications/unread-count');
  },

  async markAsRead(notificationId: string): Promise<ApiResult<NotificationDto>> {
    return apiRequest<NotificationDto>(`/notifications/${notificationId}/read`, {
      method: 'PATCH',
    });
  },

  async markAllAsRead(): Promise<ApiResult<{ markedCount: number }>> {
    return apiRequest<{ markedCount: number }>('/notifications/read-all', { method: 'POST' });
  },
};
