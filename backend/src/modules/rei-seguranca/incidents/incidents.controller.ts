import { Body, Controller, Get, Injectable, NotFoundException, Post, Query } from '@nestjs/common';
import { ReiIncidentSeverity } from '@prisma/client';
import { IsDateString, IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { PrismaService } from '../../../prisma/prisma.service';

export class CreateReiIncidentDto {
  @IsString({ message: 'O posto é obrigatório.' })
  @IsNotEmpty({ message: 'O posto é obrigatório.' })
  postId!: string;

  @IsDateString({}, { message: 'Data/hora da ocorrência inválida.' })
  occurredAt!: string;

  @IsString({ message: 'A descrição é obrigatória.' })
  @IsNotEmpty({ message: 'A descrição é obrigatória.' })
  description!: string;

  @IsEnum(ReiIncidentSeverity, { message: 'Gravidade inválida.' })
  severity!: ReiIncidentSeverity;

  @IsString({ message: 'As medidas correctivas são obrigatórias.' })
  @IsNotEmpty({ message: 'As medidas correctivas são obrigatórias.' })
  correctiveActions!: string;

  @IsString({ message: 'O responsável pelo registo é obrigatório.' })
  @IsNotEmpty({ message: 'O responsável pelo registo é obrigatório.' })
  reportedBy!: string;
}

@Injectable()
export class ReiIncidentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    organizationId: string,
    filters: { postId?: string; severity?: ReiIncidentSeverity },
  ) {
    return this.prisma.reiIncident.findMany({
      where: {
        organizationId,
        postId: filters.postId ?? undefined,
        severity: filters.severity ?? undefined,
      },
      orderBy: { occurredAt: 'desc' },
      include: {
        post: { include: { contract: { include: { client: true } } } },
      },
    });
  }

  async create(organizationId: string, dto: CreateReiIncidentDto) {
    const post = await this.prisma.reiSecurityPost.findFirst({
      where: { id: dto.postId, organizationId },
    });
    if (!post) throw new NotFoundException('Posto não encontrado.');

    return this.prisma.reiIncident.create({
      data: {
        organizationId,
        postId: post.id,
        occurredAt: new Date(dto.occurredAt),
        description: dto.description.trim(),
        severity: dto.severity,
        correctiveActions: dto.correctiveActions.trim(),
        reportedBy: dto.reportedBy.trim(),
      },
      include: { post: true },
    });
  }
}

@Controller('rei/incidents')
export class ReiIncidentsController {
  constructor(private readonly incidentsService: ReiIncidentsService) {}

  @Get()
  findAll(
    @CurrentOrg() organizationId: string,
    @Query('postId') postId?: string,
    @Query('severity') severity?: ReiIncidentSeverity,
  ) {
    return this.incidentsService.findAll(organizationId, { postId, severity });
  }

  @Post()
  @Roles('DIR_OPERACIONAL', 'SUPERVISOR', 'DELEGACAO')
  @Auditable('ReiIncident')
  create(@CurrentOrg() organizationId: string, @Body() dto: CreateReiIncidentDto) {
    return this.incidentsService.create(organizationId, dto);
  }
}
