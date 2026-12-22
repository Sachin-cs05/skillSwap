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
    return apiRequest<{ iceServers: IceServerConfig[] }>('/calls/config');
  },
};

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
