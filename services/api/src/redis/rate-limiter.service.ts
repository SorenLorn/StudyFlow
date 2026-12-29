import { Injectable } from '@nestjs/common';
import { RedisService } from './redis.service';

export interface RateLimitOptions {
  max: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Fixed-window rate limiter backed by Redis (`INCR` + `EXPIRE`). If Redis is
 * unavailable the limiter fails open so authentication keeps working while
 * `/v1/health/ready` reports the outage.
 */
@Injectable()
export class RateLimiterService {
  private warned = false;

  constructor(private readonly redis: RedisService) {}

  async consume(key: string, options: RateLimitOptions): Promise<RateLimitResult> {
    try {
      const count = await this.redis.client.incr(key);
      if (count === 1) {
        await this.redis.client.expire(key, options.windowSeconds);
      }
      let ttl = await this.redis.client.ttl(key);
      if (ttl < 0) {
        await this.redis.client.expire(key, options.windowSeconds);
        ttl = options.windowSeconds;
      }
      return {
        allowed: count <= options.max,
        remaining: Math.max(0, options.max - count),
        retryAfterSeconds: ttl,
      };
    } catch (error) {
      if (!this.warned) {
        this.warned = true;
        console.warn(
          '[api] rate limiter unavailable; failing open:',
          error instanceof Error ? error.message : 'unknown error'
        );
      }
      return { allowed: true, remaining: options.max, retryAfterSeconds: 0 };
    }
  }
}
