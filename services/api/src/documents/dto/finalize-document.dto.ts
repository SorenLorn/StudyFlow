import { IsInt, IsOptional, Matches, Min } from 'class-validator';
import type { FinalizeDocumentRequest } from '@studyflow/contracts';

export class FinalizeDocumentDto implements FinalizeDocumentRequest {
  @IsOptional()
  @IsInt()
  @Min(1)
  sizeBytes?: number;

  @IsOptional()
  @Matches(/^[a-fA-F0-9]{64}$/)
  checksumSha256?: string;
}
