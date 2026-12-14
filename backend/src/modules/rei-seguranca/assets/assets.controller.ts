import {
  Body,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ReiAssetCategory, ReiAssetCondition } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { PrismaService } from '../../../prisma/prisma.service';

export class CreateReiAssetDto {
  @IsEnum(ReiAssetCategory, { message: 'Categoria de património inválida.' })
  category!: ReiAssetCategory;

  @IsString({ message: 'O código do bem é obrigatório.' })
  @IsNotEmpty({ message: 'O código do bem é obrigatório.' })
  code!: string;

  @IsString({ message: 'A descrição é obrigatória.' })
  @IsNotEmpty({ message: 'A descrição é obrigatória.' })
  description!: string;

  @IsString({ message: 'A delegação é obrigatória.' })
  @IsNotEmpty({ message: 'A delegação é obrigatória.' })
  branchId!: string;

  @IsOptional()
  @IsString({ message: 'ID de funcionário inválido.' })
  assignedEmployeeId?: string;

  @IsOptional()
  @IsString({ message: 'ID de posto inválido.' })
  assignedPostId?: string;

  @IsOptional()
  @IsEnum(ReiAssetCondition, { message: 'Estado de conservação inválido.' })
  condition?: ReiAssetCondition;
}

export class UpdateReiAssetDto {
  @IsOptional()
  @IsString({ message: 'ID de funcionário inválido.' })
  assignedEmployeeId?: string | null;

  @IsOptional()
  @IsString({ message: 'ID de posto inválido.' })
  assignedPostId?: string | null;

  @IsOptional()
  @IsEnum(ReiAssetCondition, { message: 'Estado de conservação inválido.' })
  condition?: ReiAssetCondition;
}

@Injectable()
export class ReiAssetsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    organizationId: string,
    filters: { category?: ReiAssetCategory; branchId?: string },
  ) {
    return this.prisma.reiAsset.findMany({
      where: {
        organizationId,
        category: filters.category ?? undefined,
        branchId: filters.branchId ?? undefined,
      },
      orderBy: { code: 'asc' },
      include: {
        branch: true,
        assignedEmployee: { select: { id: true, employeeCode: true, fullName: true } },
        assignedPost: { select: { id: true, name: true } },
      },
    });
  }

  async create(organizationId: string, dto: CreateReiAssetDto) {
    const branch = await this.prisma.reiBranch.findFirst({
      where: { id: dto.branchId, organizationId },
    });
    if (!branch) throw new NotFoundException('Delegação não encontrada.');

    if (dto.assignedEmployeeId) {
      const emp = await this.prisma.reiEmployee.findFirst({
        where: { id: dto.assignedEmployeeId, organizationId },
      });
      if (!emp) throw new NotFoundException('Funcionário não encontrado nesta instituição.');
    }
    if (dto.assignedPostId) {
      const post = await this.prisma.reiSecurityPost.findFirst({
        where: { id: dto.assignedPostId, organizationId },
      });
      if (!post) throw new NotFoundException('Posto de segurança não encontrado nesta instituição.');
    }

    return this.prisma.reiAsset.create({
      data: {
        organizationId,
        category: dto.category,
        code: dto.code.trim().toUpperCase(),
        description: dto.description.trim(),
        branchId: branch.id,
        assignedEmployeeId: dto.assignedEmployeeId || null,
        assignedPostId: dto.assignedPostId || null,
        condition: dto.condition ?? ReiAssetCondition.BOM,
      },
      include: { branch: true },
    });
  }

  async update(organizationId: string, id: string, dto: UpdateReiAssetDto) {
    const existing = await this.prisma.reiAsset.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Bem patrimonial não encontrado.');

    if (dto.assignedEmployeeId) {
      const emp = await this.prisma.reiEmployee.findFirst({
        where: { id: dto.assignedEmployeeId, organizationId },
      });
      if (!emp) throw new NotFoundException('Funcionário não encontrado nesta instituição.');
    }
    if (dto.assignedPostId) {
      const post = await this.prisma.reiSecurityPost.findFirst({
        where: { id: dto.assignedPostId, organizationId },
      });
      if (!post) throw new NotFoundException('Posto de segurança não encontrado nesta instituição.');
    }

    return this.prisma.reiAsset.update({
      where: { id: existing.id },
      data: {
        assignedEmployeeId:
          dto.assignedEmployeeId !== undefined ? dto.assignedEmployeeId : undefined,
        assignedPostId:
          dto.assignedPostId !== undefined ? dto.assignedPostId : undefined,
        condition: dto.condition,
      },
    });
  }
}

@Controller('rei/assets')
export class ReiAssetsController {
  constructor(private readonly assetsService: ReiAssetsService) {}

  @Get()
  findAll(
    @CurrentOrg() organizationId: string,
    @Query('category') category?: ReiAssetCategory,
    @Query('branchId') branchId?: string,
  ) {
    return this.assetsService.findAll(organizationId, { category, branchId });
  }

  @Post()
  @Roles('DIR_ADMINISTRATIVA', 'DIR_OPERACIONAL')
  @Auditable('ReiAsset')
  create(@CurrentOrg() organizationId: string, @Body() dto: CreateReiAssetDto) {
    return this.assetsService.create(organizationId, dto);
  }

  @Patch(':id')
  @Roles('DIR_ADMINISTRATIVA', 'DIR_OPERACIONAL')
  @Auditable('ReiAsset')
  update(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateReiAssetDto,
  ) {
    return this.assetsService.update(organizationId, id, dto);
  }
}
