import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, MinLength, Min } from 'class-validator';
import type { UpdateNoteRequest } from '@studyflow/contracts';

export class UpdateNoteDto implements UpdateNoteRequest {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1, { message: 'title must not be empty' })
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500000)
  content?: string;

  @IsOptional()
  @IsString()
  collectionId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;
}
