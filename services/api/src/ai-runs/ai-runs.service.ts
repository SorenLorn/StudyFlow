import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ERROR_CODES,
  type AgentType,
  type CreateRunRequest,
  type ResolveApprovalRequest,
  type Run,
  type RunError,
  type RunPolicy,
  type RunStatus,
  type RunUsage,
  type ToolApproval,
} from '@studyflow/contracts';
import { AppException } from '../common/app-exception';
import { generateId } from '../common/ids';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import {
  AiServiceClient,
  type AiRequestContext,
  type InternalStartRunRequest,
} from './ai-service.client';

interface AiRunRow {
  id: string;
  workspaceId: string;
  userId: string;
  agent: string;
  policy: string;
  status: string;
  input: string;
  summary: string | null;
  error: unknown;
  pendingApproval: unknown;
  usage: unknown;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
}

const TERMINAL_STATUSES = new Set<RunStatus>(['SUCCEEDED', 'FAILED', 'CANCELLED']);

function toRun(row: AiRunRow): Run {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    agent: row.agent as AgentType,
    policy: row.policy as RunPolicy,
    status: row.status as RunStatus,
    summary: row.summary ?? null,
    error: (row.error as RunError | null) ?? null,
    pendingApproval: (row.pendingApproval as ToolApproval | null) ?? null,
    usage: (row.usage as RunUsage | null) ?? null,
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
  };
}

function toNullableJson(value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  if (value === null || value === undefined) return Prisma.DbNull;
  return value as Prisma.InputJsonValue;
}

export interface RunRequestMeta {
  requestId: string;
  traceId?: string;
  idempotencyKey?: string;
}

@Injectable()
export class AiRunsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly ai: AiServiceClient
  ) {}

  private contextFor(row: AiRunRow, userId: string, meta: RunRequestMeta): AiRequestContext {
    return {
      requestId: meta.requestId,
      traceId: meta.traceId,
      idempotencyKey: meta.idempotencyKey,
      workspaceId: row.workspaceId,
      userId,
    };
  }

  private async findRunOrThrow(runId: string): Promise<AiRunRow> {
    const row = await this.prisma.aiRun.findUnique({ where: { id: runId } });
    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Run not found.', 404);
    }
    return row;
  }

  private async authorizeRun(
    userId: string,
    runId: string,
    minRole: 'VIEWER' | 'EDITOR'
  ): Promise<AiRunRow> {
    const row = await this.findRunOrThrow(runId);
    await this.workspaces.requireMembership(row.workspaceId, userId, minRole);
    return row;
  }

  async create(userId: string, meta: RunRequestMeta, input: CreateRunRequest): Promise<Run> {
    await this.workspaces.requireMembership(input.workspaceId, userId, 'EDITOR');

    if (input.documentIds && input.documentIds.length > 0) {
      const uniqueIds = [...new Set(input.documentIds)];
      const count = await this.prisma.document.count({
        where: { workspaceId: input.workspaceId, id: { in: uniqueIds } },
      });
      if (count !== uniqueIds.length) {
        throw new AppException(
          ERROR_CODES.VALIDATION_FAILED,
          'One or more documents do not exist in this workspace.',
          422,
          {
            details: {
              fields: { documentIds: ['Document does not exist in this workspace.'] },
            },
          }
        );
      }
    }

    const idempotencyKey = meta.idempotencyKey || undefined;
    if (idempotencyKey) {
      const existing = await this.prisma.aiRun.findFirst({
        where: { workspaceId: input.workspaceId, userId, idempotencyKey },
      });
      if (existing) return toRun(existing);
    }

    const runId = generateId('run');
    const policy: RunPolicy = input.policy ?? 'ask';
    try {
      await this.prisma.aiRun.create({
        data: {
          id: runId,
          workspaceId: input.workspaceId,
          userId,
          agent: input.agent,
          policy,
          status: 'RUNNING',
          input: input.input,
          ...(input.documentIds ? { documentIds: input.documentIds as Prisma.InputJsonValue } : {}),
          ...(idempotencyKey ? { idempotencyKey } : {}),
        },
      });
    } catch (error) {
      if (
        idempotencyKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.aiRun.findFirst({
          where: { workspaceId: input.workspaceId, userId, idempotencyKey },
        });
        if (existing) return toRun(existing);
      }
      throw error;
    }

    const internalBody: InternalStartRunRequest = {
      runId,
      workspaceId: input.workspaceId,
      agent: input.agent,
      input: input.input,
      ...(input.documentIds ? { documentIds: input.documentIds } : {}),
      policy,
      options: { locale: 'en', model: null, maxSteps: 8 },
    };

    try {
      const aiRun = await this.ai.startRun(internalBody, {
        requestId: meta.requestId,
        traceId: meta.traceId,
        idempotencyKey: idempotencyKey ?? runId,
        workspaceId: input.workspaceId,
        userId,
      });
      const updated = await this.prisma.aiRun.update({
        where: { id: runId },
        data: {
          status: aiRun.status,
          agent: aiRun.agent,
          policy: aiRun.policy,
          summary: aiRun.summary ?? null,
          error: toNullableJson(aiRun.error),
          pendingApproval: toNullableJson(aiRun.pendingApproval),
          usage: toNullableJson(aiRun.usage),
          startedAt: aiRun.startedAt ? new Date(aiRun.startedAt) : null,
          finishedAt: aiRun.finishedAt ? new Date(aiRun.finishedAt) : null,
        },
      });
      return toRun(updated);
    } catch (error) {
      const appError =
        error instanceof AppException
          ? error
          : new AppException(
              ERROR_CODES.DEPENDENCY_UNAVAILABLE,
              'AI service is unavailable.',
              503,
              {
                retryable: true,
              }
            );
      await this.prisma.aiRun
        .update({
          where: { id: runId },
          data: {
            status: 'FAILED',
            error: {
              code: appError.code,
              message: appError.message,
              retryable: appError.retryable,
            },
            finishedAt: new Date(),
          },
        })
        .catch(() => undefined);
      throw error;
    }
  }

  async get(userId: string, runId: string): Promise<Run> {
    const row = await this.authorizeRun(userId, runId, 'VIEWER');
    return toRun(row);
  }

  async cancel(userId: string, runId: string, meta: RunRequestMeta): Promise<Run> {
    const row = await this.authorizeRun(userId, runId, 'EDITOR');
    if (TERMINAL_STATUSES.has(row.status as RunStatus)) {
      throw new AppException(ERROR_CODES.CONFLICT, 'The run has already finished.', 409);
    }
    await this.ai.cancelRun(runId, this.contextFor(row, userId, meta));
    const updated = await this.prisma.aiRun.update({
      where: { id: runId },
      data: {
        status: 'CANCELLED',
        pendingApproval: Prisma.DbNull,
        finishedAt: new Date(),
      },
    });
    return toRun(updated);
  }

  async resolveApproval(
    userId: string,
    runId: string,
    input: ResolveApprovalRequest,
    meta: RunRequestMeta
  ): Promise<ToolApproval> {
    const row = await this.authorizeRun(userId, runId, 'EDITOR');
    if (TERMINAL_STATUSES.has(row.status as RunStatus)) {
      throw new AppException(ERROR_CODES.CONFLICT, 'The run has already finished.', 409);
    }
    const pending = row.pendingApproval as Partial<ToolApproval> | null;
    if (pending && typeof pending === 'object') {
      if (pending.id && pending.id !== input.approvalId) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'The approval id does not match the pending approval.',
          409
        );
      }
      if (pending.scope && pending.scope !== input.scope) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'The approval scope does not match the pending approval.',
          409
        );
      }
    }
    const approval = await this.ai.resolveApproval(
      runId,
      input,
      this.contextFor(row, userId, meta)
    );
    await this.prisma.aiRun.update({
      where: { id: runId },
      data: {
        ...(approval.status === 'PENDING' ? {} : { pendingApproval: Prisma.DbNull }),
        ...(approval.status === 'APPROVED' || approval.status === 'DENIED'
          ? { status: 'RUNNING' }
          : {}),
      },
    });
    return approval;
  }

  authorizeStream(userId: string, runId: string): Promise<{ runId: string; workspaceId: string }> {
    return this.authorizeRun(userId, runId, 'VIEWER').then((row) => ({
      runId: row.id,
      workspaceId: row.workspaceId,
    }));
  }

  buildContext(workspaceId: string, userId: string, meta: RunRequestMeta): AiRequestContext {
    return {
      requestId: meta.requestId,
      traceId: meta.traceId,
      workspaceId,
      userId,
    };
  }
}
