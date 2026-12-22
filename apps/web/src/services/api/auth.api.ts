import type {
  AuthUser,
  RegisterInput,
  LoginInput,
  ResetPasswordInput,
  UserPreferencesDto,
  UpdateUserPreferencesInput,
} from '@skillswap/shared';
import { apiRequest, type ApiResult } from './client.js';

export const authApi = {
  async register(input: RegisterInput): Promise<ApiResult<{ user: AuthUser }>> {
    return apiRequest<{ user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async login(input: LoginInput): Promise<ApiResult<{ user: AuthUser }>> {
    return apiRequest<{ user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async logout(): Promise<ApiResult<null>> {
    return apiRequest<null>('/auth/logout', { method: 'POST' });
  },

  async getMe(): Promise<ApiResult<{ user: AuthUser }>> {
    return apiRequest<{ user: AuthUser }>('/auth/me');
  },

  async forgotPassword(email: string): Promise<ApiResult<null>> {
    return apiRequest<null>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async resetPassword(input: ResetPasswordInput): Promise<ApiResult<null>> {
    return apiRequest<null>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async verifyEmail(token: string): Promise<ApiResult<null>> {
    return apiRequest<null>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  async resendVerification(email: string): Promise<ApiResult<null>> {
    return apiRequest<null>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },
};

export const preferencesApi = {
  async get(): Promise<ApiResult<UserPreferencesDto>> {
    return apiRequest<UserPreferencesDto>('/preferences');
  },

  async update(input: UpdateUserPreferencesInput): Promise<ApiResult<UserPreferencesDto>> {
    return apiRequest<UserPreferencesDto>('/preferences', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
};
