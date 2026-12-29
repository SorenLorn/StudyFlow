import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ERROR_CODES, type Run, type ToolApproval } from '@studyflow/contracts';
import type { Request, Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { AppException } from '../common/app-exception';
import { PrismaService } from '../prisma/prisma.service';
import { AiRunsService, type RunRequestMeta } from './ai-runs.service';
import { AiServiceClient } from './ai-service.client';
import { CreateRunDto } from './dto/create-run.dto';
import { ResolveApprovalDto } from './dto/resolve-approval.dto';
import { RunStreamTap } from './run-stream.tap';

function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

@Controller('runs')
@UseGuards(AuthGuard)
export class AiRunsController {
  constructor(
    private readonly runs: AiRunsService,
    private readonly ai: AiServiceClient,
    private readonly prisma: PrismaService
  ) {}

  private meta(req: Request, idempotencyKey?: string): RunRequestMeta {
    const key = idempotencyKey?.trim();
    if (key && key.length > 128) {
      throw new AppException(
        ERROR_CODES.VALIDATION_FAILED,
        'Idempotency-Key must be at most 128 characters.',
        422,
        { details: { fields: { 'Idempotency-Key': ['Must be at most 128 characters.'] } } }
      );
    }
    return {
      requestId: req.requestId ?? '',
      traceId: headerValue(req.headers['x-trace-id']),
      idempotencyKey: key || undefined,
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() dto: CreateRunDto
  ): Promise<Run> {
    return this.runs.create(user.id, this.meta(req, idempotencyKey), dto);
  }

  @Get(':runId')
  get(@CurrentUser() user: AuthenticatedUser, @Param('runId') runId: string): Promise<Run> {
    return this.runs.get(user.id, runId);
  }

  @Delete(':runId')
  @HttpCode(HttpStatus.ACCEPTED)
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('runId') runId: string,
    @Req() req: Request
  ): Promise<Run> {
    return this.runs.cancel(user.id, runId, this.meta(req));
  }

  @Post(':runId/approvals')
  @HttpCode(HttpStatus.OK)
  resolveApproval(
    @CurrentUser() user: AuthenticatedUser,
    @Param('runId') runId: string,
    @Req() req: Request,
    @Body() dto: ResolveApprovalDto
  ): Promise<ToolApproval> {
    return this.runs.resolveApproval(user.id, runId, dto, this.meta(req));
  }

  @Get(':runId/stream')
  async stream(
    @CurrentUser() user: AuthenticatedUser,
    @Param('runId') runId: string,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const { workspaceId } = await this.runs.authorizeStream(user.id, runId);
    const ctx = this.runs.buildContext(workspaceId, user.id, this.meta(req));
    const lastEventId = headerValue(req.headers['last-event-id']);
    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abort.abort();
    });

    const upstream = await this.ai.openRunStream(runId, ctx, {
      lastEventId,
      signal: abort.signal,
    });

    res.status(upstream.status);
    res.setHeader(
      'Content-Type',
      upstream.headers.get('content-type') ?? 'text/event-stream; charset=utf-8'
    );
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    if (!upstream.body) {
      res.end();
      return;
    }

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    const tap = new RunStreamTap(this.prisma, runId);
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          if (!res.writableEnded) res.write(Buffer.from(value));
          await tap.push(decoder.decode(value, { stream: true }));
        }
      }
      await tap.push(decoder.decode());
      await tap.flush();
    } catch (error) {
      if (!abort.signal.aborted) {
        console.error(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            level: 'error',
            service: 'api',
            requestId: ctx.requestId,
            message: 'Run stream proxy interrupted',
            runId,
            error: error instanceof Error ? error.message : String(error),
          })
        );
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      if (!res.writableEnded) res.end();
    }
  }
}
