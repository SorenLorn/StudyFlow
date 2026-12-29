import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@studyflow/contracts';
import type { Request } from 'express';
import { AppException } from '../common/app-exception';
import { InjectAppConfig, type AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';
import { extractSessionToken, hashSessionToken } from './session.util';

/**
 * Authenticates requests via `Authorization: Bearer <token>` or the session
 * cookie, looks up the hashed token in the `sessions` table, and attaches the
 * authenticated user (plus session ID) to `request.user`.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    @InjectAppConfig() private readonly config: AppConfig
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = extractSessionToken(request, this.config.session.cookieName);
    if (!token) {
      throw new AppException(ERROR_CODES.UNAUTHENTICATED, 'Authentication required.', 401);
    }

    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      include: { user: true },
    });
    if (!session) {
      throw new AppException(ERROR_CODES.UNAUTHENTICATED, 'Authentication required.', 401);
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      await this.prisma.session.deleteMany({ where: { id: session.id } });
      throw new AppException(
        ERROR_CODES.UNAUTHENTICATED,
        'Your session has expired. Sign in again.',
        401
      );
    }

    request.user = {
      id: session.user.id,
      email: session.user.email,
      displayName: session.user.displayName,
      sessionId: session.id,
    };
    return true;
  }
}
