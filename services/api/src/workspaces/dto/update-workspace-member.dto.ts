import { IsIn } from 'class-validator';
import type { UpdateWorkspaceMemberRequest, WorkspaceRole } from '@studyflow/contracts';

export class UpdateWorkspaceMemberDto implements UpdateWorkspaceMemberRequest {
  @IsIn(['OWNER', 'ADMIN', 'EDITOR', 'VIEWER'], {
    message: 'role must be one of OWNER, ADMIN, EDITOR, VIEWER',
  })
  role!: WorkspaceRole;
}
