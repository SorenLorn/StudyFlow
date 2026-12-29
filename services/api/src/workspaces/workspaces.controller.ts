import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { Workspace, WorkspaceListResult, WorkspaceMember } from '@studyflow/contracts';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { resolvePagination } from '../common/dto/pagination-query.dto';
import { AddWorkspaceMemberDto } from './dto/add-workspace-member.dto';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { ListWorkspacesQueryDto } from './dto/list-workspaces-query.dto';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';
import { UpdateWorkspaceMemberDto } from './dto/update-workspace-member.dto';
import { WorkspacesService } from './workspaces.service';

@Controller('workspaces')
@UseGuards(AuthGuard)
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListWorkspacesQueryDto
  ): Promise<WorkspaceListResult> {
    return this.workspaces.list(user.id, {
      q: query.q || undefined,
      ...resolvePagination(query),
    });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateWorkspaceDto
  ): Promise<Workspace> {
    return this.workspaces.create(user.id, dto);
  }

  @Get(':workspaceId')
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string
  ): Promise<Workspace> {
    return this.workspaces.get(user.id, workspaceId);
  }

  @Patch(':workspaceId')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Body() dto: UpdateWorkspaceDto
  ): Promise<Workspace> {
    return this.workspaces.update(user.id, workspaceId, dto);
  }

  @Delete(':workspaceId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string
  ): Promise<void> {
    await this.workspaces.remove(user.id, workspaceId);
  }

  @Get(':workspaceId/members')
  members(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string
  ): Promise<WorkspaceMember[]> {
    return this.workspaces.members(user.id, workspaceId);
  }

  @Post(':workspaceId/members')
  @HttpCode(HttpStatus.CREATED)
  addMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Body() dto: AddWorkspaceMemberDto
  ): Promise<WorkspaceMember> {
    return this.workspaces.addMember(user.id, workspaceId, dto);
  }

  @Patch(':workspaceId/members/:memberId')
  updateMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateWorkspaceMemberDto
  ): Promise<WorkspaceMember> {
    return this.workspaces.updateMember(user.id, workspaceId, memberId, dto);
  }

  @Delete(':workspaceId/members/:memberId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Param('memberId') memberId: string
  ): Promise<void> {
    await this.workspaces.removeMember(user.id, workspaceId, memberId);
  }
}
