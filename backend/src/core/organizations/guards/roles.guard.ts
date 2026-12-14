import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../../prisma/prisma.service';
import type { RequestWithAuth } from '../../auth/decorators/current-user.decorator';

export const ROLES_KEY = 'requiredRoles';
export const Roles = (...roles: string[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const user = request.user;
    if (!user) {
      return false;
    }

    if (user.isHoldingAdmin) {
      return true;
    }

    if (!request.organizationId) {
      throw new ForbiddenException('Instituição activa não identificada.');
    }

    const matched = await this.prisma.userOrganizationRole.findFirst({
      where: {
        userId: user.sub,
        organizationId: request.organizationId,
        roleCode: { in: [...requiredRoles, 'DIRECTOR_EXECUTIVO'] },
      },
    });

    if (!matched) {
      throw new ForbiddenException(
        'Não tem permissão para executar esta operação com o seu perfil actual.',
      );
    }

    return true;
  }
}
