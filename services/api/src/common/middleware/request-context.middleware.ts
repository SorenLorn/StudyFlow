import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const REQUEST_ID_HEADER = 'x-request-id';
const MAX_REQUEST_ID_LENGTH = 128;

/**
 * Assigns a request ID (honoring an inbound `X-Request-Id` when sane),
 * echoes it in the response header, and emits one structured access log line
 * when the response finishes. Bodies, tokens, and query strings are never logged.
 */
export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const inbound = req.headers[REQUEST_ID_HEADER];
  const requestId =
    typeof inbound === 'string' && inbound.length > 0 && inbound.length <= MAX_REQUEST_ID_LENGTH
      ? inbound
      : randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const entry = {
      timestamp: new Date().toISOString(),
      level: 'info',
      service: 'api',
      requestId,
      method: req.method,
      route: req.originalUrl.split('?')[0],
      status: res.statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
    };
    if (process.env.NODE_ENV === 'production') {
      console.log(JSON.stringify(entry));
    } else {
      console.log(
        `[api] ${entry.method} ${entry.route} ${entry.status} ${entry.durationMs}ms (${requestId})`
      );
    }
  });

  next();
}
