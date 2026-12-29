import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AiRunsModule } from './ai-runs/ai-runs.module';
import { AuthModule } from './auth/auth.module';
import { CollectionsModule } from './collections/collections.module';
import { AppConfigModule } from './config/app-config';
import { DocumentsModule } from './documents/documents.module';
import { HealthModule } from './health/health.module';
import { NotesModule } from './notes/notes.module';
import { PrismaModule } from './prisma/prisma.module';
import { WorkspacesModule } from './workspaces/workspaces.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    AppConfigModule,
    PrismaModule,
    HealthModule,
    AuthModule,
    WorkspacesModule,
    CollectionsModule,
    NotesModule,
    AiRunsModule,
    DocumentsModule,
  ],
})
export class AppModule {}
