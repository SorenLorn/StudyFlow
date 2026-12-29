import {
  ERROR_CODES,
  RUN_EVENT_NAMES,
  RUN_TERMINAL_EVENT_NAMES,
  type AgentType,
  type AuthSession,
  type Citation,
  type Collection,
  type CreateCollectionRequest,
  type CreateNoteRequest,
  type CreateRunRequest,
  type CreateUploadSlotRequest,
  type CreateWorkspaceRequest,
  type Document,
  type DocumentChunk,
  type DocumentContent,
  type DocumentFormat,
  type DocumentStatus,
  type DocumentUploadSlot,
  type FinalizeDocumentRequest,
  type HealthStatus,
  type LoginRequest,
  type MessageDeltaEvent,
  type Note,
  type NoteSummary,
  type ReadinessStatus,
  type RegisterRequest,
  type ResolveApprovalRequest,
  type ReviewAnswerRequest,
  type ReviewAnswerResult,
  type ReviewQueue,
  type Run,
  type RunCancelledEvent,
  type RunCompletedEvent,
  type RunEvent,
  type RunEventName,
  type RunFailedEvent,
  type RunPolicy,
  type RunStartedEvent,
  type RunStatus,
  type RunTerminalEventName,
  type RunUsage,
  type ToolApproval,
  type ToolCallEvent,
  type ToolResultEvent,
  type UpdateCollectionRequest,
  type UpdateNoteRequest,
  type UpdateWorkspaceRequest,
  type User,
  type Workspace,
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

export type RunStreamEvent =
  | { id: string | null; event: 'run.started'; data: RunStartedEvent }
  | { id: string | null; event: 'message.delta'; data: MessageDeltaEvent }
  | { id: string | null; event: 'tool.call'; data: ToolCallEvent }
  | { id: string | null; event: 'tool.result'; data: ToolResultEvent }
  | { id: string | null; event: 'tool.approval.required'; data: ToolApproval }
  | { id: string | null; event: 'tool.approval.resolved'; data: ToolApproval }
  | { id: string | null; event: 'citation'; data: Citation }
  | { id: string | null; event: 'run.completed'; data: RunCompletedEvent }
  | { id: string | null; event: 'run.failed'; data: RunFailedEvent }
  | { id: string | null; event: 'run.cancelled'; data: RunCancelledEvent };

export interface SubscribeRunOptions {
  /** Resume after this SSE event id (sent as `Last-Event-ID`). */
  lastEventId?: string;
  /** Abort the stream (for example when the user navigates away or clicks cancel). */
  signal?: AbortSignal;
  onEvent: (event: RunStreamEvent) => void;
  onError?: (error: StudyFlowApiError) => void;
  onReconnect?: (info: { attempt: number; lastEventId: string | null }) => void;
  onClose?: () => void;
  /** Reconnect automatically after an unexpected disconnect. Defaults to true. */
  reconnect?: boolean;
  /** Maximum reconnect attempts after an unexpected disconnect. Defaults to 3. */
  maxReconnectAttempts?: number;
  /** Delay between reconnect attempts in milliseconds. Defaults to 500. */
  reconnectDelayMs?: number;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | undefined | null>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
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

function apiErrorFromPayload(status: number, payload: unknown): StudyFlowApiError {
  const envelope = (payload ?? {}) as ErrorEnvelopeLike;
  const fallbackCode = STATUS_FALLBACK_CODES[status] ?? ERROR_CODES.INTERNAL_ERROR;
  const code = typeof envelope.error?.code === 'string' ? envelope.error.code : fallbackCode;
  const message =
    typeof envelope.error?.message === 'string'
      ? envelope.error.message
      : `Request failed with status ${status}.`;
  const retryable =
    typeof envelope.error?.retryable === 'boolean'
      ? envelope.error.retryable
      : status >= 500 || status === 429;
  const details =
    envelope.error?.details && typeof envelope.error.details === 'object'
      ? (envelope.error.details as Record<string, unknown>)
      : undefined;
  const requestId =
    typeof envelope.meta?.requestId === 'string' ? envelope.meta.requestId : undefined;
  return new StudyFlowApiError({
    code,
    message,
    status,
    retryable,
    details,
    requestId,
  });
}

async function readErrorPayload(response: Response): Promise<unknown> {
  try {
    const text = await response.text();
    if (!text) return undefined;
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function isKnownRunEvent(event: string): event is RunEventName {
  return (RUN_EVENT_NAMES as readonly string[]).includes(event);
}

function isTerminalRunEvent(event: RunEventName): event is RunTerminalEventName {
  return (RUN_TERMINAL_EVENT_NAMES as readonly string[]).includes(event);
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

interface ParsedSseFrame {
  id: string | null;
  event: string | null;
  data: string;
}

function parseSseFrame(raw: string): ParsedSseFrame | null {
  const lines = raw.split(/\r?\n/);
  let id: string | null = null;
  let event: string | null = null;
  const dataLines: string[] = [];
  for (const line of lines) {
    if (line.length === 0 || line.startsWith(':')) continue;
    const separator = line.indexOf(':');
    const field = separator === -1 ? line : line.slice(0, separator);
    let value = separator === -1 ? '' : line.slice(separator + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'id') id = value;
    else if (field === 'event') event = value;
    else if (field === 'data') dataLines.push(value);
  }
  if (dataLines.length === 0) return null;
  return { id, event, data: dataLines.join('\n') };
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

  private async buildHeaders(
    base: Record<string, string>,
    body?: unknown
  ): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(this.options.headers ?? {}),
      ...base,
    };
    if (body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const token = await this.options.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const url = new URL(this.baseUrl + path);
    if (options.query) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined && value !== null) url.searchParams.set(key, value);
      }
    }

    const headers = await this.buildHeaders(options.headers ?? {}, options.body);

    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    if (options.signal) {
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer =
      this.timeoutMs > 0 ? setTimeout(() => controller.abort(), this.timeoutMs) : undefined;

    let response: Response;
    try {
      response = await this.fetchImpl(url.toString(), {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        credentials: this.credentials,
        signal: controller.signal,
      });
    } catch (error) {
      const aborted = error instanceof Error && error.name === 'AbortError';
      const externallyAborted = options.signal?.aborted ?? false;
      throw new StudyFlowApiError({
        code: externallyAborted ? 'REQUEST_ABORTED' : aborted ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
        message: externallyAborted
          ? 'The request was cancelled.'
          : aborted
            ? 'The request timed out. Please try again.'
            : 'Could not reach the StudyFlow API. Check that the server is running.',
        status: 0,
        retryable: !externallyAborted,
      });
    } finally {
      if (timer) clearTimeout(timer);
      if (options.signal) options.signal.removeEventListener('abort', onExternalAbort);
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
      throw apiErrorFromPayload(response.status, payload);
    }

    const success = payload as { data?: T } | undefined;
    return (success?.data ?? undefined) as T;
  }

  async subscribeRun(runId: string, options: SubscribeRunOptions): Promise<void> {
    const reconnectEnabled = options.reconnect !== false;
    const maxReconnectAttempts = options.maxReconnectAttempts ?? 3;
    const reconnectDelayMs = options.reconnectDelayMs ?? 500;
    let lastEventId: string | null = options.lastEventId ?? null;
    let lastNumericId: number | null =
      lastEventId !== null && /^\d+$/.test(lastEventId) ? Number(lastEventId) : null;
    let attempt = 0;

    try {
      for (;;) {
        if (options.signal?.aborted) return;

        const controller = new AbortController();
        const onExternalAbort = () => controller.abort();
        if (options.signal) {
          if (options.signal.aborted) controller.abort();
          else options.signal.addEventListener('abort', onExternalAbort, { once: true });
        }

        const baseHeaders: Record<string, string> = {
          Accept: 'text/event-stream',
          'Cache-Control': 'no-cache',
        };
        if (lastEventId !== null) baseHeaders['Last-Event-ID'] = lastEventId;
        const headers = await this.buildHeaders(baseHeaders);
        // buildHeaders defaults to JSON Accept; SSE needs text/event-stream.
        headers.Accept = 'text/event-stream';
        delete headers['Content-Type'];

        const url = `${this.baseUrl}/v1/runs/${encodeURIComponent(runId)}/stream`;
        let response: Response;
        try {
          response = await this.fetchImpl(url, {
            method: 'GET',
            headers,
            credentials: this.credentials,
            signal: controller.signal,
          });
        } catch (error) {
          if (options.signal?.aborted) return;
          const aborted = error instanceof Error && error.name === 'AbortError';
          throw new StudyFlowApiError({
            code: aborted ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
            message: aborted
              ? 'The stream timed out. Please try again.'
              : 'Could not reach the StudyFlow API. Check that the server is running.',
            status: 0,
            retryable: true,
          });
        }

        if (!response.ok) {
          const payload = await readErrorPayload(response);
          throw apiErrorFromPayload(response.status, payload);
        }
        if (!response.body) {
          throw new StudyFlowApiError({
            code: 'NETWORK_ERROR',
            message: 'The stream response had no body.',
            status: response.status,
            retryable: true,
          });
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let terminalReceived = false;
        let lastDeliveredId: string | null = lastEventId;

        const deliverFrame = (frame: ParsedSseFrame): boolean => {
          if (frame.id !== null) {
            const numeric = /^\d+$/.test(frame.id) ? Number(frame.id) : null;
            if (numeric !== null) {
              if (lastNumericId !== null && numeric <= lastNumericId) return false;
              lastNumericId = numeric;
              lastEventId = frame.id;
            } else {
              if (lastEventId === frame.id) return false;
              lastEventId = frame.id;
            }
          }
          if (!frame.event || !isKnownRunEvent(frame.event)) return false;
          let data: unknown;
          try {
            data = JSON.parse(frame.data) as unknown;
          } catch {
            return false;
          }
          const event = frame.event;
          if (isTerminalRunEvent(event)) {
            terminalReceived = true;
          }
          lastDeliveredId = frame.id;
          options.onEvent({ id: frame.id, event, data } as RunStreamEvent);
          return terminalReceived;
        };

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let boundary = buffer.search(/\r?\n\r?\n/);
            while (boundary !== -1) {
              const rawFrame = buffer.slice(0, boundary);
              const match = buffer.slice(boundary).match(/^\r?\n\r?\n/);
              buffer = buffer.slice(boundary + (match ? match[0].length : 2));
              const frame = parseSseFrame(rawFrame);
              if (frame && deliverFrame(frame)) {
                await reader.cancel().catch(() => undefined);
                break;
              }
              boundary = buffer.search(/\r?\n\r?\n/);
            }
            if (terminalReceived) break;
          }
          if (!terminalReceived && buffer.trim().length > 0) {
            const frame = parseSseFrame(buffer);
            if (frame) deliverFrame(frame);
          }
        } catch (error) {
          if (options.signal?.aborted) return;
          if (error instanceof StudyFlowApiError) throw error;
          const aborted = error instanceof Error && error.name === 'AbortError';
          if (!aborted) {
            throw new StudyFlowApiError({
              code: 'NETWORK_ERROR',
              message: 'The run stream was interrupted unexpectedly.',
              status: 0,
              retryable: true,
            });
          }
        } finally {
          await reader.cancel().catch(() => undefined);
          if (options.signal) options.signal.removeEventListener('abort', onExternalAbort);
        }

        if (options.signal?.aborted) return;
        if (terminalReceived) return;
        if (!reconnectEnabled || attempt >= maxReconnectAttempts) {
          if (!reconnectEnabled) return;
          const error = new StudyFlowApiError({
            code: 'STREAM_DISCONNECTED',
            message:
              'The run stream ended before a terminal event and reconnect attempts were exhausted.',
            status: 0,
            retryable: true,
          });
          options.onError?.(error);
          throw error;
        }
        attempt += 1;
        options.onReconnect?.({ attempt, lastEventId: lastDeliveredId });
        try {
          await wait(reconnectDelayMs, options.signal);
        } catch {
          return;
        }
      }
    } finally {
      options.onClose?.();
    }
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
    list: () => Promise<Workspace[]>;
    create: (input: CreateWorkspaceRequest) => Promise<Workspace>;
    get: (workspaceId: string) => Promise<Workspace>;
    update: (workspaceId: string, input: UpdateWorkspaceRequest) => Promise<Workspace>;
    remove: (workspaceId: string) => Promise<void>;
    members: (workspaceId: string) => Promise<WorkspaceMember[]>;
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
    list: (workspaceId: string, params?: { collectionId?: string }) => Promise<NoteSummary[]>;
    create: (workspaceId: string, input: CreateNoteRequest) => Promise<Note>;
    get: (workspaceId: string, noteId: string) => Promise<Note>;
    update: (workspaceId: string, noteId: string, input: UpdateNoteRequest) => Promise<Note>;
    remove: (workspaceId: string, noteId: string) => Promise<void>;
  };

  readonly documents: {
    list: (
      workspaceId: string,
      params?: { collectionId?: string; status?: DocumentStatus }
    ) => Promise<Document[]>;
    get: (documentId: string) => Promise<Document>;
    content: (documentId: string) => Promise<DocumentContent>;
    chunk: (documentId: string, chunkId: string) => Promise<DocumentChunk>;
    createUploadSlot: (input: CreateUploadSlotRequest) => Promise<DocumentUploadSlot>;
    finalize: (documentId: string, input?: FinalizeDocumentRequest) => Promise<Document>;
    reindex: (documentId: string) => Promise<Document>;
    remove: (documentId: string) => Promise<void>;
  };

  readonly runs: {
    create: (input: CreateRunRequest, options?: { idempotencyKey?: string }) => Promise<Run>;
    get: (runId: string) => Promise<Run>;
    cancel: (runId: string) => Promise<Run>;
    resolveApproval: (runId: string, input: ResolveApprovalRequest) => Promise<ToolApproval>;
    subscribe: (runId: string, options: SubscribeRunOptions) => Promise<void>;
  };

  readonly review: {
    due: (workspaceId: string, limit?: number) => Promise<ReviewQueue>;
    answer: (input: ReviewAnswerRequest) => Promise<ReviewAnswerResult>;
  };

  constructor(options: StudyFlowClientOptions = {}) {
    this.http = new HttpCore(options);
    const http = this.http;
    const ws = (workspaceId: string) => `/v1/workspaces/${encodeURIComponent(workspaceId)}`;
    const doc = (documentId: string) => `/v1/documents/${encodeURIComponent(documentId)}`;
    const run = (runId: string) => `/v1/runs/${encodeURIComponent(runId)}`;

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
      list: () => http.request('/v1/workspaces'),
      create: (input) => http.request('/v1/workspaces', { method: 'POST', body: input }),
      get: (workspaceId) => http.request(ws(workspaceId)),
      update: (workspaceId, input) =>
        http.request(ws(workspaceId), { method: 'PATCH', body: input }),
      remove: (workspaceId) => http.request(ws(workspaceId), { method: 'DELETE' }),
      members: (workspaceId) => http.request(`${ws(workspaceId)}/members`),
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
          query: { collectionId: params?.collectionId },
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

    this.documents = {
      list: (workspaceId, params) =>
        http.request('/v1/documents', {
          query: {
            workspaceId,
            collectionId: params?.collectionId,
            status: params?.status,
          },
        }),
      get: (documentId) => http.request(doc(documentId)),
      content: (documentId) => http.request(`${doc(documentId)}/content`),
      chunk: (documentId, chunkId) =>
        http.request(`${doc(documentId)}/chunks/${encodeURIComponent(chunkId)}`),
      createUploadSlot: (input) =>
        http.request('/v1/documents/upload-slot', { method: 'POST', body: input }),
      finalize: (documentId, input) =>
        http.request(`${doc(documentId)}/finalize`, { method: 'POST', body: input }),
      reindex: (documentId) => http.request(`${doc(documentId)}/reindex`, { method: 'POST' }),
      remove: (documentId) => http.request(doc(documentId), { method: 'DELETE' }),
    };

    this.runs = {
      create: (input, createOptions) =>
        http.request('/v1/runs', {
          method: 'POST',
          body: input,
          headers: createOptions?.idempotencyKey
            ? { 'Idempotency-Key': createOptions.idempotencyKey }
            : undefined,
        }),
      get: (runId) => http.request(run(runId)),
      cancel: (runId) => http.request(run(runId), { method: 'DELETE' }),
      resolveApproval: (runId, input) =>
        http.request(`${run(runId)}/approvals`, { method: 'POST', body: input }),
      subscribe: (runId, subscribeOptions) => http.subscribeRun(runId, subscribeOptions),
    };

    this.review = {
      due: (workspaceId, limit) =>
        http.request('/v1/review/due', {
          query: { workspaceId, limit: limit !== undefined ? String(limit) : undefined },
        }),
      answer: (input) => http.request('/v1/review/answer', { method: 'POST', body: input }),
    };
  }

  subscribeRun(runId: string, options: SubscribeRunOptions): Promise<void> {
    return this.http.subscribeRun(runId, options);
  }
}

export function createStudyFlowClient(options: StudyFlowClientOptions = {}): StudyFlowClient {
  return new StudyFlowClient(options);
}

export function subscribeRun(
  client: StudyFlowClient,
  runId: string,
  options: SubscribeRunOptions
): Promise<void> {
  return client.subscribeRun(runId, options);
}

export { ERROR_CODES, RUN_EVENT_NAMES, RUN_TERMINAL_EVENT_NAMES };
export type { ErrorCode } from '@studyflow/contracts';

export type {
  AgentType,
  AuthSession,
  Citation,
  Collection,
  CreateCollectionRequest,
  CreateNoteRequest,
  CreateRunRequest,
  CreateUploadSlotRequest,
  CreateWorkspaceRequest,
  Document,
  DocumentChunk,
  DocumentContent,
  DocumentFormat,
  DocumentStatus,
  DocumentUploadSlot,
  FinalizeDocumentRequest,
  HealthStatus,
  LoginRequest,
  MessageDeltaEvent,
  Note,
  NoteSummary,
  ReadinessStatus,
  RegisterRequest,
  ResolveApprovalRequest,
  ReviewAnswerRequest,
  ReviewAnswerResult,
  ReviewQueue,
  Run,
  RunCancelledEvent,
  RunCompletedEvent,
  RunEvent,
  RunEventName,
  RunFailedEvent,
  RunPolicy,
  RunStartedEvent,
  RunStatus,
  RunTerminalEventName,
  RunUsage,
  ToolApproval,
  ToolCallEvent,
  ToolResultEvent,
  UpdateCollectionRequest,
  UpdateNoteRequest,
  UpdateWorkspaceRequest,
  User,
  Workspace,
  WorkspaceMember,
};
