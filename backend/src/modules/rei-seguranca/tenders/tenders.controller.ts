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
import { Prisma, ReiTenderPlatform, ReiTenderStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsNotEmpty, IsNumberString, IsOptional, IsString } from 'class-validator';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { PrismaService } from '../../../prisma/prisma.service';

export class CreateReiTenderDto {
  @IsString({ message: 'O título do concurso é obrigatório.' })
  @IsNotEmpty({ message: 'O título do concurso é obrigatório.' })
  title!: string;

  @IsString({ message: 'A entidade adjudicante é obrigatória.' })
  @IsNotEmpty({ message: 'A entidade adjudicante é obrigatória.' })
  entityName!: string;

  @IsEnum(ReiTenderPlatform, { message: 'Plataforma inválida (UFSA ou FORA_UFSA).' })
  platform!: ReiTenderPlatform;

  @IsDateString({}, { message: 'Prazo de submissão inválido.' })
  submissionDeadline!: string;

  @IsNumberString({}, { message: 'Valor estimado inválido.' })
  estimatedValue!: string;

  @IsOptional()
  @IsEnum(ReiTenderStatus, { message: 'Estado do concurso inválido.' })
  status?: ReiTenderStatus;
}

export class UpdateReiTenderStatusDto {
  @IsEnum(ReiTenderStatus, { message: 'Estado do concurso inválido.' })
  status!: ReiTenderStatus;
}

@Injectable()
export class ReiTendersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string, platform?: ReiTenderPlatform) {
    return this.prisma.reiTender.findMany({
      where: { organizationId, platform: platform ?? undefined },
      orderBy: { submissionDeadline: 'asc' },
    });
  }

  async create(organizationId: string, dto: CreateReiTenderDto) {
    return this.prisma.reiTender.create({
      data: {
        organizationId,
        title: dto.title.trim(),
        entityName: dto.entityName.trim(),
        platform: dto.platform,
        submissionDeadline: new Date(dto.submissionDeadline),
        estimatedValue: new Prisma.Decimal(dto.estimatedValue),
        status: dto.status ?? ReiTenderStatus.EM_PREPARACAO,
      },
    });
  }

  async updateStatus(organizationId: string, id: string, status: ReiTenderStatus) {
    const existing = await this.prisma.reiTender.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Concurso não encontrado.');

    return this.prisma.reiTender.update({
      where: { id: existing.id },
      data: { status },
    });
  }
}

@Controller('rei/tenders')
export class ReiTendersController {
  constructor(private readonly tendersService: ReiTendersService) {}

  @Get()
  findAll(
    @CurrentOrg() organizationId: string,
    @Query('platform') platform?: ReiTenderPlatform,
  ) {
    return this.tendersService.findAll(organizationId, platform);
  }

  @Post()
  @Roles('DIR_COMERCIAL', 'DIR_ADMINISTRATIVA')
  @Auditable('ReiTender')
  create(@CurrentOrg() organizationId: string, @Body() dto: CreateReiTenderDto) {
    return this.tendersService.create(organizationId, dto);
  }

  @Patch(':id/status')
  @Roles('DIR_COMERCIAL', 'DIR_ADMINISTRATIVA')
  @Auditable('ReiTender')
  updateStatus(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateReiTenderStatusDto,
  ) {
    return this.tendersService.updateStatus(organizationId, id, dto.status);
  }
}
