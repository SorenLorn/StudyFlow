import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { AuthSession, User } from '@studyflow/contracts';
import type { Request, Response } from 'express';
import { InjectAppConfig, type AppConfig } from '../config/app-config';
import { AuthGuard } from './auth.guard';
import { AuthRateLimitGuard } from './auth-rate-limit.guard';
import { AuthService } from './auth.service';
import type { AuthenticatedUser } from './auth.types';
import { CurrentUser } from './current-user.decorator';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { extractSessionToken } from './session.util';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @InjectAppConfig() private readonly config: AppConfig
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AuthRateLimitGuard)
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) response: Response
  ): Promise<AuthSession> {
    const result = await this.auth.register(dto);
    this.issueCookie(response, result.token, result.expiresAt);
    return { user: result.user, token: result.token };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response
  ): Promise<AuthSession> {
    const result = await this.auth.login(dto);
    this.issueCookie(response, result.token, result.expiresAt);
    return { user: result.user, token: result.token };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<void> {
    const token = extractSessionToken(request, this.config.session.cookieName);
    await this.auth.logout(token);
    response.clearCookie(this.config.session.cookieName, this.cookieOptions());
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async me(@CurrentUser() user: AuthenticatedUser): Promise<User> {
    return this.auth.me(user.id);
  }

  private issueCookie(response: Response, token: string, expiresAt: Date): void {
    response.cookie(this.config.session.cookieName, token, {
      ...this.cookieOptions(),
      expires: expiresAt,
    });
  }

  private cookieOptions(): {
    httpOnly: boolean;
    sameSite: 'lax';
    secure: boolean;
    path: string;
  } {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.session.secure,
      path: '/',
    };
  }
}
