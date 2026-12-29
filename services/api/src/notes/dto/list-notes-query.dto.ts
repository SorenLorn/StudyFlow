import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { NoteSort } from '@studyflow/contracts';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class ListNotesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  collectionId?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsIn(['updated_desc', 'updated_asc', 'title_asc'], {
    message: 'sort must be one of updated_desc, updated_asc, title_asc',
  })
  sort?: NoteSort;
}
