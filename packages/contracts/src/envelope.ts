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
export type AddWorkspaceMemberRequest = ApiSchemas['AddWorkspaceMemberRequest'];
export type UpdateWorkspaceMemberRequest = ApiSchemas['UpdateWorkspaceMemberRequest'];
export type CreateCollectionRequest = ApiSchemas['CreateCollectionRequest'];
export type UpdateCollectionRequest = ApiSchemas['UpdateCollectionRequest'];
export type CreateNoteRequest = ApiSchemas['CreateNoteRequest'];
export type UpdateNoteRequest = ApiSchemas['UpdateNoteRequest'];
export type HealthStatus = ApiSchemas['Health'];
export type ReadinessStatus = ApiSchemas['Readiness'];

export interface Paginated<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export type WorkspaceListResult = Paginated<Workspace>;
export type NoteListResult = Paginated<NoteSummary>;
export type NoteSort = 'updated_desc' | 'updated_asc' | 'title_asc';
