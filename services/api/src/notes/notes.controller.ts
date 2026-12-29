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
import type { Note, NoteListResult } from '@studyflow/contracts';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { resolvePagination } from '../common/dto/pagination-query.dto';
import { CreateNoteDto } from './dto/create-note.dto';
import { ListNotesQueryDto } from './dto/list-notes-query.dto';
import { UpdateNoteDto } from './dto/update-note.dto';
import { NotesService } from './notes.service';

@Controller('workspaces/:workspaceId/notes')
@UseGuards(AuthGuard)
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Query() query: ListNotesQueryDto
  ): Promise<NoteListResult> {
    return this.notes.list(user.id, workspaceId, {
      collectionId: query.collectionId || undefined,
      q: query.q || undefined,
      sort: query.sort ?? 'updated_desc',
      ...resolvePagination(query),
    });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Body() dto: CreateNoteDto
  ): Promise<Note> {
    return this.notes.create(user.id, workspaceId, dto);
  }

  @Get(':noteId')
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Param('noteId') noteId: string
  ): Promise<Note> {
    return this.notes.get(user.id, workspaceId, noteId);
  }

  @Patch(':noteId')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Param('noteId') noteId: string,
    @Body() dto: UpdateNoteDto
  ): Promise<Note> {
    return this.notes.update(user.id, workspaceId, noteId, dto);
  }

  @Delete(':noteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Param('noteId') noteId: string
  ): Promise<void> {
    await this.notes.remove(user.id, workspaceId, noteId);
  }
}
