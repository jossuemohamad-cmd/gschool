import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService, type UserSessionDto } from './auth.service';
import {
  type AuthenticatedUserPayload,
  CurrentUser,
  type RequestWithAuth,
} from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { LoginDto } from './dto/login.dto';
import { EnableTwoFactorDto, VerifyTwoFactorDto } from './dto/verify-2fa.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ requiresTwoFactor: boolean; tempToken?: string; session?: UserSessionDto }> {
    const result = await this.authService.login(
      dto.email,
      dto.password,
      dto.totpCode,
      dto.organizationCode,
    );
    if (result.requiresTwoFactor) {
      return {
        requiresTwoFactor: true,
        tempToken: result.tempToken,
      };
    }

    this.setAuthCookies(res, result.accessToken!, result.refreshToken!);
    return {
      requiresTwoFactor: false,
      session: result.session,
    };
  }

  @Public()
  @Post('verify-2fa')
  @HttpCode(200)
  async verifyTwoFactor(
    @Body() dto: VerifyTwoFactorDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ session: UserSessionDto }> {
    const result = await this.authService.verifyTwoFactor(dto.tempToken, dto.code);
    this.setAuthCookies(res, result.accessToken!, result.refreshToken!);
    return { session: result.session! };
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ session: UserSessionDto }> {
    const refreshToken = (req.cookies as Record<string, string | undefined> | undefined)
      ?.refresh_token;
    const result = await this.authService.refresh(refreshToken ?? '');
    this.setAuthCookies(res, result.accessToken!, result.refreshToken!);
    return { session: result.session! };
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response): { ok: boolean } {
    res.clearCookie('access_token', { path: '/' });
    res.clearCookie('refresh_token', { path: '/' });
    return { ok: true };
  }

  @Get('me')
  async me(
    @CurrentUser() user: AuthenticatedUserPayload,
    @Req() req: RequestWithAuth,
  ): Promise<UserSessionDto> {
    return this.authService.getSession(user.sub, req.organizationId);
  }

  @Post('2fa/setup')
  async setupTwoFactor(
    @CurrentUser() user: AuthenticatedUserPayload,
  ): Promise<{ secret: string; otpauthUrl: string }> {
    return this.authService.setupTwoFactor(user.sub);
  }

  @Post('2fa/enable')
  async enableTwoFactor(
    @CurrentUser() user: AuthenticatedUserPayload,
    @Body() dto: EnableTwoFactorDto,
  ): Promise<{ enabled: boolean }> {
    return this.authService.enableTwoFactor(user.sub, dto.code);
  }

  private setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
    const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
    res.cookie('access_token', accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge: 2 * 60 * 60 * 1000,
    });
    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }
}
