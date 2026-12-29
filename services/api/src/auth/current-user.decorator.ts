import { type ExecutionContext, createParamDecorator } from '@nestjs/common';
import { ERROR_CODES } from '@studyflow/contracts';
import type { Request } from 'express';
import { AppException } from '../common/app-exception';
import type { AuthenticatedUser } from './auth.types';

/** Injects the authenticated user attached by `AuthGuard`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.user) {
      throw new AppException(ERROR_CODES.UNAUTHENTICATED, 'Authentication required.', 401);
    }
    return request.user;
  }
);
