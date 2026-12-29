import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@studyflow/contracts';
import type { Request, Response } from 'express';
import { AppException } from '../common/app-exception';
import { InjectAppConfig, type AppConfig } from '../config/app-config';
import { RateLimiterService } from '../redis/rate-limiter.service';

/**
 * Per-IP, per-action fixed-window rate limit for authentication endpoints.
 * Keys look like `rl:auth:login:<ip>`; exceeding the limit returns
 * `429 RATE_LIMITED` with a `Retry-After` header.
 */
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  constructor(
    private readonly limiter: RateLimiterService,
    @InjectAppConfig() private readonly config: AppConfig
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const action = context.getHandler().name;
    const ip = request.ip ?? request.socket.remoteAddress ?? 'unknown';
    const result = await this.limiter.consume(`rl:auth:${action}:${ip}`, this.config.authRateLimit);
    if (!result.allowed) {
      response.setHeader('Retry-After', String(result.retryAfterSeconds));
      throw new AppException(
        ERROR_CODES.RATE_LIMITED,
        'Too many attempts. Please try again shortly.',
        429,
        { retryable: true }
      );
    }
    return true;
  }
}
