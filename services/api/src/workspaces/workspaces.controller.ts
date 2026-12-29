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
  UseGuards,
} from '@nestjs/common';
import type { Workspace, WorkspaceMember } from '@studyflow/contracts';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';
import { WorkspacesService } from './workspaces.service';

@Controller('workspaces')
@UseGuards(AuthGuard)
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser): Promise<Workspace[]> {
    return this.workspaces.list(user.id);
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
}
