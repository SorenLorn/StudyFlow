import { Injectable } from '@nestjs/common';
import { ERROR_CODES, type HealthStatus, type ReadinessStatus } from '@studyflow/contracts';
import { AppException } from '../common/app-exception';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  live(): HealthStatus {
    return { status: 'ok' };
  }

  async ready(): Promise<ReadinessStatus> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new AppException(ERROR_CODES.DEPENDENCY_UNAVAILABLE, 'Database is unavailable.', 503, {
        retryable: true,
        details: { dependencies: { postgres: 'unavailable' } },
      });
    }
    return { status: 'ok', dependencies: { postgres: 'ok' } };
  }
}
