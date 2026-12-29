import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ERROR_CODES, type User } from '@studyflow/contracts';
import { AppException } from '../common/app-exception';
import { generateId } from '../common/ids';
import { toPublicUser } from '../common/mappers';
import { InjectAppConfig, type AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from './password.service';
import { generateSessionToken, hashSessionToken } from './session.util';

export interface IssuedSession {
  user: User;
  token: string;
  expiresAt: Date;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    @InjectAppConfig() private readonly config: AppConfig
  ) {}

  private createSession(): { token: string; tokenHash: string; expiresAt: Date; id: string } {
    const token = generateSessionToken();
    return {
      id: generateId('ses'),
      token,
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(Date.now() + this.config.session.ttlMs),
    };
  }

  async register(input: {
    email: string;
    password: string;
    displayName: string;
  }): Promise<IssuedSession> {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new AppException(
        ERROR_CODES.CONFLICT,
        'An account with this email already exists.',
        409
      );
    }

    const passwordHash = await this.passwords.hash(input.password);
    const session = this.createSession();

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            id: generateId('usr'),
            email: input.email,
            passwordHash,
            displayName: input.displayName,
          },
        });
        await tx.session.create({
          data: {
            id: session.id,
            userId: created.id,
            tokenHash: session.tokenHash,
            expiresAt: session.expiresAt,
          },
        });
        return created;
      });
      return { user: toPublicUser(user), token: session.token, expiresAt: session.expiresAt };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'An account with this email already exists.',
          409
        );
      }
      throw error;
    }
  }

  async login(input: { email: string; password: string }): Promise<IssuedSession> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    const valid = user ? await this.passwords.verify(input.password, user.passwordHash) : false;
    if (!user || !valid) {
      throw new AppException(ERROR_CODES.UNAUTHENTICATED, 'Invalid email or password.', 401);
    }

    const session = this.createSession();
    await this.prisma.session.create({
      data: {
        id: session.id,
        userId: user.id,
        tokenHash: session.tokenHash,
        expiresAt: session.expiresAt,
      },
    });
    return { user: toPublicUser(user), token: session.token, expiresAt: session.expiresAt };
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.prisma.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  }

  async me(userId: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppException(
        ERROR_CODES.UNAUTHENTICATED,
        'Your session is no longer valid. Sign in again.',
        401
      );
    }
    return toPublicUser(user);
  }
}
