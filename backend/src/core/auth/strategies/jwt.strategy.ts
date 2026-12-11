import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthenticatedUserPayload } from '../decorators/current-user.decorator';

function extractAccessTokenFromCookieOrHeader(req: Request): string | null {
  const cookieToken = (req.cookies as Record<string, string | undefined> | undefined)?.access_token;
  if (cookieToken) {
    return cookieToken;
  }
  return ExtractJwt.fromAuthHeaderAsBearerToken()(req);
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: extractAccessTokenFromCookieOrHeader,
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_ACCESS_SECRET') ?? 'dev-holding-access-secret-2026',
    });
  }

  validate(payload: AuthenticatedUserPayload): AuthenticatedUserPayload {
    if (!payload?.sub) {
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }
    return payload;
  }
}
