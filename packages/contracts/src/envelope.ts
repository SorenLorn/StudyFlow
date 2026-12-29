import type { components } from './generated/public';

export const ERROR_CODES = {
  INVALID_ARGUMENT: 'INVALID_ARGUMENT',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  RATE_LIMITED: 'RATE_LIMITED',
  DEPENDENCY_UNAVAILABLE: 'DEPENDENCY_UNAVAILABLE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface ErrorBody {
  code: ErrorCode | string;
  message: string;
  retryable: boolean;
  details?: Record<string, unknown>;
}

export interface EnvelopeMeta {
  requestId: string;
  traceId?: string;
  [key: string]: unknown;
}

export interface ErrorEnvelope {
  error: ErrorBody;
  meta: EnvelopeMeta;
}

export interface SuccessEnvelope<T> {
  data: T;
  meta: EnvelopeMeta;
}

export type ApiSchemas = components['schemas'];
export type User = ApiSchemas['User'];
export type AuthSession = ApiSchemas['AuthSession'];
export type WorkspaceRole = ApiSchemas['WorkspaceRole'];
export type Workspace = ApiSchemas['Workspace'];
export type WorkspaceMember = ApiSchemas['WorkspaceMember'];
export type Collection = ApiSchemas['Collection'];
export type NoteSummary = ApiSchemas['NoteSummary'];
export type Note = ApiSchemas['Note'];
export type RegisterRequest = ApiSchemas['RegisterRequest'];
export type LoginRequest = ApiSchemas['LoginRequest'];
export type CreateWorkspaceRequest = ApiSchemas['CreateWorkspaceRequest'];
export type UpdateWorkspaceRequest = ApiSchemas['UpdateWorkspaceRequest'];
export type CreateCollectionRequest = ApiSchemas['CreateCollectionRequest'];
export type UpdateCollectionRequest = ApiSchemas['UpdateCollectionRequest'];
export type CreateNoteRequest = ApiSchemas['CreateNoteRequest'];
export type UpdateNoteRequest = ApiSchemas['UpdateNoteRequest'];
export type HealthStatus = ApiSchemas['Health'];
export type ReadinessStatus = ApiSchemas['Readiness'];

// S0 contract freeze: documents, agent runs (SSE), and review.
export type DocumentStatus = ApiSchemas['DocumentStatus'];
export type DocumentFormat = ApiSchemas['DocumentFormat'];
export type Document = ApiSchemas['Document'];
export type DocumentContent = ApiSchemas['DocumentContent'];
export type DocumentChunk = ApiSchemas['DocumentChunk'];
export type CreateUploadSlotRequest = ApiSchemas['CreateUploadSlotRequest'];
export type FinalizeDocumentRequest = ApiSchemas['FinalizeDocumentRequest'];
export type DocumentUploadSlot = ApiSchemas['DocumentUploadSlot'];
export type AgentType = ApiSchemas['AgentType'];
export type RunPolicy = ApiSchemas['RunPolicy'];
export type RunStatus = ApiSchemas['RunStatus'];
export type RunUsage = ApiSchemas['RunUsage'];
export type RunError = ApiSchemas['RunError'];
export type ToolApprovalStatus = ApiSchemas['ToolApprovalStatus'];
export type ToolApproval = ApiSchemas['ToolApproval'];
export type ResolveApprovalRequest = ApiSchemas['ResolveApprovalRequest'];
export type Citation = ApiSchemas['Citation'];
export type RunEventName = ApiSchemas['RunEventName'];
export type RunStartedEvent = ApiSchemas['RunStartedEvent'];
export type MessageDeltaEvent = ApiSchemas['MessageDeltaEvent'];
export type ToolCallEvent = ApiSchemas['ToolCallEvent'];
export type ToolResultEvent = ApiSchemas['ToolResultEvent'];
export type RunCompletedEvent = ApiSchemas['RunCompletedEvent'];
export type RunFailedEvent = ApiSchemas['RunFailedEvent'];
export type RunCancelledEvent = ApiSchemas['RunCancelledEvent'];
export type RunEvent = ApiSchemas['RunEvent'];
export type Run = ApiSchemas['Run'];
export type CreateRunRequest = ApiSchemas['CreateRunRequest'];
export type ReviewState = ApiSchemas['ReviewState'];
export type ReviewRating = ApiSchemas['ReviewRating'];
export type ReviewItem = ApiSchemas['ReviewItem'];
export type ReviewQueue = ApiSchemas['ReviewQueue'];
export type ReviewAnswerRequest = ApiSchemas['ReviewAnswerRequest'];
export type ReviewAnswerResult = ApiSchemas['ReviewAnswerResult'];

/** Canonical SSE event names in stream order (see docs/API_CONTRACT.md §8). */
export const RUN_EVENT_NAMES = [
  'run.started',
  'message.delta',
  'tool.call',
  'tool.result',
  'tool.approval.required',
  'tool.approval.resolved',
  'citation',
  'run.completed',
  'run.failed',
  'run.cancelled',
] as const satisfies readonly RunEventName[];

/** Terminal events: every run stream ends with exactly one of these. */
export const RUN_TERMINAL_EVENT_NAMES = [
  'run.completed',
  'run.failed',
  'run.cancelled',
] as const satisfies readonly RunEventName[];

export type RunTerminalEventName = (typeof RUN_TERMINAL_EVENT_NAMES)[number];
