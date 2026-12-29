import { Injectable } from '@nestjs/common';
import { ERROR_CODES, type Collection, type UpdateCollectionRequest } from '@studyflow/contracts';
import { AppException } from '../common/app-exception';
import { generateId } from '../common/ids';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

interface CollectionRow {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function toCollection(row: CollectionRow): Collection {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class CollectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService
  ) {}

  async list(userId: string, workspaceId: string): Promise<Collection[]> {
    await this.workspaces.requireMembership(workspaceId, userId, 'VIEWER');
    const rows = await this.prisma.collection.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toCollection);
  }

  async create(
    userId: string,
    workspaceId: string,
    input: { name: string; description?: string | null }
  ): Promise<Collection> {
    await this.workspaces.requireMembership(workspaceId, userId, 'EDITOR');
    const row = await this.prisma.collection.create({
      data: {
        id: generateId('col'),
        workspaceId,
        name: input.name,
        description: input.description ?? null,
      },
    });
    return toCollection(row);
  }

  async update(
    userId: string,
    workspaceId: string,
    collectionId: string,
    input: UpdateCollectionRequest
  ): Promise<Collection> {
    await this.workspaces.requireMembership(workspaceId, userId, 'EDITOR');
    await this.requireCollection(workspaceId, collectionId);
    const row = await this.prisma.collection.update({
      where: { id: collectionId },
      data: { name: input.name, description: input.description },
    });
    return toCollection(row);
  }

  async remove(userId: string, workspaceId: string, collectionId: string): Promise<void> {
    await this.workspaces.requireMembership(workspaceId, userId, 'EDITOR');
    await this.requireCollection(workspaceId, collectionId);
    await this.prisma.collection.delete({ where: { id: collectionId } });
  }

  private async requireCollection(workspaceId: string, collectionId: string): Promise<void> {
    const row = await this.prisma.collection.findUnique({
      where: { id: collectionId },
      select: { workspaceId: true },
    });
    if (!row || row.workspaceId !== workspaceId) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Collection not found.', 404);
    }
  }
}
