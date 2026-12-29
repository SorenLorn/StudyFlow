import { Controller, Get } from '@nestjs/common';
import type { HealthStatus, ReadinessStatus } from '@studyflow/contracts';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  live(): HealthStatus {
    return this.health.live();
  }

  @Get('ready')
  ready(): Promise<ReadinessStatus> {
    return this.health.ready();
  }
}
