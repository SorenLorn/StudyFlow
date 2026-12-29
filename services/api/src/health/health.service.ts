import { Injectable } from '@nestjs/common';
import { ERROR_CODES, type HealthStatus, type ReadinessStatus } from '@studyflow/contracts';
import { AppException } from '../common/app-exception';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService
  ) {}

  live(): HealthStatus {
    return { status: 'ok' };
  }

  async ready(): Promise<ReadinessStatus> {
    const postgres = await this.checkPostgres();
    const redis = await this.redis.ping();
    const dependencies = {
      postgres: postgres ? 'ok' : 'unavailable',
      redis: redis ? 'ok' : 'unavailable',
    };
    if (!postgres || !redis) {
      throw new AppException(
        ERROR_CODES.DEPENDENCY_UNAVAILABLE,
        'A required dependency is unavailable.',
        503,
        { retryable: true, details: { dependencies } }
      );
    }
    return { status: 'ok', dependencies };
  }

  private async checkPostgres(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
