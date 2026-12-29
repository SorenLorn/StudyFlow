import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ERROR_CODES,
  type CreateNoteRequest,
  type Note,
  type NoteListResult,
  type NoteSort,
  type NoteSummary,
  type UpdateNoteRequest,
} from '@studyflow/contracts';
import { AppException } from '../common/app-exception';
import { generateId } from '../common/ids';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

interface NoteRow {
  id: string;
  workspaceId: string;
  collectionId: string | null;
  title: string;
  content: string;
  version: number;
  createdById: string;
  updatedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function toNoteSummary(row: NoteRow): NoteSummary {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    collectionId: row.collectionId,
    title: row.title,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toNote(row: NoteRow): Note {
  return {
    ...toNoteSummary(row),
    content: row.content,
    createdById: row.createdById,
    updatedById: row.updatedById,
  };
}

@Injectable()
export class NotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService
  ) {}

  async list(
    userId: string,
    workspaceId: string,
    query: {
      collectionId?: string;
      q?: string;
      sort: NoteSort;
      limit: number;
      offset: number;
    }
  ): Promise<NoteListResult> {
    await this.workspaces.requireMembership(workspaceId, userId, 'VIEWER');
    const where: Prisma.NoteWhereInput = {
      workspaceId,
      ...(query.collectionId ? { collectionId: query.collectionId } : {}),
      ...(query.q ? { title: { contains: query.q, mode: 'insensitive' } } : {}),
    };
    const orderBy: Prisma.NoteOrderByWithRelationInput =
      query.sort === 'updated_asc'
        ? { updatedAt: 'asc' }
        : query.sort === 'title_asc'
          ? { title: 'asc' }
          : { updatedAt: 'desc' };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.note.findMany({
        where,
        orderBy,
        skip: query.offset,
        take: query.limit,
      }),
      this.prisma.note.count({ where }),
    ]);
    return {
      items: rows.map(toNoteSummary),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async create(userId: string, workspaceId: string, input: CreateNoteRequest): Promise<Note> {
    await this.workspaces.requireMembership(workspaceId, userId, 'EDITOR');
    if (input.collectionId) {
      await this.assertCollectionInWorkspace(workspaceId, input.collectionId);
    }
    const row = await this.prisma.note.create({
      data: {
        id: generateId('note'),
        workspaceId,
        collectionId: input.collectionId ?? null,
        title: input.title,
        content: input.content ?? '',
        version: 1,
        createdById: userId,
      },
    });
    return toNote(row);
  }

  async get(userId: string, workspaceId: string, noteId: string): Promise<Note> {
    await this.workspaces.requireMembership(workspaceId, userId, 'VIEWER');
    const row = await this.prisma.note.findFirst({ where: { id: noteId, workspaceId } });
    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Note not found.', 404);
    }
    return toNote(row);
  }

  async update(
    userId: string,
    workspaceId: string,
    noteId: string,
    input: UpdateNoteRequest
  ): Promise<Note> {
    await this.workspaces.requireMembership(workspaceId, userId, 'EDITOR');
    const existing = await this.prisma.note.findFirst({ where: { id: noteId, workspaceId } });
    if (!existing) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Note not found.', 404);
    }
    if (input.collectionId) {
      await this.assertCollectionInWorkspace(workspaceId, input.collectionId);
    }
    if (input.version !== undefined && input.version !== existing.version) {
      throw this.versionConflict(existing.version, input.version);
    }

    const updated = await this.prisma.note.updateMany({
      where: { id: noteId, workspaceId, version: existing.version },
      data: {
        title: input.title,
        content: input.content,
        collectionId: input.collectionId,
        version: { increment: 1 },
        updatedById: userId,
        updatedAt: new Date(),
      },
    });
    if (updated.count === 0) {
      const latest = await this.prisma.note.findFirst({
        where: { id: noteId, workspaceId },
        select: { version: true },
      });
      if (!latest) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Note not found.', 404);
      }
      throw this.versionConflict(latest.version, input.version ?? existing.version);
    }

    const row = await this.prisma.note.findFirst({ where: { id: noteId, workspaceId } });
    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Note not found.', 404);
    }
    return toNote(row);
  }

  async remove(userId: string, workspaceId: string, noteId: string): Promise<void> {
    await this.workspaces.requireMembership(workspaceId, userId, 'EDITOR');
    const deleted = await this.prisma.note.deleteMany({ where: { id: noteId, workspaceId } });
    if (deleted.count === 0) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Note not found.', 404);
    }
  }

  private versionConflict(currentVersion: number, expectedVersion: number): AppException {
    return new AppException(
      ERROR_CODES.CONFLICT,
      'This note was changed elsewhere. Reload the latest version and try again.',
      409,
      { details: { currentVersion, expectedVersion } }
    );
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
}
