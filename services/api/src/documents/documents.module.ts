import { Module } from '@nestjs/common';
import { AiRunsModule } from '../ai-runs/ai-runs.module';
import { AuthModule } from '../auth/auth.module';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { DocumentExtractionService } from './document-extractor.service';
import { DOCUMENT_STORAGE, S3DocumentStorage } from './document-storage';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';

@Module({
  imports: [AuthModule, WorkspacesModule, AiRunsModule],
  controllers: [DocumentsController],
  providers: [
    DocumentsService,
    DocumentExtractionService,
    {
      provide: DOCUMENT_STORAGE,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new S3DocumentStorage(config),
    },
  ],
})
export class DocumentsModule {}
