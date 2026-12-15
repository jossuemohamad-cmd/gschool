import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OrganizationCode } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { RequestWithAuth } from '../../auth/decorators/current-user.decorator';
import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';

@Injectable()
export class OrganizationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException('Utilizador não autenticado.');
    }

    const headerOrgRaw = request.headers['x-organization-id'];
    const requestedHeader = Array.isArray(headerOrgRaw) ? headerOrgRaw[0] : headerOrgRaw;

    let resolvedOrg: { id: string; code?: OrganizationCode } | null = null;

    if (user.isHoldingAdmin) {
      if (requestedHeader) {
        const org = await this.resolveOrganization(requestedHeader);
        if (!org) {
          throw new ForbiddenException('Instituição solicitada não encontrada.');
        }
        resolvedOrg = org;
        request.organizationId = org.id;
      } else if (user.activeOrgId) {
        resolvedOrg = await this.resolveOrganization(user.activeOrgId);
        request.organizationId = user.activeOrgId;
      } else if (user.organizationIds.length > 0) {
        request.organizationId = user.organizationIds[0];
        resolvedOrg = await this.resolveOrganization(user.organizationIds[0]);
      } else {
        const defaultOrg = await this.prisma.organization.findFirst({
          orderBy: { code: 'asc' },
          select: { id: true, code: true },
        });
        if (!defaultOrg) {
          throw new ForbiddenException('Nenhuma instituição configurada no sistema.');
        }
        resolvedOrg = defaultOrg;
        request.organizationId = defaultOrg.id;
      }
    } else if (user.activeOrgId) {
      if (requestedHeader) {
        const headerOrg = await this.resolveOrganization(requestedHeader);
        if (!headerOrg || headerOrg.id !== user.activeOrgId) {
          throw new ForbiddenException(
            'Sessão isolada: não é permitido aceder a dados de outra instituição.',
          );
        }
      }
      resolvedOrg = await this.resolveOrganization(user.activeOrgId);
      request.organizationId = user.activeOrgId;
    } else {
      // Utilizador não-Holding: o organizationId é fixado pelas permissões do utilizador
      if (user.organizationIds.length === 0) {
        throw new ForbiddenException('Utilizador sem instituição atribuída.');
      }

      if (requestedHeader) {
        const requestedOrg = await this.resolveOrganization(requestedHeader);
        if (!requestedOrg || !user.organizationIds.includes(requestedOrg.id)) {
          throw new ForbiddenException(
            'Acesso negado: não tem permissão para aceder aos dados desta instituição.',
          );
        }
        resolvedOrg = requestedOrg;
        request.organizationId = requestedOrg.id;
      } else {
        request.organizationId = user.organizationIds[0];
        resolvedOrg = await this.resolveOrganization(user.organizationIds[0]);
      }
    }

    const routePath = (request.originalUrl ?? request.url ?? '').toLowerCase();
    if (resolvedOrg?.code) {
      if (
        (routePath.startsWith('/api/wamir') || routePath.startsWith('/wamir')) &&
        resolvedOrg.code !== OrganizationCode.WAMIR
      ) {
        throw new ForbiddenException(
          'Acesso negado: o módulo Wamir International School está isolado desta sessão.',
        );
      }
      if (
        (routePath.startsWith('/api/rei') || routePath.startsWith('/rei')) &&
        resolvedOrg.code !== OrganizationCode.REI_SEGURANCA
      ) {
        throw new ForbiddenException(
          'Acesso negado: o módulo Rei Segurança está isolado desta sessão.',
        );
      }
    }

    return true;
  }

  private async resolveOrganization(
    idOrCode: string,
  ): Promise<{ id: string; code?: OrganizationCode } | null> {
    const trimmed = idOrCode.trim();
    if (trimmed === OrganizationCode.WAMIR || trimmed === OrganizationCode.REI_SEGURANCA) {
      return this.prisma.organization.findUnique({
        where: { code: trimmed },
        select: { id: true, code: true },
      });
    }
    return this.prisma.organization.findUnique({
      where: { id: trimmed },
      select: { id: true, code: true },
    });
  }
}
