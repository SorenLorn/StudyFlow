import { Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  type ErrorCode,
  type ResolveApprovalRequest,
  type Run,
  type ToolApproval,
} from '@studyflow/contracts';
import { AppException } from '../common/app-exception';
import { InjectAppConfig, type AppConfig } from '../config/app-config';

export interface AiRequestContext {
  requestId: string;
  traceId?: string;
  idempotencyKey?: string;
  workspaceId?: string;
  userId?: string;
}

export interface InternalStartRunRequest {
  runId: string;
  workspaceId: string;
  agent: string;
  input: string;
  documentIds?: string[];
  policy: string;
  options?: {
    locale?: string;
    model?: string | null;
    maxSteps?: number;
  };
}

export interface InternalIndexDocumentRequest {
  documentId: string;
  workspaceId: string;
  version: number;
  title: string;
  format: string;
  content: string;
  metadata?: {
    collectionId?: string | null;
    source?: string;
  };
}

export interface InternalIndexDocumentResponse {
  documentId: string;
  version: number;
  status: 'INDEXED' | 'FAILED' | 'PROCESSING';
  chunkCount: number;
  embeddingModel: string;
  collection: string;
}

const VALID_ERROR_CODES = new Set<string>(Object.values(ERROR_CODES));

function isErrorCode(value: string): value is ErrorCode {
  return VALID_ERROR_CODES.has(value);
}

function fallbackCodeForStatus(status: number): ErrorCode {
  if (status === 400) return ERROR_CODES.INVALID_ARGUMENT;
  if (status === 401) return ERROR_CODES.UNAUTHENTICATED;
  if (status === 403) return ERROR_CODES.FORBIDDEN;
  if (status === 404) return ERROR_CODES.NOT_FOUND;
  if (status === 409) return ERROR_CODES.CONFLICT;
  if (status === 422) return ERROR_CODES.VALIDATION_FAILED;
  if (status === 429) return ERROR_CODES.RATE_LIMITED;
  if (status >= 500) return ERROR_CODES.DEPENDENCY_UNAVAILABLE;
  return ERROR_CODES.INVALID_ARGUMENT;
}

interface UpstreamErrorEnvelope {
  error?: {
    code?: unknown;
    message?: unknown;
    retryable?: unknown;
    details?: unknown;
  };
}

@Injectable()
export class AiServiceClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;

  constructor(@InjectAppConfig() config: AppConfig) {
    this.baseUrl = config.ai.serviceUrl;
    this.token = config.ai.internalToken;
    this.timeoutMs = config.ai.timeoutMs;
  }

  private buildHeaders(
    ctx: AiRequestContext,
    options: { json?: boolean; stream?: boolean; lastEventId?: string } = {}
  ): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: options.stream ? 'text/event-stream' : 'application/json',
      Authorization: `Bearer ${this.token}`,
      'X-Request-Id': ctx.requestId,
      'X-Trace-Id': ctx.traceId ?? ctx.requestId,
    };
    if (ctx.idempotencyKey) headers['Idempotency-Key'] = ctx.idempotencyKey;
    if (ctx.workspaceId) headers['X-Workspace-Id'] = ctx.workspaceId;
    if (ctx.userId) headers['X-User-Id'] = ctx.userId;
    if (options.lastEventId) headers['Last-Event-ID'] = options.lastEventId;
    if (options.json) headers['Content-Type'] = 'application/json';
    return headers;
  }

  private unavailable(message = 'AI service is unavailable.'): AppException {
    return new AppException(ERROR_CODES.DEPENDENCY_UNAVAILABLE, message, 503, {
      retryable: true,
    });
  }

  private async readJson(response: Response): Promise<unknown> {
    const text = await response.text().catch(() => '');
    if (!text) return undefined;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return undefined;
    }
  }

  private toAppException(status: number, payload: unknown): AppException {
    const body = (payload ?? {}) as UpstreamErrorEnvelope;
    const message =
      typeof body.error?.message === 'string'
        ? body.error.message
        : status >= 500
          ? 'AI service is unavailable.'
          : 'AI service rejected the request.';
    if (status >= 500) {
      return new AppException(ERROR_CODES.DEPENDENCY_UNAVAILABLE, message, 503, {
        retryable: true,
      });
    }
    const rawCode = typeof body.error?.code === 'string' ? body.error.code : null;
    const code: ErrorCode =
      rawCode && isErrorCode(rawCode) ? rawCode : fallbackCodeForStatus(status);
    const retryable =
      typeof body.error?.retryable === 'boolean'
        ? body.error.retryable
        : status === 429 || status >= 500;
    const details =
      body.error?.details && typeof body.error.details === 'object'
        ? (body.error.details as Record<string, unknown>)
        : undefined;
    return new AppException(code, message, status, {
      retryable,
      ...(details ? { details } : {}),
    });
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    body: unknown,
    ctx: AiRequestContext
  ): Promise<T> {
    const controller = new AbortController();
    const timer =
      this.timeoutMs > 0 ? setTimeout(() => controller.abort(), this.timeoutMs) : undefined;
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: this.buildHeaders(ctx, { json: body !== undefined }),
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch {
      throw this.unavailable();
    } finally {
      if (timer) clearTimeout(timer);
    }

    const payload = await this.readJson(response);
    if (!response.ok) {
      throw this.toAppException(response.status, payload);
    }
    const data = (payload as { data?: T } | undefined)?.data;
    if (data === undefined) {
      throw new AppException(
        ERROR_CODES.INTERNAL_ERROR,
        'AI service returned an invalid response.',
        500
      );
    }
    return data;
  }

  startRun(body: InternalStartRunRequest, ctx: AiRequestContext): Promise<Run> {
    return this.request<Run>('POST', '/internal/v1/agents/runs', body, ctx);
  }

  indexDocument(
    body: InternalIndexDocumentRequest,
    ctx: AiRequestContext
  ): Promise<InternalIndexDocumentResponse> {
    return this.request<InternalIndexDocumentResponse>(
      'POST',
      '/internal/v1/documents/index',
      body,
      ctx
    );
  }

  getRun(runId: string, ctx: AiRequestContext): Promise<Run> {
    return this.request<Run>(
      'GET',
      `/internal/v1/agents/runs/${encodeURIComponent(runId)}`,
      undefined,
      ctx
    );
  }

  cancelRun(
    runId: string,
    ctx: AiRequestContext
  ): Promise<{ runId: string; cancelRequested: boolean }> {
    return this.request<{ runId: string; cancelRequested: boolean }>(
      'POST',
      `/internal/v1/agents/runs/${encodeURIComponent(runId)}/cancel`,
      undefined,
      ctx
    );
  }

  resolveApproval(
    runId: string,
    input: ResolveApprovalRequest,
    ctx: AiRequestContext
  ): Promise<ToolApproval> {
    return this.request<ToolApproval>(
      'POST',
      `/internal/v1/agents/runs/${encodeURIComponent(runId)}/approvals`,
      input,
      ctx
    );
  }

  async openRunStream(
    runId: string,
    ctx: AiRequestContext,
    options: { lastEventId?: string; signal?: AbortSignal } = {}
  ): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(
        `${this.baseUrl}/internal/v1/agents/runs/${encodeURIComponent(runId)}/stream`,
        {
          method: 'GET',
          headers: this.buildHeaders(ctx, {
            stream: true,
            lastEventId: options.lastEventId,
          }),
          signal: options.signal,
        }
      );
    } catch {
      throw this.unavailable();
    }
    if (!response.ok) {
      const payload = await this.readJson(response);
      throw this.toAppException(response.status, payload);
    }
    return response;
  }
}
