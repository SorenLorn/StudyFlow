import { IsInt, IsNotEmpty, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import type { CreateUploadSlotRequest } from '@studyflow/contracts';

export class CreateUploadSlotDto implements CreateUploadSlotRequest {
  @IsString()
  @IsNotEmpty()
  workspaceId!: string;

  @IsOptional()
  @IsString()
  collectionId?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  title?: string;

  @IsString()
  @Length(1, 255)
  filename!: string;

  @IsString()
  @IsNotEmpty()
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(52428800)
  sizeBytes!: number;
}
