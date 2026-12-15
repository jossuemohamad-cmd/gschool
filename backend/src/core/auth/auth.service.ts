import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUserPayload } from './decorators/current-user.decorator';

export interface LoginResult {
  requiresTwoFactor: boolean;
  tempToken?: string;
  accessToken?: string;
  refreshToken?: string;
  session?: UserSessionDto;
}

export interface UserSessionDto {
  id: string;
  name: string;
  email: string;
  isHoldingAdmin: boolean;
  twoFactorEnabled: boolean;
  activeOrganization: {
    id: string;
    code: string;
    name: string;
    nuit: string | null;
  };
  availableOrganizations: Array<{
    id: string;
    code: string;
    name: string;
    nuit: string | null;
  }>;
  roles: Array<{
    organizationId: string;
    roleCode: string;
    branchId: string | null;
    permissions: string[] | null;
  }>;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(
    email: string,
    password: string,
    totpCode?: string,
    organizationCode?: 'WAMIR' | 'REI_SEGURANCA',
  ): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: {
        organizationRoles: true,
      },
    });

    if (!user || !user.active) {
      throw new UnauthorizedException('Credenciais inválidas ou conta desactivada.');
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Credenciais inválidas ou conta desactivada.');
    }

    let selectedOrgId: string | undefined;
    if (organizationCode) {
      const targetOrg = await this.prisma.organization.findUnique({
        where: { code: organizationCode },
        select: { id: true, name: true },
      });
      if (!targetOrg) {
        throw new UnauthorizedException('Instituição seleccionada não encontrada.');
      }
      const hasOrgAccess =
        user.isHoldingAdmin ||
        user.organizationRoles.some((r) => r.organizationId === targetOrg.id);
      if (!hasOrgAccess) {
        throw new UnauthorizedException(
          `Estas credenciais não pertencem à instituição ${targetOrg.name}.`,
        );
      }
      selectedOrgId = targetOrg.id;
    }

    if (user.twoFactorEnabled) {
      if (!totpCode) {
        const tempToken = this.jwtService.sign(
          { sub: user.id, purpose: '2fa', activeOrgId: selectedOrgId },
          {
            secret: this.getAccessSecret(),
            expiresIn: '5m',
          },
        );
        return {
          requiresTwoFactor: true,
          tempToken,
        };
      }

      if (!user.twoFactorSecret || !authenticator.check(totpCode, user.twoFactorSecret)) {
        throw new UnauthorizedException('Código de autenticação de dois factores (2FA) inválido.');
      }
    }

    return this.issueTokensForUser(user.id, selectedOrgId);
  }

  async verifyTwoFactor(tempToken: string, code: string): Promise<LoginResult> {
    let decoded: { sub?: string; purpose?: string; activeOrgId?: string };
    try {
      decoded = this.jwtService.verify<{ sub?: string; purpose?: string; activeOrgId?: string }>(
        tempToken,
        {
          secret: this.getAccessSecret(),
        },
      );
    } catch {
      throw new UnauthorizedException('Token de verificação 2FA inválido ou expirado.');
    }

    if (decoded.purpose !== '2fa' || !decoded.sub) {
      throw new UnauthorizedException('Token de verificação 2FA inválido.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: decoded.sub },
    });

    if (!user || !user.active || !user.twoFactorEnabled || !user.twoFactorSecret) {
      throw new UnauthorizedException('Autenticação 2FA não configurada para este utilizador.');
    }

    const isValid = authenticator.check(code, user.twoFactorSecret);
    if (!isValid) {
      throw new UnauthorizedException('Código 2FA inválido.');
    }

    return this.issueTokensForUser(user.id, decoded.activeOrgId);
  }

  async refresh(refreshToken: string): Promise<LoginResult> {
    if (!refreshToken) {
      throw new UnauthorizedException('Token de actualização ausente.');
    }
    let decoded: { sub?: string; purpose?: string; activeOrgId?: string };
    try {
      decoded = this.jwtService.verify<{ sub?: string; purpose?: string; activeOrgId?: string }>(
        refreshToken,
        {
          secret: this.getRefreshSecret(),
        },
      );
    } catch {
      throw new UnauthorizedException('Sessão expirada. Inicie sessão novamente.');
    }

    if (decoded.purpose !== 'refresh' || !decoded.sub) {
      throw new UnauthorizedException('Token de actualização inválido.');
    }

    return this.issueTokensForUser(decoded.sub, decoded.activeOrgId);
  }

  async setupTwoFactor(userId: string): Promise<{ secret: string; otpauthUrl: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Utilizador não encontrado.');
    }

    const secret = authenticator.generateSecret();
    const appName = this.configService.get<string>('TWO_FACTOR_APP_NAME') ?? 'Plataforma Holding';
    const otpauthUrl = authenticator.keyuri(user.email, appName, secret);

    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorSecret: secret },
    });

    return { secret, otpauthUrl };
  }

  async enableTwoFactor(userId: string, code: string): Promise<{ enabled: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorSecret) {
      throw new BadRequestException('Configure primeiro a chave secreta 2FA.');
    }

    const isValid = authenticator.check(code, user.twoFactorSecret);
    if (!isValid) {
      throw new BadRequestException('Código 2FA inválido. Tente novamente.');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: true },
    });

    return { enabled: true };
  }

  async getSession(userId: string, activeOrganizationId?: string): Promise<UserSessionDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        organizationRoles: true,
      },
    });

    if (!user || !user.active) {
      throw new UnauthorizedException('Utilizador inactivo ou inexistente.');
    }

    const allOrgs = await this.prisma.organization.findMany({
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true, nuit: true },
    });

    const userOrgIds = new Set(user.organizationRoles.map((r) => r.organizationId));
    const availableOrganizations = user.isHoldingAdmin
      ? allOrgs
      : allOrgs.filter((org) => userOrgIds.has(org.id));

    if (availableOrganizations.length === 0) {
      throw new UnauthorizedException('Utilizador sem instituição associada.');
    }

    const activeOrganization =
      availableOrganizations.find((o) => o.id === activeOrganizationId) ??
      availableOrganizations[0];

    const scopedOrganizations = activeOrganizationId
      ? [activeOrganization]
      : availableOrganizations;

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      isHoldingAdmin: user.isHoldingAdmin,
      twoFactorEnabled: user.twoFactorEnabled,
      activeOrganization,
      availableOrganizations: scopedOrganizations,
      roles: user.organizationRoles
        .filter((r) => !activeOrganizationId || r.organizationId === activeOrganization.id)
        .map((r) => ({
          organizationId: r.organizationId,
          roleCode: r.roleCode,
          branchId: r.branchId,
          permissions: Array.isArray(r.permissions) ? (r.permissions as string[]) : null,
        })),
    };
  }

  private async issueTokensForUser(
    userId: string,
    activeOrgId?: string,
  ): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { organizationRoles: true },
    });

    if (!user || !user.active) {
      throw new UnauthorizedException('Utilizador inactivo ou inexistente.');
    }

    const organizationIds = Array.from(
      new Set(user.organizationRoles.map((r) => r.organizationId)),
    );

    const payload: AuthenticatedUserPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      isHoldingAdmin: user.isHoldingAdmin,
      organizationIds,
      activeOrgId,
    };

    const accessToken = this.jwtService.sign(payload, {
      secret: this.getAccessSecret(),
      expiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRES_IN') ?? '2h',
    });

    const refreshToken = this.jwtService.sign(
      { sub: user.id, purpose: 'refresh', activeOrgId },
      {
        secret: this.getRefreshSecret(),
        expiresIn: this.configService.get<string>('JWT_REFRESH_EXPIRES_IN') ?? '7d',
      },
    );

    const session = await this.getSession(user.id, activeOrgId);

    return {
      requiresTwoFactor: false,
      accessToken,
      refreshToken,
      session,
    };
  }

  private getAccessSecret(): string {
    return (
      this.configService.get<string>('JWT_ACCESS_SECRET') ?? 'dev-holding-access-secret-2026'
    );
  }

  private getRefreshSecret(): string {
    return (
      this.configService.get<string>('JWT_REFRESH_SECRET') ?? 'dev-holding-refresh-secret-2026'
    );
  }
}
