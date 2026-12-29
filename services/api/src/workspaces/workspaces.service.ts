import { Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  type UpdateWorkspaceRequest,
  type Workspace,
  type WorkspaceMember,
  type WorkspaceRole,
} from '@studyflow/contracts';
import { AppException } from '../common/app-exception';
import { generateId } from '../common/ids';
import { toPublicUser } from '../common/mappers';
import { PrismaService } from '../prisma/prisma.service';

export const ROLE_RANK: Record<WorkspaceRole, number> = {
  VIEWER: 1,
  EDITOR: 2,
  ADMIN: 3,
  OWNER: 4,
};

interface WorkspaceRow {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function toWorkspace(row: WorkspaceRow, role: WorkspaceRole): Workspace {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    role,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class WorkspacesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ensures the user belongs to the workspace with at least `minRole`.
   * Unknown workspaces yield 404; non-members yield 403.
   */
  async requireMembership(
    workspaceId: string,
    userId: string,
    minRole: WorkspaceRole = 'VIEWER'
  ): Promise<WorkspaceRole> {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: {
        id: true,
        members: { where: { userId }, select: { role: true } },
      },
    });
    if (!workspace) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Workspace not found.', 404);
    }
    const membership = workspace.members[0];
    if (!membership) {
      throw new AppException(
        ERROR_CODES.FORBIDDEN,
        'You do not have access to this workspace.',
        403
      );
    }
    if (ROLE_RANK[membership.role] < ROLE_RANK[minRole]) {
      throw new AppException(ERROR_CODES.FORBIDDEN, 'Your role does not allow this action.', 403);
    }
    return membership.role;
  }

  async list(userId: string): Promise<Workspace[]> {
    const rows = await this.prisma.workspace.findMany({
      where: { members: { some: { userId } } },
      include: { members: { where: { userId }, select: { role: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map((row) => toWorkspace(row, row.members[0]?.role ?? 'VIEWER'));
  }

  async create(
    userId: string,
    input: { name: string; description?: string | null }
  ): Promise<Workspace> {
    const row = await this.prisma.workspace.create({
      data: {
        id: generateId('ws'),
        name: input.name,
        description: input.description ?? null,
        createdById: userId,
        members: {
          create: { id: generateId('mem'), userId, role: 'OWNER' },
        },
      },
    });
    return toWorkspace(row, 'OWNER');
  }

  async get(userId: string, workspaceId: string): Promise<Workspace> {
    const role = await this.requireMembership(workspaceId, userId, 'VIEWER');
    const row = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Workspace not found.', 404);
    }
    return toWorkspace(row, role);
  }

  async update(
    userId: string,
    workspaceId: string,
    input: UpdateWorkspaceRequest
  ): Promise<Workspace> {
    const role = await this.requireMembership(workspaceId, userId, 'ADMIN');
    const row = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { name: input.name, description: input.description },
    });
    return toWorkspace(row, role);
  }

  async remove(userId: string, workspaceId: string): Promise<void> {
    await this.requireMembership(workspaceId, userId, 'OWNER');
    await this.prisma.workspace.delete({ where: { id: workspaceId } });
  }

  async members(userId: string, workspaceId: string): Promise<WorkspaceMember[]> {
    await this.requireMembership(workspaceId, userId, 'VIEWER');
    const rows = await this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: { user: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      role: row.role,
      user: toPublicUser(row.user),
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
