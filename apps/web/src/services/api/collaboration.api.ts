import type {
  CodeWorkspaceDto,
  CodeWorkspaceParticipantDto,
  CodeDocumentDto,
  DocumentRevisionDto,
  CreateCodeWorkspaceInput,
  UpdateCodeWorkspaceInput,
  AddWorkspaceParticipantInput,
  CreateCodeDocumentInput,
  UpdateCodeDocumentInput,
  WorkspaceRole,
  StudyRoomDto,
  StudyRoomParticipantDto,
  WhiteboardDocumentDto,
  WhiteboardRevisionDto,
  WhiteboardElement,
  CreateStudyRoomInput,
  UpdateStudyRoomInput,
  AddStudyRoomParticipantInput,
  StudyRoomRole,
} from '@skillswap/shared';
import { apiRequest, type ApiResult } from './client.js';

export const codeWorkspacesApi = {
  async list(): Promise<ApiResult<CodeWorkspaceDto[]>> {
    return apiRequest<CodeWorkspaceDto[]>('/code-workspaces');
  },

  async get(workspaceId: string): Promise<ApiResult<CodeWorkspaceDto>> {
    return apiRequest<CodeWorkspaceDto>(`/code-workspaces/${workspaceId}`);
  },

  async create(input: CreateCodeWorkspaceInput): Promise<ApiResult<CodeWorkspaceDto>> {
    return apiRequest<CodeWorkspaceDto>('/code-workspaces', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async update(
    workspaceId: string,
    input: UpdateCodeWorkspaceInput
  ): Promise<ApiResult<CodeWorkspaceDto>> {
    return apiRequest<CodeWorkspaceDto>(`/code-workspaces/${workspaceId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async delete(workspaceId: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/code-workspaces/${workspaceId}`, { method: 'DELETE' });
  },

  async addParticipant(
    workspaceId: string,
    input: AddWorkspaceParticipantInput
  ): Promise<ApiResult<CodeWorkspaceParticipantDto>> {
    return apiRequest<CodeWorkspaceParticipantDto>(
      `/code-workspaces/${workspaceId}/participants`,
      { method: 'POST', body: JSON.stringify(input) }
    );
  },

  async updateParticipantRole(
    workspaceId: string,
    participantId: string,
    role: WorkspaceRole
  ): Promise<ApiResult<CodeWorkspaceParticipantDto>> {
    return apiRequest<CodeWorkspaceParticipantDto>(
      `/code-workspaces/${workspaceId}/participants/${participantId}`,
      { method: 'PATCH', body: JSON.stringify({ role }) }
    );
  },

  async removeParticipant(workspaceId: string, participantId: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/code-workspaces/${workspaceId}/participants/${participantId}`, {
      method: 'DELETE',
    });
  },

  async createDocument(
    workspaceId: string,
    input: CreateCodeDocumentInput
  ): Promise<ApiResult<CodeDocumentDto>> {
    return apiRequest<CodeDocumentDto>(`/code-workspaces/${workspaceId}/documents`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async updateDocument(
    workspaceId: string,
    documentId: string,
    input: UpdateCodeDocumentInput
  ): Promise<ApiResult<CodeDocumentDto>> {
    return apiRequest<CodeDocumentDto>(`/code-workspaces/${workspaceId}/documents/${documentId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async deleteDocument(workspaceId: string, documentId: string): Promise<ApiResult<null>> {
    return apiRequest<null>(`/code-workspaces/${workspaceId}/documents/${documentId}`, {
      method: 'DELETE',
    });
  },

  async saveDocument(
    workspaceId: string,
    documentId: string,
    description?: string
  ): Promise<ApiResult<{ version: number; savedAt: string }>> {
    return apiRequest<{ version: number; savedAt: string }>(
      `/code-workspaces/${workspaceId}/documents/${documentId}/save`,
      { method: 'POST', body: JSON.stringify({ description }) }
    );
  },

  async listRevisions(
    workspaceId: string,
    documentId: string
  ): Promise<ApiResult<DocumentRevisionDto[]>> {
    return apiRequest<DocumentRevisionDto[]>(
      `/code-workspaces/${workspaceId}/documents/${documentId}/revisions`
    );
  },

  async restoreRevision(
    workspaceId: string,
    documentId: string,
    revisionId: string
  ): Promise<ApiResult<CodeDocumentDto>> {
    return apiRequest<CodeDocumentDto>(
      `/code-workspaces/${workspaceId}/documents/${documentId}/revisions/${revisionId}/restore`,
      { method: 'POST' }
    );
  },
};

export const studyRoomsApi = {
  async list(params?: {
    sessionId?: string;
    activeOnly?: boolean;
    page?: number;
    limit?: number;
  }): Promise<ApiResult<{ rooms: StudyRoomDto[]; total: number; page: number; limit: number }>> {
    const q = new URLSearchParams();
    if (params?.sessionId) q.set('sessionId', params.sessionId);
    if (params?.activeOnly !== undefined) q.set('activeOnly', String(params.activeOnly));
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const queryStr = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<{ rooms: StudyRoomDto[]; total: number; page: number; limit: number }>(
      `/study-rooms${queryStr}`
    );
  },

  async get(roomId: string): Promise<ApiResult<StudyRoomDto>> {
    return apiRequest<StudyRoomDto>(`/study-rooms/${roomId}`);
  },

  async create(input: CreateStudyRoomInput): Promise<ApiResult<StudyRoomDto>> {
    return apiRequest<StudyRoomDto>('/study-rooms', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async update(roomId: string, input: UpdateStudyRoomInput): Promise<ApiResult<StudyRoomDto>> {
    return apiRequest<StudyRoomDto>(`/study-rooms/${roomId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async join(roomId: string): Promise<ApiResult<StudyRoomDto>> {
    return apiRequest<StudyRoomDto>(`/study-rooms/${roomId}/join`, { method: 'POST' });
  },

  async leave(roomId: string): Promise<ApiResult<{ message: string }>> {
    return apiRequest<{ message: string }>(`/study-rooms/${roomId}/leave`, { method: 'POST' });
  },

  async end(roomId: string): Promise<ApiResult<{ message: string }>> {
    return apiRequest<{ message: string }>(`/study-rooms/${roomId}/end`, { method: 'POST' });
  },

  async addParticipant(
    roomId: string,
    input: AddStudyRoomParticipantInput
  ): Promise<ApiResult<StudyRoomParticipantDto>> {
    return apiRequest<StudyRoomParticipantDto>(`/study-rooms/${roomId}/participants`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async updateParticipantRole(
    roomId: string,
    participantId: string,
    role: StudyRoomRole
  ): Promise<ApiResult<StudyRoomParticipantDto>> {
    return apiRequest<StudyRoomParticipantDto>(
      `/study-rooms/${roomId}/participants/${participantId}`,
      { method: 'PATCH', body: JSON.stringify({ role }) }
    );
  },

  async removeParticipant(
    roomId: string,
    participantId: string
  ): Promise<ApiResult<{ message: string }>> {
    return apiRequest<{ message: string }>(`/study-rooms/${roomId}/participants/${participantId}`, {
      method: 'DELETE',
    });
  },

  async getWhiteboard(roomId: string): Promise<ApiResult<WhiteboardDocumentDto>> {
    return apiRequest<WhiteboardDocumentDto>(`/study-rooms/${roomId}/board`);
  },

  async saveWhiteboard(
    roomId: string,
    description?: string
  ): Promise<ApiResult<{ version: number; savedAt: string }>> {
    return apiRequest<{ version: number; savedAt: string }>(`/study-rooms/${roomId}/board/save`, {
      method: 'POST',
      body: JSON.stringify({ description }),
    });
  },

  async listRevisions(roomId: string): Promise<ApiResult<WhiteboardRevisionDto[]>> {
    return apiRequest<WhiteboardRevisionDto[]>(`/study-rooms/${roomId}/board/revisions`);
  },

  async restoreRevision(
    roomId: string,
    revisionId: string
  ): Promise<ApiResult<{ elements: WhiteboardElement[]; version: number }>> {
    return apiRequest<{ elements: WhiteboardElement[]; version: number }>(
      `/study-rooms/${roomId}/board/revisions/${revisionId}/restore`,
      { method: 'POST' }
    );
  },
};
