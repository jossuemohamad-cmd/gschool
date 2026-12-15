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
  Query,
  UseGuards,
} from '@nestjs/common';
import { OrganizationCode } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { Auditable } from '../audit/audit.interceptor';
import {
  type AuthenticatedUserPayload,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { CurrentOrg } from '../organizations/decorators/current-org.decorator';
import { HoldingAdminGuard } from '../organizations/guards/holding-admin.guard';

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
  @IsEnum(OrganizationCode, { message: 'Instituição inválida (WAMIR ou REI_SEGURANCA).' })
  organizationCode?: OrganizationCode;

  @IsOptional()
  @IsString({ message: 'ID de delegação inválido.' })
  branchId?: string;

  @IsOptional()
  @IsArray({ message: 'As permissões devem ser uma lista de códigos.' })
  @IsString({ each: true, message: 'Cada permissão deve ser texto.' })
  permissions?: string[];
}

export class UpdateUserStatusDto {
  @IsBoolean({ message: 'O estado active deve ser booleano.' })
  active!: boolean;
}

export class UpdateUserRoleDto {
  @IsString({ message: 'O código de perfil (roleCode) é obrigatório.' })
  @IsNotEmpty({ message: 'O código de perfil (roleCode) é obrigatório.' })
  roleCode!: string;

  @IsOptional()
  @IsString({ message: 'ID de delegação inválido.' })
  branchId?: string | null;

  @IsOptional()
  @IsEnum(OrganizationCode, { message: 'Instituição inválida.' })
  organizationCode?: OrganizationCode;

  @IsOptional()
  @IsArray({ message: 'As permissões devem ser uma lista de códigos.' })
  @IsString({ each: true, message: 'Cada permissão deve ser texto.' })
  permissions?: string[];
}

export class ResetUserPasswordDto {
  @IsString({ message: 'A nova palavra-passe é obrigatória.' })
  @MinLength(8, { message: 'A nova palavra-passe deve ter pelo menos 8 caracteres.' })
  newPassword!: string;
}

@Injectable()
export class UsersRbacService {
  constructor(private readonly prisma: PrismaService) {}

  private ensureHoldingAdmin(actor: AuthenticatedUserPayload): void {
    if (!actor.isHoldingAdmin) {
      throw new ForbiddenException(
        'Apenas o Administrador Único Holding pode cadastrar, atribuir perfis ou restringir utilizadores.',
      );
    }
  }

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
        organization: { select: { id: true, code: true, name: true } },
      },
      orderBy: { user: { createdAt: 'desc' } },
    });

    return roles.map((r) => ({
      id: r.user.id,
      membershipId: r.id,
      name: r.user.name,
      email: r.user.email,
      isHoldingAdmin: r.user.isHoldingAdmin,
      twoFactorEnabled: r.user.twoFactorEnabled,
      active: r.user.active,
      roleCode: r.roleCode,
      branchId: r.branchId,
      organizationId: r.organizationId,
      organizationCode: r.organization.code,
      organizationName: r.organization.name,
      createdAt: r.user.createdAt,
    }));
  }

  async listAllGlobal(actor: AuthenticatedUserPayload, organizationCode?: OrganizationCode) {
    this.ensureHoldingAdmin(actor);

    const [roles, branches] = await Promise.all([
      this.prisma.userOrganizationRole.findMany({
        where: organizationCode ? { organization: { code: organizationCode } } : undefined,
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
          organization: { select: { id: true, code: true, name: true } },
        },
        orderBy: [{ organization: { code: 'asc' } }, { user: { createdAt: 'desc' } }],
      }),
      this.prisma.reiBranch.findMany({
        select: { id: true, name: true, province: true },
      }),
    ]);

    const branchMap = new Map(branches.map((b) => [b.id, `${b.province} — ${b.name}`]));

    return roles.map((r) => ({
      id: r.user.id,
      membershipId: r.id,
      name: r.user.name,
      email: r.user.email,
      isHoldingAdmin: r.user.isHoldingAdmin,
      twoFactorEnabled: r.user.twoFactorEnabled,
      active: r.user.active,
      roleCode: r.roleCode,
      branchId: r.branchId,
      branchLabel: r.branchId ? (branchMap.get(r.branchId) ?? null) : null,
      permissions: Array.isArray(r.permissions) ? (r.permissions as string[]) : null,
      organizationId: r.organizationId,
      organizationCode: r.organization.code,
      organizationName: r.organization.name,
      createdAt: r.user.createdAt,
    }));
  }

  async listReiBranchesGlobal(actor: AuthenticatedUserPayload) {
    this.ensureHoldingAdmin(actor);
    return this.prisma.reiBranch.findMany({
      orderBy: [{ province: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, province: true },
    });
  }

  async createForOrganization(
    activeOrganizationId: string,
    actor: AuthenticatedUserPayload,
    dto: CreateOrganizationUserDto,
  ) {
    this.ensureHoldingAdmin(actor);

    let targetOrgId = activeOrganizationId;
    if (dto.organizationCode) {
      const org = await this.prisma.organization.findUnique({
        where: { code: dto.organizationCode },
      });
      if (!org) {
        throw new NotFoundException('Instituição seleccionada não encontrada.');
      }
      targetOrgId = org.id;
    }

    const normalizedEmail = dto.email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existing) {
      throw new ConflictException('Já existe um utilizador registado com este e-mail.');
    }

    if (dto.branchId) {
      const branch = await this.prisma.reiBranch.findFirst({
        where: { id: dto.branchId, organizationId: targetOrgId },
      });
      if (!branch) {
        throw new BadRequestException('Delegação inválida para esta instituição.');
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const { createdUser, role } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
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

      const createdRole = await tx.userOrganizationRole.create({
        data: {
          userId: user.id,
          organizationId: targetOrgId,
          roleCode: dto.roleCode.trim().toUpperCase(),
          branchId: dto.branchId || null,
          permissions: dto.permissions
            ? (dto.permissions as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      });

      return { createdUser: user, role: createdRole };
    });

    return {
      ...createdUser,
      roleCode: role.roleCode,
      branchId: role.branchId,
      permissions: Array.isArray(role.permissions) ? (role.permissions as string[]) : null,
      organizationId: targetOrgId,
    };
  }

  async updateUserRole(
    actor: AuthenticatedUserPayload,
    targetUserId: string,
    dto: UpdateUserRoleDto,
  ) {
    this.ensureHoldingAdmin(actor);

    const targetUser = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!targetUser) {
      throw new NotFoundException('Utilizador não encontrado.');
    }
    if (targetUser.isHoldingAdmin) {
      throw new BadRequestException('Não é permitido alterar o perfil do Administrador Único Holding.');
    }

    const membership = await this.prisma.userOrganizationRole.findFirst({
      where: {
        userId: targetUserId,
        ...(dto.organizationCode
          ? { organization: { code: dto.organizationCode } }
          : {}),
      },
    });
    if (!membership) {
      throw new NotFoundException('Vínculo de instituição não encontrado para este utilizador.');
    }

    if (dto.branchId) {
      const branch = await this.prisma.reiBranch.findFirst({
        where: { id: dto.branchId, organizationId: membership.organizationId },
      });
      if (!branch) {
        throw new BadRequestException('Delegação inválida para a instituição deste utilizador.');
      }
    }

    return this.prisma.userOrganizationRole.update({
      where: { id: membership.id },
      data: {
        roleCode: dto.roleCode.trim().toUpperCase(),
        branchId: dto.branchId === '' ? null : (dto.branchId ?? null),
        permissions:
          dto.permissions !== undefined
            ? (dto.permissions as Prisma.InputJsonValue)
            : undefined,
      },
    });
  }

  async setUserStatus(
    _organizationId: string,
    actor: AuthenticatedUserPayload,
    targetUserId: string,
    active: boolean,
  ) {
    this.ensureHoldingAdmin(actor);

    if (actor.sub === targetUserId && !active) {
      throw new BadRequestException('Não pode desactivar a sua própria conta.');
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!targetUser) {
      throw new NotFoundException('Utilizador não encontrado.');
    }
    if (targetUser.isHoldingAdmin && !active) {
      throw new BadRequestException('Não é permitido suspender o Administrador Único Holding.');
    }

    return this.prisma.user.update({
      where: { id: targetUserId },
      data: { active },
      select: { id: true, name: true, email: true, active: true },
    });
  }

  async resetUserPassword(
    actor: AuthenticatedUserPayload,
    targetUserId: string,
    newPassword: string,
  ) {
    this.ensureHoldingAdmin(actor);

    const targetUser = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!targetUser) {
      throw new NotFoundException('Utilizador não encontrado.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.user.update({
      where: { id: targetUserId },
      data: { passwordHash },
    });

    return { ok: true, id: targetUser.id, email: targetUser.email };
  }
}

@Controller('users')
@UseGuards(HoldingAdminGuard)
export class UsersRbacController {
  constructor(private readonly usersService: UsersRbacService) {}

  @Get()
  list(@CurrentOrg() organizationId: string) {
    return this.usersService.listByOrganization(organizationId);
  }

  @Get('all')
  listAll(
    @CurrentUser() actor: AuthenticatedUserPayload,
    @Query('organizationCode') organizationCode?: OrganizationCode,
  ) {
    return this.usersService.listAllGlobal(actor, organizationCode);
  }

  @Get('branches')
  listBranches(@CurrentUser() actor: AuthenticatedUserPayload) {
    return this.usersService.listReiBranchesGlobal(actor);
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

  @Patch(':id/role')
  @Auditable('UserOrganizationRole')
  updateRole(
    @CurrentUser() actor: AuthenticatedUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.usersService.updateUserRole(actor, id, dto);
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

  @Patch(':id/reset-password')
  @Auditable('User')
  resetPassword(
    @CurrentUser() actor: AuthenticatedUserPayload,
    @Param('id') id: string,
    @Body() dto: ResetUserPasswordDto,
  ) {
    return this.usersService.resetUserPassword(actor, id, dto.newPassword);
  }
}

@Module({
  controllers: [UsersRbacController],
  providers: [UsersRbacService, HoldingAdminGuard],
  exports: [HoldingAdminGuard],
})
export class UsersRbacModule {}
