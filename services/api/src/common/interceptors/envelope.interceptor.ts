import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { type Observable, map } from 'rxjs';

/**
 * Wraps successful JSON responses in the `{ data, meta: { requestId } }`
 * envelope defined in docs/API_CONTRACT.md. 204 responses pass through untouched.
 */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    return next.handle().pipe(
      map((data: unknown) => {
        if (response.statusCode === 204 || data === undefined) return data;
        return {
          data,
          meta: { requestId: request.requestId ?? '' },
        };
      })
    );
  }
}
