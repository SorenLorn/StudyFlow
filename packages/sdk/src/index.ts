import {
  ERROR_CODES,
  type AddWorkspaceMemberRequest,
  type AuthSession,
  type Collection,
  type CreateCollectionRequest,
  type CreateNoteRequest,
  type CreateWorkspaceRequest,
  type HealthStatus,
  type LoginRequest,
  type Note,
  type NoteListResult,
  type NoteSort,
  type ReadinessStatus,
  type RegisterRequest,
  type UpdateCollectionRequest,
  type UpdateNoteRequest,
  type UpdateWorkspaceMemberRequest,
  type UpdateWorkspaceRequest,
  type User,
  type Workspace,
  type WorkspaceListResult,
  type WorkspaceMember,
} from '@studyflow/contracts';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface StudyFlowClientOptions {
  /** API origin, for example `http://localhost:3001`. Defaults to local development. */
  baseUrl?: string;
  /** Custom fetch implementation (useful for tests or server runtimes). */
  fetch?: FetchLike;
  /** Fetch credentials mode. Defaults to `include` so the session cookie is sent. */
  credentials?: RequestCredentials;
  /** Optional bearer token provider; when present, `Authorization: Bearer <token>` is sent. */
  getToken?: () => string | null | undefined | Promise<string | null | undefined>;
  /** Extra headers merged into every request. */
  headers?: Record<string, string>;
  /** Per-request timeout in milliseconds. Defaults to 30000. Set to 0 to disable. */
  timeoutMs?: number;
}

export class StudyFlowApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;
  readonly requestId?: string;

  constructor(params: {
    code: string;
    message: string;
    status: number;
    retryable: boolean;
    details?: Record<string, unknown>;
    requestId?: string;
  }) {
    super(params.message);
    this.name = 'StudyFlowApiError';
    this.code = params.code;
    this.status = params.status;
    this.retryable = params.retryable;
    this.details = params.details;
    this.requestId = params.requestId;
  }
}

export function isStudyFlowApiError(error: unknown): error is StudyFlowApiError {
  return error instanceof StudyFlowApiError;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined | null>;
}

const STATUS_FALLBACK_CODES: Record<number, string> = {
  400: ERROR_CODES.INVALID_ARGUMENT,
  401: ERROR_CODES.UNAUTHENTICATED,
  403: ERROR_CODES.FORBIDDEN,
  404: ERROR_CODES.NOT_FOUND,
  409: ERROR_CODES.CONFLICT,
  422: ERROR_CODES.VALIDATION_FAILED,
  429: ERROR_CODES.RATE_LIMITED,
  503: ERROR_CODES.DEPENDENCY_UNAVAILABLE,
  500: ERROR_CODES.INTERNAL_ERROR,
};

interface ErrorEnvelopeLike {
  error?: {
    code?: unknown;
    message?: unknown;
    retryable?: unknown;
    details?: unknown;
  };
  meta?: { requestId?: unknown };
}

class HttpCore {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly credentials: RequestCredentials;
  private readonly timeoutMs: number;

  constructor(private readonly options: StudyFlowClientOptions) {
    this.baseUrl = (options.baseUrl ?? 'http://localhost:3001').replace(/\/+$/, '');
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.credentials = options.credentials ?? 'include';
    this.timeoutMs = options.timeoutMs ?? 30000;
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const url = new URL(this.baseUrl + path);
    if (options.query) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
      }
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(this.options.headers ?? {}),
    };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';

    const token = await this.options.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;

    const controller = this.timeoutMs > 0 ? new AbortController() : undefined;
    const timer =
      controller && this.timeoutMs > 0
        ? setTimeout(() => controller.abort(), this.timeoutMs)
        : undefined;

    let response: Response;
    try {
      response = await this.fetchImpl(url.toString(), {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        credentials: this.credentials,
        signal: controller?.signal,
      });
    } catch (error) {
      const aborted = error instanceof Error && error.name === 'AbortError';
      throw new StudyFlowApiError({
        code: aborted ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
        message: aborted
          ? 'The request timed out. Please try again.'
          : 'Could not reach the StudyFlow API. Check that the server is running.',
        status: 0,
        retryable: true,
      });
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (response.status === 204) return undefined as T;

    let payload: unknown = undefined;
    const text = await response.text();
    if (text.length > 0) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = undefined;
      }
    }

    if (!response.ok) {
      const envelope = (payload ?? {}) as ErrorEnvelopeLike;
      const fallbackCode = STATUS_FALLBACK_CODES[response.status] ?? ERROR_CODES.INTERNAL_ERROR;
      const code = typeof envelope.error?.code === 'string' ? envelope.error.code : fallbackCode;
      const message =
        typeof envelope.error?.message === 'string'
          ? envelope.error.message
          : `Request failed with status ${response.status}.`;
      const retryable =
        typeof envelope.error?.retryable === 'boolean'
          ? envelope.error.retryable
          : response.status >= 500 || response.status === 429;
      const details =
        envelope.error?.details && typeof envelope.error.details === 'object'
          ? (envelope.error.details as Record<string, unknown>)
          : undefined;
      const requestId =
        typeof envelope.meta?.requestId === 'string' ? envelope.meta.requestId : undefined;
      throw new StudyFlowApiError({
        code,
        message,
        status: response.status,
        retryable,
        details,
        requestId,
      });
    }

    const success = payload as { data?: T } | undefined;
    return (success?.data ?? undefined) as T;
  }
}

export class StudyFlowClient {
  private readonly http: HttpCore;

  readonly health: {
    live: () => Promise<HealthStatus>;
    ready: () => Promise<ReadinessStatus>;
  };

  readonly auth: {
    register: (input: RegisterRequest) => Promise<AuthSession>;
    login: (input: LoginRequest) => Promise<AuthSession>;
    logout: () => Promise<void>;
    me: () => Promise<User>;
  };

  readonly workspaces: {
    list: (params?: {
      q?: string;
      limit?: number;
      offset?: number;
    }) => Promise<WorkspaceListResult>;
    create: (input: CreateWorkspaceRequest) => Promise<Workspace>;
    get: (workspaceId: string) => Promise<Workspace>;
    update: (workspaceId: string, input: UpdateWorkspaceRequest) => Promise<Workspace>;
    remove: (workspaceId: string) => Promise<void>;
    members: (workspaceId: string) => Promise<WorkspaceMember[]>;
    addMember: (workspaceId: string, input: AddWorkspaceMemberRequest) => Promise<WorkspaceMember>;
    updateMember: (
      workspaceId: string,
      memberId: string,
      input: UpdateWorkspaceMemberRequest
    ) => Promise<WorkspaceMember>;
    removeMember: (workspaceId: string, memberId: string) => Promise<void>;
  };

  readonly collections: {
    list: (workspaceId: string) => Promise<Collection[]>;
    create: (workspaceId: string, input: CreateCollectionRequest) => Promise<Collection>;
    update: (
      workspaceId: string,
      collectionId: string,
      input: UpdateCollectionRequest
    ) => Promise<Collection>;
    remove: (workspaceId: string, collectionId: string) => Promise<void>;
  };

  readonly notes: {
    list: (
      workspaceId: string,
      params?: {
        collectionId?: string;
        q?: string;
        sort?: NoteSort;
        limit?: number;
        offset?: number;
      }
    ) => Promise<NoteListResult>;
    create: (workspaceId: string, input: CreateNoteRequest) => Promise<Note>;
    get: (workspaceId: string, noteId: string) => Promise<Note>;
    update: (workspaceId: string, noteId: string, input: UpdateNoteRequest) => Promise<Note>;
    remove: (workspaceId: string, noteId: string) => Promise<void>;
  };

  constructor(options: StudyFlowClientOptions = {}) {
    this.http = new HttpCore(options);
    const http = this.http;
    const ws = (workspaceId: string) => `/v1/workspaces/${encodeURIComponent(workspaceId)}`;

    this.health = {
      live: () => http.request('/v1/health/live'),
      ready: () => http.request('/v1/health/ready'),
    };

    this.auth = {
      register: (input) => http.request('/v1/auth/register', { method: 'POST', body: input }),
      login: (input) => http.request('/v1/auth/login', { method: 'POST', body: input }),
      logout: () => http.request('/v1/auth/logout', { method: 'POST' }),
      me: () => http.request('/v1/auth/me'),
    };

    this.workspaces = {
      list: (params) =>
        http.request('/v1/workspaces', {
          query: { q: params?.q, limit: params?.limit, offset: params?.offset },
        }),
      create: (input) => http.request('/v1/workspaces', { method: 'POST', body: input }),
      get: (workspaceId) => http.request(ws(workspaceId)),
      update: (workspaceId, input) =>
        http.request(ws(workspaceId), { method: 'PATCH', body: input }),
      remove: (workspaceId) => http.request(ws(workspaceId), { method: 'DELETE' }),
      members: (workspaceId) => http.request(`${ws(workspaceId)}/members`),
      addMember: (workspaceId, input) =>
        http.request(`${ws(workspaceId)}/members`, { method: 'POST', body: input }),
      updateMember: (workspaceId, memberId, input) =>
        http.request(`${ws(workspaceId)}/members/${encodeURIComponent(memberId)}`, {
          method: 'PATCH',
          body: input,
        }),
      removeMember: (workspaceId, memberId) =>
        http.request(`${ws(workspaceId)}/members/${encodeURIComponent(memberId)}`, {
          method: 'DELETE',
        }),
    };

    this.collections = {
      list: (workspaceId) => http.request(`${ws(workspaceId)}/collections`),
      create: (workspaceId, input) =>
        http.request(`${ws(workspaceId)}/collections`, { method: 'POST', body: input }),
      update: (workspaceId, collectionId, input) =>
        http.request(`${ws(workspaceId)}/collections/${encodeURIComponent(collectionId)}`, {
          method: 'PATCH',
          body: input,
        }),
      remove: (workspaceId, collectionId) =>
        http.request(`${ws(workspaceId)}/collections/${encodeURIComponent(collectionId)}`, {
          method: 'DELETE',
        }),
    };

    this.notes = {
      list: (workspaceId, params) =>
        http.request(`${ws(workspaceId)}/notes`, {
          query: {
            collectionId: params?.collectionId,
            q: params?.q,
            sort: params?.sort,
            limit: params?.limit,
            offset: params?.offset,
          },
        }),
      create: (workspaceId, input) =>
        http.request(`${ws(workspaceId)}/notes`, { method: 'POST', body: input }),
      get: (workspaceId, noteId) =>
        http.request(`${ws(workspaceId)}/notes/${encodeURIComponent(noteId)}`),
      update: (workspaceId, noteId, input) =>
        http.request(`${ws(workspaceId)}/notes/${encodeURIComponent(noteId)}`, {
          method: 'PATCH',
          body: input,
        }),
      remove: (workspaceId, noteId) =>
        http.request(`${ws(workspaceId)}/notes/${encodeURIComponent(noteId)}`, {
          method: 'DELETE',
        }),
    };
  }
}

export function createStudyFlowClient(options: StudyFlowClientOptions = {}): StudyFlowClient {
  return new StudyFlowClient(options);
}

export type {
  AddWorkspaceMemberRequest,
  AuthSession,
  Collection,
  CreateCollectionRequest,
  CreateNoteRequest,
  CreateWorkspaceRequest,
  HealthStatus,
  LoginRequest,
  Note,
  NoteListResult,
  NoteSort,
  NoteSummary,
  Paginated,
  ReadinessStatus,
  RegisterRequest,
  UpdateCollectionRequest,
  UpdateNoteRequest,
  UpdateWorkspaceMemberRequest,
  UpdateWorkspaceRequest,
  User,
  Workspace,
  WorkspaceListResult,
  WorkspaceMember,
} from '@studyflow/contracts';
export { ERROR_CODES } from '@studyflow/contracts';
export type { ErrorCode } from '@studyflow/contracts';
