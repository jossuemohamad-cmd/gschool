import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { Auditable } from '../audit/audit.interceptor';
import {
  type AuthenticatedUserPayload,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { CurrentOrg } from '../organizations/decorators/current-org.decorator';
import { Roles } from '../organizations/guards/roles.guard';

export class CreateOrganizationUserDto {
  @IsString({ message: 'O nome completo é obrigatório.' })
  @IsNotEmpty({ message: 'O nome completo é obrigatório.' })
  name!: string;

  @IsEmail({}, { message: 'Introduza um endereço de e-mail válido.' })
  email!: string;

  @IsString({ message: 'A palavra-passe é obrigatória.' })
  @MinLength(8, { message: 'A palavra-passe deve ter pelo menos 8 caracteres.' })
  password!: string;

  @IsString({ message: 'O código de perfil (roleCode) é obrigatório.' })
  @IsNotEmpty({ message: 'O código de perfil (roleCode) é obrigatório.' })
  roleCode!: string;

  @IsOptional()
  @IsString({ message: 'ID de delegação inválido.' })
  branchId?: string;
}

export class UpdateUserStatusDto {
  @IsBoolean({ message: 'O estado active deve ser booleano.' })
  active!: boolean;
}

@Injectable()
export class UsersRbacService {
  constructor(private readonly prisma: PrismaService) {}

  async listByOrganization(organizationId: string) {
    const roles = await this.prisma.userOrganizationRole.findMany({
      where: { organizationId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            isHoldingAdmin: true,
            twoFactorEnabled: true,
            active: true,
            createdAt: true,
          },
        },
      },
      orderBy: { user: { createdAt: 'desc' } },
    });

    return roles.map((r) => ({
      id: r.user.id,
      name: r.user.name,
      email: r.user.email,
      isHoldingAdmin: r.user.isHoldingAdmin,
      twoFactorEnabled: r.user.twoFactorEnabled,
      active: r.user.active,
      roleCode: r.roleCode,
      branchId: r.branchId,
      createdAt: r.user.createdAt,
    }));
  }

  async createForOrganization(
    organizationId: string,
    actor: AuthenticatedUserPayload,
    dto: CreateOrganizationUserDto,
  ) {
    await this.ensureCanManageUsers(organizationId, actor);

    const normalizedEmail = dto.email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existing) {
      throw new ConflictException('Já existe um utilizador registado com este e-mail.');
    }

    if (dto.branchId) {
      const branch = await this.prisma.reiBranch.findFirst({
        where: { id: dto.branchId, organizationId },
      });
      if (!branch) {
        throw new BadRequestException('Delegação inválida para esta instituição.');
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const createdUser = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email: normalizedEmail,
        passwordHash,
        isHoldingAdmin: false,
        twoFactorEnabled: false,
        active: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        isHoldingAdmin: true,
        twoFactorEnabled: true,
        active: true,
        createdAt: true,
      },
    });

    const role = await this.prisma.userOrganizationRole.create({
      data: {
        userId: createdUser.id,
        organizationId,
        roleCode: dto.roleCode.trim().toUpperCase(),
        branchId: dto.branchId || null,
      },
    });

    return {
      ...createdUser,
      roleCode: role.roleCode,
      branchId: role.branchId,
    };
  }

  async setUserStatus(
    organizationId: string,
    actor: AuthenticatedUserPayload,
    targetUserId: string,
    active: boolean,
  ) {
    await this.ensureCanManageUsers(organizationId, actor);

    if (actor.sub === targetUserId && !active) {
      throw new BadRequestException('Não pode desactivar a sua própria conta.');
    }

    const membership = await this.prisma.userOrganizationRole.findFirst({
      where: { userId: targetUserId, organizationId },
    });
    if (!membership) {
      throw new NotFoundException('Utilizador não encontrado nesta instituição.');
    }

    return this.prisma.user.update({
      where: { id: targetUserId },
      data: { active },
      select: { id: true, name: true, email: true, active: true },
    });
  }

  private async ensureCanManageUsers(
    organizationId: string,
    actor: AuthenticatedUserPayload,
  ): Promise<void> {
    if (actor.isHoldingAdmin) {
      return;
    }

    const adminRole = await this.prisma.userOrganizationRole.findFirst({
      where: {
        userId: actor.sub,
        organizationId,
        roleCode: { in: ['DIRECTOR_EXECUTIVO', 'ADMIN_ESCOLA', 'DIR_ADMINISTRATIVA'] },
      },
    });

    if (!adminRole) {
      throw new ForbiddenException(
        'Apenas a Direcção Executiva ou Administradores podem gerir utilizadores.',
      );
    }
  }
}

@Controller('users')
export class UsersRbacController {
  constructor(private readonly usersService: UsersRbacService) {}

  @Get()
  @Roles('ADMIN_ESCOLA', 'DIRECTOR_ESCOLA', 'DIRECTOR_EXECUTIVO', 'DIR_ADMINISTRATIVA')
  list(@CurrentOrg() organizationId: string) {
    return this.usersService.listByOrganization(organizationId);
  }

  @Post()
  @Auditable('User')
  create(
    @CurrentOrg() organizationId: string,
    @CurrentUser() actor: AuthenticatedUserPayload,
    @Body() dto: CreateOrganizationUserDto,
  ) {
    return this.usersService.createForOrganization(organizationId, actor, dto);
  }

  @Patch(':id/status')
  @Auditable('User')
  updateStatus(
    @CurrentOrg() organizationId: string,
    @CurrentUser() actor: AuthenticatedUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.usersService.setUserStatus(organizationId, actor, id, dto.active);
  }
}

@Module({
  controllers: [UsersRbacController],
  providers: [UsersRbacService],
})
export class UsersRbacModule {}
