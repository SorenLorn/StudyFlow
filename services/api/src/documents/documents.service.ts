import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  type CreateUploadSlotRequest,
  type Document,
  type DocumentContent,
  type DocumentFormat,
  type DocumentStatus,
  type DocumentUploadSlot,
  type FinalizeDocumentRequest,
} from '@studyflow/contracts';
import { AiServiceClient } from '../ai-runs/ai-service.client';
import { AppException } from '../common/app-exception';
import { generateId } from '../common/ids';
import { InjectAppConfig, type AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { DocumentExtractionError, DocumentExtractionService } from './document-extractor.service';
import { DOCUMENT_STORAGE, type DocumentStorage } from './document-storage';

interface DocumentRow {
  id: string;
  workspaceId: string;
  collectionId: string | null;
  title: string;
  originalFilename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  storageKey: string | null;
  status: string;
  failureReason: string | null;
  format: string | null;
  content: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentRequestMeta {
  requestId: string;
  traceId?: string;
}

const DOCUMENT_STATUSES: readonly DocumentStatus[] = [
  'PENDING',
  'UPLOADED',
  'PROCESSING',
  'INDEXED',
  'FAILED',
];

function toDocument(row: DocumentRow): Document {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    collectionId: row.collectionId,
    title: row.title,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    status: row.status as DocumentStatus,
    version: row.version,
    failureReason: row.failureReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function sanitizeFilename(filename: string): string {
  const base = filename.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  return base.slice(0, 120) || 'file';
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly extractor: DocumentExtractionService,
    private readonly ai: AiServiceClient,
    @Inject(DOCUMENT_STORAGE) private readonly storage: DocumentStorage,
    @InjectAppConfig() private readonly config: AppConfig
  ) {}

  private storageUnavailable(): AppException {
    return new AppException(
      ERROR_CODES.DEPENDENCY_UNAVAILABLE,
      'Object storage is unavailable.',
      503,
      { retryable: true }
    );
  }

  private async findDocumentOrThrow(
    userId: string,
    documentId: string,
    minRole: 'VIEWER' | 'EDITOR'
  ): Promise<DocumentRow> {
    const row = await this.prisma.document.findUnique({ where: { id: documentId } });
    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Document not found.', 404);
    }
    await this.workspaces.requireMembership(row.workspaceId, userId, minRole);
    return row;
  }

  private async assertCollectionInWorkspace(
    workspaceId: string,
    collectionId: string
  ): Promise<void> {
    const collection = await this.prisma.collection.findUnique({
      where: { id: collectionId },
      select: { workspaceId: true },
    });
    if (!collection || collection.workspaceId !== workspaceId) {
      throw new AppException(
        ERROR_CODES.VALIDATION_FAILED,
        'The specified collection does not exist in this workspace.',
        422,
        { details: { fields: { collectionId: ['Collection does not exist in this workspace.'] } } }
      );
    }
  }

  async list(
    userId: string,
    workspaceId: string,
    params: { collectionId?: string; status?: string } = {}
  ): Promise<Document[]> {
    if (!workspaceId) {
      throw new AppException(ERROR_CODES.VALIDATION_FAILED, 'workspaceId is required.', 422, {
        details: { fields: { workspaceId: ['workspaceId is required.'] } },
      });
    }
    if (params.status && !DOCUMENT_STATUSES.includes(params.status as DocumentStatus)) {
      throw new AppException(ERROR_CODES.VALIDATION_FAILED, 'Invalid document status.', 422, {
        details: { fields: { status: ['Invalid document status.'] } },
      });
    }
    await this.workspaces.requireMembership(workspaceId, userId, 'VIEWER');
    const rows = await this.prisma.document.findMany({
      where: {
        workspaceId,
        ...(params.collectionId ? { collectionId: params.collectionId } : {}),
        ...(params.status ? { status: params.status as DocumentStatus } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map(toDocument);
  }

  async createUploadSlot(
    userId: string,
    _meta: DocumentRequestMeta,
    input: CreateUploadSlotRequest
  ): Promise<DocumentUploadSlot> {
    await this.workspaces.requireMembership(input.workspaceId, userId, 'EDITOR');
    const format = this.extractor.formatForMimeType(input.mimeType);
    if (!format) {
      throw new AppException(
        ERROR_CODES.VALIDATION_FAILED,
        'Unsupported document MIME type.',
        422,
        { details: { fields: { mimeType: [`Unsupported MIME type: ${input.mimeType}`] } } }
      );
    }
    if (input.collectionId) {
      await this.assertCollectionInWorkspace(input.workspaceId, input.collectionId);
    }

    const documentId = generateId('doc');
    const objectKey = `workspaces/${input.workspaceId}/documents/${documentId}/${sanitizeFilename(
      input.filename
    )}`;
    const row = await this.prisma.document.create({
      data: {
        id: documentId,
        workspaceId: input.workspaceId,
        collectionId: input.collectionId ?? null,
        title: input.title?.trim() || input.filename,
        originalFilename: input.filename,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        storageKey: objectKey,
        status: 'PENDING',
        format,
        version: 1,
        createdById: userId,
      },
    });

    try {
      const slot = await this.storage.createUploadSlot(
        objectKey,
        input.mimeType,
        this.config.storage.uploadUrlTtlSeconds
      );
      return {
        documentId: row.id,
        uploadUrl: slot.uploadUrl,
        method: 'PUT',
        headers: slot.headers,
        objectKey,
        expiresAt: slot.expiresAt.toISOString(),
      };
    } catch {
      await this.prisma.document.delete({ where: { id: documentId } }).catch(() => undefined);
      throw this.storageUnavailable();
    }
  }

  async get(userId: string, documentId: string): Promise<Document> {
    const row = await this.findDocumentOrThrow(userId, documentId, 'VIEWER');
    return toDocument(row);
  }

  async getContent(userId: string, documentId: string): Promise<DocumentContent> {
    const row = await this.findDocumentOrThrow(userId, documentId, 'VIEWER');
    if (row.content === null) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Document content is not available yet.', 404);
    }
    return {
      documentId: row.id,
      workspaceId: row.workspaceId,
      version: row.version,
      format: (row.format as DocumentFormat | null) ?? 'plain_text',
      content: row.content,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async readObject(objectKey: string): Promise<Buffer> {
    try {
      return await this.storage.getObject(objectKey);
    } catch {
      throw this.storageUnavailable();
    }
  }

  private async headObject(objectKey: string) {
    try {
      return await this.storage.headObject(objectKey);
    } catch {
      throw this.storageUnavailable();
    }
  }

  private async markFailed(row: DocumentRow, reason: string): Promise<Document> {
    const updated = await this.prisma.document.update({
      where: { id: row.id },
      data: { status: 'FAILED', failureReason: reason },
    });
    return toDocument(updated);
  }

  private async triggerIndexing(
    row: DocumentRow,
    userId: string,
    content: string,
    meta: DocumentRequestMeta
  ): Promise<Document> {
    const format = (row.format as DocumentFormat | null) ?? 'plain_text';
    const processing = await this.prisma.document.update({
      where: { id: row.id },
      data: { status: 'PROCESSING', content, failureReason: null },
    });

    try {
      await this.ai.indexDocument(
        {
          documentId: row.id,
          workspaceId: row.workspaceId,
          version: row.version,
          title: row.title,
          format,
          content,
          metadata: { collectionId: row.collectionId, source: 'upload' },
        },
        {
          requestId: meta.requestId,
          traceId: meta.traceId,
          idempotencyKey: `index:${row.id}:${row.version}`,
          workspaceId: row.workspaceId,
          userId,
        }
      );
    } catch (error) {
      const reason =
        error instanceof AppException && error.code === ERROR_CODES.VALIDATION_FAILED
          ? error.message
          : 'Indexing service is unavailable.';
      return this.markFailed(processing, reason);
    }

    const indexed = await this.prisma.document.update({
      where: { id: row.id },
      data: { status: 'INDEXED', failureReason: null },
    });
    return toDocument(indexed);
  }

  async finalize(
    userId: string,
    documentId: string,
    input: FinalizeDocumentRequest | undefined,
    meta: DocumentRequestMeta
  ): Promise<Document> {
    const row = await this.findDocumentOrThrow(userId, documentId, 'EDITOR');
    if (row.status !== 'PENDING') {
      throw new AppException(ERROR_CODES.CONFLICT, 'Only PENDING documents can be finalized.', 409);
    }
    if (!row.storageKey) {
      throw new AppException(
        ERROR_CODES.CONFLICT,
        'The document does not have an upload slot.',
        409
      );
    }

    const head = await this.headObject(row.storageKey);
    if (!head) {
      throw new AppException(
        ERROR_CODES.CONFLICT,
        'Uploaded object was not found in object storage.',
        409
      );
    }
    if (
      input?.sizeBytes !== undefined &&
      head.sizeBytes !== null &&
      input.sizeBytes !== head.sizeBytes
    ) {
      throw new AppException(
        ERROR_CODES.VALIDATION_FAILED,
        'Uploaded object size does not match sizeBytes.',
        422,
        { details: { fields: { sizeBytes: ['Does not match the uploaded object size.'] } } }
      );
    }

    const format = (row.format as DocumentFormat | null) ?? 'plain_text';
    if (format !== 'markdown' && format !== 'plain_text') {
      return this.markFailed(row, `Text extraction for ${format} is not implemented yet.`);
    }

    const bytes = await this.readObject(row.storageKey);
    if (input?.checksumSha256) {
      const digest = createHash('sha256').update(bytes).digest('hex');
      if (digest.toLowerCase() !== input.checksumSha256.toLowerCase()) {
        throw new AppException(
          ERROR_CODES.VALIDATION_FAILED,
          'Uploaded object checksum does not match checksumSha256.',
          422,
          { details: { fields: { checksumSha256: ['Checksum does not match.'] } } }
        );
      }
    }

    let content: string;
    try {
      content = this.extractor.extract(format, bytes);
    } catch (error) {
      const reason =
        error instanceof DocumentExtractionError
          ? error.message
          : 'Text extraction failed for this document.';
      return this.markFailed(row, reason);
    }

    return this.triggerIndexing(row, userId, content, meta);
  }

  async reindex(userId: string, documentId: string, meta: DocumentRequestMeta): Promise<Document> {
    const row = await this.findDocumentOrThrow(userId, documentId, 'EDITOR');
    if (row.status === 'PENDING' || row.status === 'PROCESSING') {
      throw new AppException(
        ERROR_CODES.CONFLICT,
        'The document is not ready for re-indexing.',
        409
      );
    }
    if (!row.storageKey) {
      throw new AppException(
        ERROR_CODES.CONFLICT,
        'The document does not have a stored object.',
        409
      );
    }

    let content = row.content;
    const format = (row.format as DocumentFormat | null) ?? 'plain_text';
    if (content === null) {
      if (format !== 'markdown' && format !== 'plain_text') {
        return this.markFailed(row, `Text extraction for ${format} is not implemented yet.`);
      }
      const head = await this.headObject(row.storageKey);
      if (!head) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'Stored object was not found in object storage.',
          409
        );
      }
      const bytes = await this.readObject(row.storageKey);
      try {
        content = this.extractor.extract(format, bytes);
      } catch (error) {
        const reason =
          error instanceof DocumentExtractionError
            ? error.message
            : 'Text extraction failed for this document.';
        return this.markFailed(row, reason);
      }
    }

    return this.triggerIndexing(row, userId, content, meta);
  }

  async remove(userId: string, documentId: string): Promise<void> {
    const row = await this.findDocumentOrThrow(userId, documentId, 'EDITOR');
    if (row.storageKey) {
      await this.storage.deleteObject(row.storageKey).catch((error: unknown) => {
        console.error(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            level: 'error',
            service: 'api',
            message: 'Failed to delete document object from storage',
            documentId,
            error: error instanceof Error ? error.message : String(error),
          })
        );
      });
    }
    await this.prisma.document.delete({ where: { id: row.id } });
  }
}
