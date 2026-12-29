import { IsIn, IsNotEmpty, IsString } from 'class-validator';
import type { ResolveApprovalRequest } from '@studyflow/contracts';

export class ResolveApprovalDto implements ResolveApprovalRequest {
  @IsString()
  @IsNotEmpty()
  approvalId!: string;

  @IsIn(['approve', 'deny'])
  decision!: 'approve' | 'deny';

  @IsString()
  @IsNotEmpty()
  scope!: string;
}
