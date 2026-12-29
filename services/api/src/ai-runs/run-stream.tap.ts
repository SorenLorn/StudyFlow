import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

interface JsonObject {
  [key: string]: unknown;
}

interface SseFrame {
  event: string;
  data: JsonObject;
}

function parseFrame(raw: string): SseFrame | null {
  const lines = raw.split(/\r?\n/);
  let event: string | null = null;
  const dataLines: string[] = [];
  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    const separator = line.indexOf(':');
    const field = separator === -1 ? line : line.slice(0, separator);
    let value = separator === -1 ? '' : line.slice(separator + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') dataLines.push(value);
  }
  if (!event || dataLines.length === 0) return null;
  try {
    const parsed = JSON.parse(dataLines.join('\n')) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return { event, data: parsed as JsonObject };
  } catch {
    return null;
  }
}

function toDate(value: unknown, fallback: Date): Date {
  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return fallback;
}

function jsonOrNull(value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  if (value === null || value === undefined || typeof value !== 'object') {
    return Prisma.DbNull;
  }
  return value as Prisma.InputJsonValue;
}

/**
 * Incrementally parses proxied SSE frames and keeps the local `ai_runs` row in
 * sync (status, streamed summary, approvals, usage, errors, finish time).
 */
export class RunStreamTap {
  private buffer = '';
  private summary = '';

  constructor(
    private readonly prisma: PrismaService,
    private readonly runId: string
  ) {}

  async push(chunk: string): Promise<void> {
    this.buffer += chunk;
    let boundary = this.buffer.search(/\r?\n\r?\n/);
    while (boundary !== -1) {
      const rawFrame = this.buffer.slice(0, boundary);
      const match = this.buffer.slice(boundary).match(/^\r?\n\r?\n/);
      this.buffer = this.buffer.slice(boundary + (match ? match[0].length : 2));
      const frame = parseFrame(rawFrame);
      if (frame) await this.handleFrame(frame);
      boundary = this.buffer.search(/\r?\n\r?\n/);
    }
  }

  async flush(): Promise<void> {
    if (this.buffer.trim().length === 0) return;
    const frame = parseFrame(this.buffer);
    this.buffer = '';
    if (frame) await this.handleFrame(frame);
  }

  private async handleFrame(frame: SseFrame): Promise<void> {
    const { event, data } = frame;
    const now = new Date();
    try {
      switch (event) {
        case 'run.started': {
          await this.update({
            status: 'RUNNING',
            startedAt: toDate(data.startedAt, now),
          });
          break;
        }
        case 'message.delta': {
          if (typeof data.textDelta === 'string') this.summary += data.textDelta;
          break;
        }
        case 'tool.approval.required': {
          await this.update({
            status: 'WAITING_APPROVAL',
            pendingApproval: jsonOrNull(data),
          });
          break;
        }
        case 'tool.approval.resolved': {
          const status = data.status;
          await this.update({
            pendingApproval: Prisma.DbNull,
            ...(status === 'APPROVED' || status === 'DENIED' ? { status: 'RUNNING' } : {}),
          });
          break;
        }
        case 'run.completed': {
          await this.update({
            status: 'SUCCEEDED',
            summary: this.summary.length > 0 ? this.summary : null,
            usage: jsonOrNull(data.usage),
            error: Prisma.DbNull,
            pendingApproval: Prisma.DbNull,
            finishedAt: toDate(data.finishedAt, now),
          });
          break;
        }
        case 'run.failed': {
          await this.update({
            status: 'FAILED',
            error: jsonOrNull(data.error),
            pendingApproval: Prisma.DbNull,
            finishedAt: toDate(data.finishedAt, now),
          });
          break;
        }
        case 'run.cancelled': {
          await this.update({
            status: 'CANCELLED',
            pendingApproval: Prisma.DbNull,
            finishedAt: toDate(data.finishedAt, now),
          });
          break;
        }
        default:
          break;
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: 'error',
          service: 'api',
          message: 'Failed to persist streamed run event',
          event,
          runId: this.runId,
          error: error instanceof Error ? error.message : String(error),
        })
      );
    }
  }

  private async update(data: Prisma.AiRunUpdateInput): Promise<void> {
    await this.prisma.aiRun.update({ where: { id: this.runId }, data });
  }
}
