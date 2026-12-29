import { Transform } from 'class-transformer';
import { IsEmail, IsIn, MaxLength } from 'class-validator';
import type { AddWorkspaceMemberRequest } from '@studyflow/contracts';

export class AddWorkspaceMemberDto implements AddWorkspaceMemberRequest {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'email must be a valid email address' })
  @MaxLength(254)
  email!: string;

  @IsIn(['ADMIN', 'EDITOR', 'VIEWER'], { message: 'role must be one of ADMIN, EDITOR, VIEWER' })
  role!: 'ADMIN' | 'EDITOR' | 'VIEWER';
}
