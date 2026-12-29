import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ERROR_CODES,
  type UpdateWorkspaceRequest,
  type Workspace,
  type WorkspaceListResult,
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

const LAST_OWNER_MESSAGE = 'A workspace must keep at least one owner.';

interface WorkspaceRow {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemberRow {
  id: string;
  role: WorkspaceRole;
  createdAt: Date;
  user: { id: string; email: string; displayName: string; createdAt: Date };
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

function toMember(row: MemberRow): WorkspaceMember {
  return {
    id: row.id,
    role: row.role,
    user: toPublicUser(row.user),
    createdAt: row.createdAt.toISOString(),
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

  async list(
    userId: string,
    query: { q?: string; limit: number; offset: number }
  ): Promise<WorkspaceListResult> {
    const where: Prisma.WorkspaceWhereInput = {
      members: { some: { userId } },
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.workspace.findMany({
        where,
        include: { members: { where: { userId }, select: { role: true } } },
        orderBy: { updatedAt: 'desc' },
        skip: query.offset,
        take: query.limit,
      }),
      this.prisma.workspace.count({ where }),
    ]);
    return {
      items: rows.map((row) => toWorkspace(row, row.members[0]?.role ?? 'VIEWER')),
      total,
      limit: query.limit,
      offset: query.offset,
    };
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
    return rows.map(toMember);
  }

  async addMember(
    actorId: string,
    workspaceId: string,
    input: { email: string; role: 'ADMIN' | 'EDITOR' | 'VIEWER' }
  ): Promise<WorkspaceMember> {
    const actorRole = await this.requireMembership(workspaceId, actorId, 'ADMIN');
    if (actorRole !== 'OWNER' && ROLE_RANK[input.role] >= ROLE_RANK[actorRole]) {
      throw new AppException(
        ERROR_CODES.FORBIDDEN,
        'Your role does not allow assigning this role.',
        403
      );
    }
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user) {
      throw new AppException(
        ERROR_CODES.VALIDATION_FAILED,
        'No account exists for this email address.',
        422,
        { details: { fields: { email: ['No account exists for this email address.'] } } }
      );
    }
    const existing = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: user.id } },
    });
    if (existing) {
      throw new AppException(
        ERROR_CODES.CONFLICT,
        'This user is already a member of the workspace.',
        409
      );
    }
    try {
      const row = await this.prisma.workspaceMember.create({
        data: { id: generateId('mem'), workspaceId, userId: user.id, role: input.role },
        include: { user: true },
      });
      return toMember(row);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'This user is already a member of the workspace.',
          409
        );
      }
      throw error;
    }
  }

  async updateMember(
    actorId: string,
    workspaceId: string,
    memberId: string,
    input: { role: WorkspaceRole }
  ): Promise<WorkspaceMember> {
    const actorRole = await this.requireMembership(workspaceId, actorId, 'ADMIN');
    const target = await this.prisma.workspaceMember.findUnique({ where: { id: memberId } });
    if (!target || target.workspaceId !== workspaceId) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Workspace member not found.', 404);
    }
    if (actorRole !== 'OWNER' && ROLE_RANK[target.role] >= ROLE_RANK[actorRole]) {
      throw new AppException(
        ERROR_CODES.FORBIDDEN,
        'Your role does not allow managing this member.',
        403
      );
    }
    if (actorRole !== 'OWNER' && ROLE_RANK[input.role] >= ROLE_RANK[actorRole]) {
      throw new AppException(
        ERROR_CODES.FORBIDDEN,
        'Your role does not allow assigning this role.',
        403
      );
    }
    if (target.role === input.role) {
      const row = await this.prisma.workspaceMember.findUnique({
        where: { id: memberId },
        include: { user: true },
      });
      if (!row) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Workspace member not found.', 404);
      }
      return toMember(row);
    }
    const row = await this.prisma.$transaction(async (tx) => {
      if (target.role === 'OWNER' && input.role !== 'OWNER') {
        const owners = await tx.workspaceMember.count({ where: { workspaceId, role: 'OWNER' } });
        if (owners <= 1) {
          throw new AppException(ERROR_CODES.CONFLICT, LAST_OWNER_MESSAGE, 409);
        }
      }
      return tx.workspaceMember.update({
        where: { id: memberId },
        data: { role: input.role },
        include: { user: true },
      });
    });
    return toMember(row);
  }

  async removeMember(actorId: string, workspaceId: string, memberId: string): Promise<void> {
    const actorRole = await this.requireMembership(workspaceId, actorId, 'VIEWER');
    const target = await this.prisma.workspaceMember.findUnique({ where: { id: memberId } });
    if (!target || target.workspaceId !== workspaceId) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Workspace member not found.', 404);
    }
    const isSelf = target.userId === actorId;
    if (!isSelf) {
      if (ROLE_RANK[actorRole] < ROLE_RANK.ADMIN) {
        throw new AppException(
          ERROR_CODES.FORBIDDEN,
          'Your role does not allow managing this member.',
          403
        );
      }
      if (actorRole !== 'OWNER' && ROLE_RANK[target.role] >= ROLE_RANK[actorRole]) {
        throw new AppException(
          ERROR_CODES.FORBIDDEN,
          'Your role does not allow managing this member.',
          403
        );
      }
    }
    await this.prisma.$transaction(async (tx) => {
      if (target.role === 'OWNER') {
        const owners = await tx.workspaceMember.count({ where: { workspaceId, role: 'OWNER' } });
        if (owners <= 1) {
          throw new AppException(ERROR_CODES.CONFLICT, LAST_OWNER_MESSAGE, 409);
        }
      }
      await tx.workspaceMember.delete({ where: { id: memberId } });
    });
  }
}
