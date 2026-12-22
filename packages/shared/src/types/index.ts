export interface ApiResponse<T> {
  success: true;
  data: T;
  message?: string;
  timestamp: string;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
  code?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[] | unknown;
  };
  timestamp: string;
}

export type StandardResponse<T> = ApiResponse<T> | ApiErrorResponse;

export interface HealthDatabaseStatus {
  status: 'connected' | 'disconnected' | 'unconfigured';
  latencyMs?: number;
  message?: string;
}

export interface HealthCheckData {
  status: 'ok' | 'degraded';
  name: string;
  tagline: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: HealthDatabaseStatus;
}

// -----------------------------------------------------------------------------
// Authentication Types & DTOs
// -----------------------------------------------------------------------------

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  isEmailVerified: boolean;
  avatarUrl?: string | null;
  createdAt: string;
  hasProfile: boolean;
}

export interface AuthResponse {
  user: AuthUser;
}

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  confirmPassword?: string;
  college: string;
  degree: string;
  branch: string;
  semester: string;
  acceptedTerms: boolean;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  password: string;
  confirmPassword?: string;
}

export interface VerifyEmailInput {
  token: string;
}

export interface ResendVerificationInput {
  email: string;
}

// -----------------------------------------------------------------------------
// Student Profile Types & DTOs
// -----------------------------------------------------------------------------

export type PreferredLearningMode = 'ONLINE' | 'IN_PERSON' | 'HYBRID';
export type ProfileVisibility = 'PUBLIC' | 'CAMPUS_ONLY' | 'CONNECTIONS_ONLY';
export type SkillProficiency = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
export type GoalPriority = 'LOW' | 'MEDIUM' | 'HIGH';

export interface SkillDto {
  id: string;
  name: string;
  category?: string | null;
}

export interface TeachingSkillDto {
  id: string;
  skillId: string;
  name: string;
  category?: string | null;
  proficiency: SkillProficiency;
}

export interface LearningGoalDto {
  id: string;
  skillId: string;
  name: string;
  category?: string | null;
  targetDescription?: string | null;
  priority: GoalPriority;
}

export interface StudentProfileDto {
  id: string;
  userId: string;
  fullName: string;
  email?: string;
  avatarUrl?: string | null;
  college: string;
  degree: string;
  branch: string;
  semester: string;
  bio?: string | null;
  languages: string[];
  preferredLearningMode: PreferredLearningMode;
  visibility: ProfileVisibility;
  teachingSkills: TeachingSkillDto[];
  learningGoals: LearningGoalDto[];
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfileInput {
  fullName?: string;
  avatarUrl?: string | null;
  college?: string;
  degree?: string;
  branch?: string;
  semester?: string;
  bio?: string | null;
  languages?: string[];
  preferredLearningMode?: PreferredLearningMode;
  visibility?: ProfileVisibility;
}

export interface UpdateTeachingSkillsInput {
  skills: {
    name: string;
    category?: string;
    proficiency: SkillProficiency;
  }[];
}

export interface UpdateLearningGoalsInput {
  goals: {
    name: string;
    category?: string;
    targetDescription?: string;
    priority: GoalPriority;
  }[];
}

// -----------------------------------------------------------------------------
// Phase 3: Connections, Matching & Discovery Types
// -----------------------------------------------------------------------------

export type ConnectionStatus =
  | 'NONE'
  | 'FRIENDS'
  | 'REQUEST_SENT'
  | 'REQUEST_RECEIVED'
  | 'BLOCKED';

export interface StudentSearchItem {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
  college: string;
  degree: string;
  branch: string;
  semester: string;
  bio?: string | null;
  languages: string[];
  preferredLearningMode: PreferredLearningMode;
  visibility: ProfileVisibility;
  teachingSkills: { name: string; proficiency: SkillProficiency }[];
  learningGoals: { name: string; priority: GoalPriority }[];
  connectionStatus: ConnectionStatus;
  connectionRequestId?: string;
  connectionId?: string;
}

export interface MatchExplanation {
  type: 'TEACH_TO_LEARN' | 'RECIPROCAL' | 'SHARED_GOAL' | 'LANGUAGE' | 'ACADEMIC';
  text: string;
  skills?: string[];
}

export interface AvailabilitySlotDto {
  id?: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isEnabled: boolean;
}

export interface UserAvailabilityDto {
  timezone: string;
  preferredSessionMinutes: number;
  slots: AvailabilitySlotDto[];
}

export interface CommonTimeSlotDto {
  startTime: string;
  endTime: string;
  durationMinutes: number;
  dayLabel: string;
}

export interface AvailabilityOverlapResult {
  status: 'AVAILABLE' | 'NO_OVERLAP' | 'UNKNOWN';
  commonWindowsCount: number;
  summaryLabel: string;
  suggestedSlots: CommonTimeSlotDto[];
}

export interface PartnerRecommendation {
  student: StudentSearchItem;
  matchScore: number; // 0 to 100
  scoreBreakdown: {
    teachToLearn: number; // Max 50
    reciprocal: number;   // Max 25
    sharedGoals: number;  // Max 15
    language: number;     // Max 10
  };
  explanations: MatchExplanation[];
  isSaved?: boolean;
  availability?: AvailabilityOverlapResult;
}

export interface FriendRequestDto {
  id: string;
  senderId: string;
  receiverId: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  sender: StudentSearchItem;
  receiver: StudentSearchItem;
  createdAt: string;
}

export interface FriendConnectionDto {
  id: string;
  friendId: string;
  student: StudentSearchItem;
  connectedAt: string;
}

export interface UserBlockDto {
  id: string;
  blockedId: string;
  blockedStudent: {
    id: string;
    fullName: string;
    avatarUrl?: string | null;
    college?: string;
  };
  reason?: string | null;
  createdAt: string;
}

export interface SavedPartnerDto {
  id: string;
  savedStudentId: string;
  student: StudentSearchItem;
  notes?: string | null;
  createdAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// -----------------------------------------------------------------------------
// Phase 4: Chat, Calls & Notifications Types
// -----------------------------------------------------------------------------

export type MessageType = 'TEXT' | 'CODE' | 'LINK' | 'RESOURCE' | 'FILE';

export interface MessageMetadata {
  language?: string; // For code snippets (e.g. javascript, python, cpp)
  url?: string;      // For shared links
  title?: string;    // Title of link or snippet
  fileName?: string; // Safe attachment name
  fileSize?: number; // In bytes
  mimeType?: string; // MIME type
}

export type MessageDeliveryStatus = 'sending' | 'sent' | 'failed' | 'delivered' | 'read';

export interface MessageDto {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string | null;
  type: MessageType;
  content: string;
  metadata?: MessageMetadata | null;
  isRead: boolean;
  readAt?: string | null;
  clientTempId?: string | null;
  deliveryStatus?: MessageDeliveryStatus;
  createdAt: string;
}

export interface SendMessageInput {
  content: string;
  type?: MessageType;
  metadata?: MessageMetadata;
  clientTempId?: string;
}

export interface ConversationParticipant {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
  college?: string;
  isOnline?: boolean;
}

export interface ConversationDto {
  id: string;
  participant: ConversationParticipant;
  lastMessage?: MessageDto | null;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export type CallType = 'AUDIO' | 'VIDEO';
export type CallStatus =
  | 'INITIATED'
  | 'RINGING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'MISSED'
  | 'ENDED'
  | 'FAILED';

export interface CallSessionDto {
  id: string;
  callerId: string;
  callerName: string;
  callerAvatar?: string | null;
  receiverId: string;
  receiverName: string;
  receiverAvatar?: string | null;
  type: CallType;
  status: CallStatus;
  startedAt?: string | null;
  endedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InitiateCallInput {
  receiverId: string;
  type: CallType;
}

export interface WebRtcSignalPayload {
  callId: string;
  senderId: string;
  receiverId: string;
  sdp?: { type: 'offer' | 'answer' | 'pranswer' | 'rollback'; sdp?: string };
  candidate?: {
    candidate: string;
    sdpMid?: string | null;
    sdpMLineIndex?: number | null;
    usernameFragment?: string | null;
  };
  reason?: string;
}

export type NotificationType =
  | 'FRIEND_REQUEST_RECEIVED'
  | 'FRIEND_REQUEST_ACCEPTED'
  | 'NEW_MESSAGE'
  | 'CALL_INCOMING'
  | 'CALL_MISSED'
  | 'SESSION_INVITATION_RECEIVED'
  | 'SESSION_INVITATION_ACCEPTED'
  | 'SESSION_INVITATION_DECLINED'
  | 'SESSION_RESCHEDULE_PROPOSED'
  | 'SESSION_RESCHEDULE_RESOLVED'
  | 'SESSION_CANCELLED'
  | 'SESSION_REMINDER'
  | 'SKILL_EXCHANGE_RECEIVED'
  | 'SKILL_EXCHANGE_ACCEPTED'
  | 'SKILL_EXCHANGE_DECLINED'
  | 'SKILL_EXCHANGE_COUNTER_PROPOSED'
  | 'SKILL_EXCHANGE_CANCELLED';

export interface NotificationDto {
  id: string;
  userId: string;
  actorId?: string | null;
  actorName?: string | null;
  actorAvatar?: string | null;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface RoomMediaParticipantDto {
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
  audioEnabled: boolean;
  videoEnabled: boolean;
  joinedAt: string;
}

export type SkillExchangeStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'COUNTER_PROPOSED'
  | 'CANCELLED'
  | 'COMPLETED';

export interface SkillExchangeDto {
  id: string;
  proposerId: string;
  proposerName: string;
  proposerAvatar?: string | null;
  recipientId: string;
  recipientName: string;
  recipientAvatar?: string | null;
  offeredSkill: { id: string; name: string };
  requestedSkill: { id: string; name: string };
  objectives: string;
  proposedStartTime: string;
  durationMinutes: number;
  notes?: string | null;
  status: SkillExchangeStatus;
  counterStartTime?: string | null;
  counterDurationMinutes?: number | null;
  counterNotes?: string | null;
  linkedSessionId?: string | null;
  respondedById?: string | null;
  respondedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSkillExchangeInput {
  recipientId: string;
  offeredSkillName: string;
  requestedSkillName: string;
  objectives: string;
  proposedStartTime: string;
  durationMinutes: number;
  notes?: string;
}

export interface CounterProposeSkillExchangeInput {
  counterStartTime: string;
  counterDurationMinutes: number;
  counterNotes?: string;
}

export type MilestoneStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

export interface LearningMilestoneDto {
  id: string;
  userId: string;
  learningGoalId?: string | null;
  skillId?: string | null;
  skillName?: string | null;
  title: string;
  description?: string | null;
  status: MilestoneStatus;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMilestoneInput {
  title: string;
  description?: string;
  learningGoalId?: string;
  skillName?: string;
}

export interface UpdateMilestoneInput {
  title?: string;
  description?: string;
  status?: MilestoneStatus;
}

export interface SessionOutcomeDto {
  id: string;
  sessionId: string;
  userId: string;
  topicsCovered: string;
  completedObjectives?: string | null;
  unfinishedObjectives?: string | null;
  reflection?: string | null;
  nextSteps?: string | null;
  privateNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertSessionOutcomeInput {
  topicsCovered: string;
  completedObjectives?: string;
  unfinishedObjectives?: string;
  reflection?: string;
  nextSteps?: string;
  privateNotes?: string;
}

export interface SessionFeedbackDto {
  id: string;
  sessionId: string;
  reviewerId: string;
  reviewerName: string;
  revieweeId: string;
  revieweeName: string;
  clarityRating: number;
  preparationRating: number;
  communicationRating: number;
  collaborationRating: number;
  overallRating: number;
  comment?: string | null;
  createdAt: string;
}

export interface SubmitSessionFeedbackInput {
  revieweeId: string;
  clarityRating: number;
  preparationRating: number;
  communicationRating: number;
  collaborationRating: number;
  overallRating: number;
  comment?: string;
}

export interface LearningProgressSummaryDto {
  totalMilestones: number;
  completedMilestones: number;
  inProgressMilestones: number;
  progressPercent: number;
  milestones: LearningMilestoneDto[];
  recentOutcomes: SessionOutcomeDto[];
  completedSessionsCount: number;
}

export type ReportTargetType = 'PROFILE' | 'MESSAGE' | 'RESOURCE' | 'STUDY_ROOM';
export type ReportCategory =
  | 'HARASSMENT'
  | 'SPAM'
  | 'IMPERSONATION'
  | 'INAPPROPRIATE_CONTENT'
  | 'PRIVACY'
  | 'OTHER';
export type ReportStatus = 'PENDING' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';

export interface ReportDto {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  category: ReportCategory;
  description?: string | null;
  status: ReportStatus;
  reviewerId?: string | null;
  resolutionNotes?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReportInput {
  targetType: ReportTargetType;
  targetId: string;
  category: ReportCategory;
  description?: string;
}

export interface UpdateReportStatusInput {
  status: ReportStatus;
  resolutionNotes?: string;
}

export interface PrivacySettingsDto {
  discoverable: boolean;
  showOnlineStatus: boolean;
}

// -----------------------------------------------------------------------------
// Phase 5: Sessions, Calendar, Workspace & Dashboard Types
// -----------------------------------------------------------------------------

export type SessionMode = 'ONLINE' | 'IN_PERSON';
export type SessionStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'RESCHEDULE_REQUESTED'
  | 'CANCELLED'
  | 'COMPLETED';

export type ParticipantRole = 'ORGANIZER' | 'INVITEE';
export type ParticipantStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED';
export type RescheduleStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';
export type ResourceType = 'NOTE' | 'LINK' | 'CODE' | 'DOCUMENT';

export interface SessionParticipantDto {
  id: string;
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
  college?: string | null;
  role: ParticipantRole;
  status: ParticipantStatus;
  declinedReason?: string | null;
}

export interface RescheduleProposalDto {
  id: string;
  sessionId: string;
  proposerId: string;
  proposerName: string;
  proposedStartTime: string;
  proposedEndTime: string;
  proposedTimeZone: string;
  reason?: string | null;
  status: RescheduleStatus;
  createdAt: string;
}

export interface LearningSessionDto {
  id: string;
  organizerId: string;
  organizerName: string;
  organizerAvatar?: string | null;
  title: string;
  topic: string;
  description?: string | null;
  objectives?: string | null;
  startTime: string; // UTC ISO
  endTime: string;   // UTC ISO
  timeZone: string;
  mode: SessionMode;
  location?: string | null;
  meetingUrl?: string | null;
  status: SessionStatus;
  cancelReason?: string | null;
  notes?: string | null;
  participants: SessionParticipantDto[];
  rescheduleProposals?: RescheduleProposalDto[];
  resourcesCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSessionInput {
  title: string;
  topic: string;
  description?: string;
  objectives?: string;
  startTime: string; // UTC ISO
  endTime: string;   // UTC ISO
  timeZone?: string;
  mode?: SessionMode;
  location?: string;
  inviteeIds: string[];
  notes?: string;
}

export interface ProposeRescheduleInput {
  proposedStartTime: string;
  proposedEndTime: string;
  proposedTimeZone?: string;
  reason?: string;
}

export interface AvailabilityConflict {
  hasConflict: boolean;
  conflictingSessions: {
    id: string;
    title: string;
    startTime: string;
    endTime: string;
  }[];
}

export interface LearningResourceDto {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorAvatar?: string | null;
  sessionId?: string | null;
  sessionTitle?: string | null;
  targetUserId?: string | null;
  type: ResourceType;
  title: string;
  description?: string | null;
  content?: string | null;
  url?: string | null;
  language?: string | null;
  fileKey?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  isPrivate: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateResourceInput {
  sessionId?: string;
  targetUserId?: string;
  type: ResourceType;
  title: string;
  description?: string;
  content?: string;
  url?: string;
  language?: string;
  isPrivate?: boolean;
}

export interface UpdateResourceInput {
  title?: string;
  description?: string;
  content?: string;
  url?: string;
  language?: string;
  isPrivate?: boolean;
}

export interface ActivityItemDto {
  id: string;
  type: 'SESSION' | 'RESOURCE' | 'CONNECTION' | 'GOAL';
  title: string;
  description?: string;
  timestamp: string;
}

export interface DashboardRecentConversationDto {
  id: string;
  participant: {
    id: string;
    fullName: string;
    avatarUrl?: string | null;
    isOnline: boolean;
  };
  lastMessage: {
    id: string;
    senderId: string;
    type: MessageType;
    content: string;
    createdAt: string;
  } | null;
  unreadCount: number;
  updatedAt: string;
}

export interface DashboardSummaryDto {
  upcomingSessionsCount: number;
  pendingInvitationsCount: number;
  pendingConnectionRequestsCount: number;
  outgoingConnectionRequestsCount: number;
  connectionsCount: number;
  completedSessionsCount: number;
  totalStudyHours: number;
  learningGoalsCount: number;
  teachingSkillsCount: number;
  sharedResourcesCount: number;
  activeCodeWorkspacesCount: number;
  activeStudyRoomsCount: number;
  activeWorkspacesCount: number;
  recentActivity: ActivityItemDto[];
  upcomingSessions: LearningSessionDto[];
  pendingInvitations: LearningSessionDto[];
  recentResources: LearningResourceDto[];
  recentConversations: DashboardRecentConversationDto[];
}

// -----------------------------------------------------------------------------
// Phase 6: Collaborative Code Workspace Types
// -----------------------------------------------------------------------------

export type WorkspaceRole = 'OWNER' | 'EDITOR' | 'VIEWER';

export interface CodeWorkspaceParticipantDto {
  id: string;
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
  role: WorkspaceRole;
  joinedAt: string;
}

export interface CodeDocumentDto {
  id: string;
  workspaceId: string;
  title: string;
  language: string;
  content: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRevisionDto {
  id: string;
  workspaceId: string;
  documentId: string;
  content: string;
  language: string;
  description?: string | null;
  createdById: string;
  creatorName: string;
  createdAt: string;
}

export interface CodeWorkspaceDto {
  id: string;
  title: string;
  description?: string | null;
  sessionId?: string | null;
  sessionTitle?: string | null;
  creatorId: string;
  creatorName: string;
  participants: CodeWorkspaceParticipantDto[];
  documents: CodeDocumentDto[];
  currentRole?: WorkspaceRole;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCodeWorkspaceInput {
  title: string;
  description?: string;
  sessionId?: string;
  initialLanguage?: string;
  initialContent?: string;
  initialDocumentTitle?: string;
  collaboratorIds?: string[];
}

export interface UpdateCodeWorkspaceInput {
  title?: string;
  description?: string;
}

export interface AddWorkspaceParticipantInput {
  userId: string;
  role?: WorkspaceRole;
}

export interface UpdateWorkspaceParticipantRoleInput {
  role: WorkspaceRole;
}

export interface CreateCodeDocumentInput {
  title: string;
  language: string;
  content?: string;
}

export interface UpdateCodeDocumentInput {
  title?: string;
  language?: string;
}

export interface SaveCodeDocumentInput {
  content: string;
  description?: string;
}

export interface CodeAwarenessUser {
  userId: string;
  name: string;
  color: string;
  avatar?: string | null;
  cursor?: { line: number; column: number } | null;
  selection?: { startLine: number; startColumn: number; endLine: number; endColumn: number } | null;
}

export interface CodeSyncInitPayload {
  workspaceId: string;
  documentId: string;
  state: number[];
  content: string;
  language: string;
  version: number;
  role: WorkspaceRole;
}

export interface CodeDocUpdatePayload {
  workspaceId: string;
  documentId: string;
  update: number[];
}

export interface CodeAwarenessUpdatePayload {
  workspaceId: string;
  documentId: string;
  update: number[];
}

// -----------------------------------------------------------------------------
// Phase 7: Interactive Study Rooms, Whiteboards & Preferences Types
// -----------------------------------------------------------------------------

export type StudyRoomRole = 'OWNER' | 'EDITOR' | 'VIEWER';

export interface StudyRoomParticipantDto {
  id: string;
  roomId: string;
  userId: string;
  role: StudyRoomRole;
  joinedAt: string;
  leftAt?: string | null;
  user?: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl?: string | null;
  };
}

export interface StudyRoomDto {
  id: string;
  title: string;
  topic: string;
  description?: string | null;
  sessionId?: string | null;
  creatorId: string;
  isActive: boolean;
  endedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  creator?: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl?: string | null;
  };
  session?: {
    id: string;
    title: string;
    topic: string;
    startTime: string;
    endTime: string;
  } | null;
  participants?: StudyRoomParticipantDto[];
  whiteboards?: WhiteboardDocumentDto[];
}

export interface CreateStudyRoomInput {
  title: string;
  topic: string;
  description?: string;
  sessionId?: string;
  inviteeIds?: string[];
}

export interface UpdateStudyRoomInput {
  title?: string;
  topic?: string;
  description?: string;
}

export interface AddStudyRoomParticipantInput {
  userId: string;
  role?: StudyRoomRole;
}

export interface UpdateStudyRoomParticipantRoleInput {
  role: StudyRoomRole;
}

// Whiteboard
export type WhiteboardTool =
  | 'select'
  | 'pen'
  | 'eraser'
  | 'line'
  | 'arrow'
  | 'rectangle'
  | 'circle'
  | 'text';

export interface WhiteboardPoint {
  x: number;
  y: number;
}

export interface WhiteboardElement {
  id: string;
  type: WhiteboardTool;
  points?: WhiteboardPoint[];
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  text?: string;
  color: string;
  strokeWidth: number;
  fillColor?: string;
  isDeleted?: boolean;
}

export interface WhiteboardDocumentDto {
  id: string;
  roomId: string;
  title: string;
  elements: WhiteboardElement[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface WhiteboardRevisionDto {
  id: string;
  boardId: string;
  elements: WhiteboardElement[];
  description?: string | null;
  createdById: string;
  createdAt: string;
  createdBy?: {
    id: string;
    fullName: string;
    avatarUrl?: string | null;
  };
}

export interface WhiteboardInitPayload {
  roomId: string;
  boardId: string;
  title: string;
  elements: WhiteboardElement[];
  version: number;
  role: StudyRoomRole;
}

export interface WhiteboardDrawStepPayload {
  roomId: string;
  boardId: string;
  step: {
    type: 'element:add' | 'element:update' | 'element:delete' | 'clear';
    element?: WhiteboardElement;
    elementId?: string;
  };
}

export interface WhiteboardElementsUpdatePayload {
  roomId: string;
  boardId: string;
  elements: WhiteboardElement[];
  version: number;
}

export interface WhiteboardCursorPayload {
  roomId: string;
  userId: string;
  userName: string;
  color: string;
  x: number;
  y: number;
}

// Search
export type SearchEntityType =
  | 'all'
  | 'students'
  | 'friends'
  | 'sessions'
  | 'resources'
  | 'workspaces'
  | 'study_rooms';

export interface SearchResultItem {
  id: string;
  type: 'student' | 'friend' | 'session' | 'resource' | 'workspace' | 'study_room';
  title: string;
  subtitle?: string;
  metadata?: Record<string, unknown>;
  url: string;
}

export interface GlobalSearchResponse {
  query: string;
  total: number;
  results: SearchResultItem[];
  categories: {
    students: SearchResultItem[];
    friends: SearchResultItem[];
    sessions: SearchResultItem[];
    resources: SearchResultItem[];
    workspaces: SearchResultItem[];
    study_rooms: SearchResultItem[];
  };
}

// User Preferences & Themes
export type AppTheme = 'light' | 'dark' | 'system';

export interface UserPreferencesDto {
  id: string;
  userId: string;
  theme: AppTheme;
  emailNotifications: boolean;
  soundEnabled: boolean;
  reducedMotion: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateUserPreferencesInput {
  theme?: AppTheme;
  emailNotifications?: boolean;
  soundEnabled?: boolean;
  reducedMotion?: boolean;
}
