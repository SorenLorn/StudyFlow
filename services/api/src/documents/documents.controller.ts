import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Document, DocumentContent, DocumentUploadSlot } from '@studyflow/contracts';
import type { Request } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateUploadSlotDto } from './dto/create-upload-slot.dto';
import { FinalizeDocumentDto } from './dto/finalize-document.dto';
import { DocumentsService, type DocumentRequestMeta } from './documents.service';

function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

@Controller('documents')
@UseGuards(AuthGuard)
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  private meta(req: Request): DocumentRequestMeta {
    return {
      requestId: req.requestId ?? '',
      traceId: headerValue(req.headers['x-trace-id']),
    };
  }

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('workspaceId') workspaceId?: string,
    @Query('collectionId') collectionId?: string,
    @Query('status') status?: string
  ): Promise<Document[]> {
    return this.documents.list(user.id, workspaceId ?? '', {
      collectionId: collectionId || undefined,
      status: status || undefined,
    });
  }

  @Post('upload-slot')
  @HttpCode(HttpStatus.CREATED)
  createUploadSlot(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Body() dto: CreateUploadSlotDto
  ): Promise<DocumentUploadSlot> {
    return this.documents.createUploadSlot(user.id, this.meta(req), dto);
  }

  @Get(':documentId/content')
  getContent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId') documentId: string
  ): Promise<DocumentContent> {
    return this.documents.getContent(user.id, documentId);
  }

  @Get(':documentId')
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId') documentId: string
  ): Promise<Document> {
    return this.documents.get(user.id, documentId);
  }

  @Post(':documentId/finalize')
  @HttpCode(HttpStatus.OK)
  finalize(
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId') documentId: string,
    @Req() req: Request,
    @Body() dto: FinalizeDocumentDto
  ): Promise<Document> {
    return this.documents.finalize(user.id, documentId, dto, this.meta(req));
  }

  @Post(':documentId/reindex')
  @HttpCode(HttpStatus.ACCEPTED)
  reindex(
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId') documentId: string,
    @Req() req: Request
  ): Promise<Document> {
    return this.documents.reindex(user.id, documentId, this.meta(req));
  }

  @Delete(':documentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId') documentId: string
  ): Promise<void> {
    await this.documents.remove(user.id, documentId);
  }
}
