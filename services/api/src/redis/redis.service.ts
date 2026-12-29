import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { InjectAppConfig, type AppConfig } from '../config/app-config';

const CONNECT_TIMEOUT_MS = 2000;

/**
 * Shared ioredis client. Startup never blocks on Redis: readiness reports
 * Redis as a dependency and rate limiting fails open when it is unreachable.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  readonly client: Redis;
  private loggedError = false;

  constructor(@InjectAppConfig() config: AppConfig) {
    this.client = new Redis(config.redis.url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: (times) => Math.min(times * 200, 2000),
    });
    this.client.on('error', (error: Error) => {
      if (!this.loggedError) {
        this.loggedError = true;
        console.warn(`[api] Redis connection error: ${error.message}`);
      }
    });
    this.client.on('ready', () => {
      this.loggedError = false;
    });
  }

  async onModuleInit(): Promise<void> {
    await Promise.race([
      this.client.connect().catch(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, CONNECT_TIMEOUT_MS)),
    ]);
  }

  async ping(): Promise<boolean> {
    try {
      return (await this.client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }
}
