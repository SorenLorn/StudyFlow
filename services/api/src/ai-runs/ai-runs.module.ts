import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { AiRunsController } from './ai-runs.controller';
import { AiRunsService } from './ai-runs.service';
import { AiServiceClient } from './ai-service.client';

@Module({
  imports: [AuthModule, WorkspacesModule],
  controllers: [AiRunsController],
  providers: [AiRunsService, AiServiceClient],
  exports: [AiRunsService, AiServiceClient],
})
export class AiRunsModule {}
