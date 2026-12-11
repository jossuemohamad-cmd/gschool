import { Body, Controller, Get, Injectable, NotFoundException, Post, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { IsArray, IsDateString, IsNotEmpty, IsString } from 'class-validator';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { PrismaService } from '../../../prisma/prisma.service';

export class CreateSupervisionVisitDto {
  @IsString({ message: 'O posto é obrigatório.' })
  @IsNotEmpty({ message: 'O posto é obrigatório.' })
  postId!: string;

  @IsString({ message: 'O supervisor é obrigatório.' })
  @IsNotEmpty({ message: 'O supervisor é obrigatório.' })
  supervisorId!: string;

  @IsDateString({}, { message: 'Data da visita inválida.' })
  visitDate!: string;

  @IsString({ message: 'O relatório/observações da visita são obrigatórios.' })
  @IsNotEmpty({ message: 'O relatório/observações da visita são obrigatórios.' })
  notes!: string;

  @IsArray({ message: 'Lista de fotografias inválida.' })
  @IsString({ each: true, message: 'Cada fotografia deve ser um URL válido.' })
  photosUrls!: string[];
}

@Injectable()
export class ReiSupervisionService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string, postId?: string) {
    return this.prisma.reiSupervisionVisit.findMany({
      where: { organizationId, postId: postId ?? undefined },
      orderBy: { visitDate: 'desc' },
      include: {
        post: { include: { contract: { include: { client: true } } } },
        supervisor: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });
  }

  async create(organizationId: string, dto: CreateSupervisionVisitDto) {
    const [post, supervisor] = await Promise.all([
      this.prisma.reiSecurityPost.findFirst({ where: { id: dto.postId, organizationId } }),
      this.prisma.reiEmployee.findFirst({ where: { id: dto.supervisorId, organizationId } }),
    ]);
    if (!post) throw new NotFoundException('Posto não encontrado.');
    if (!supervisor) throw new NotFoundException('Supervisor não encontrado.');

    return this.prisma.reiSupervisionVisit.create({
      data: {
        organizationId,
        postId: post.id,
        supervisorId: supervisor.id,
        visitDate: new Date(dto.visitDate),
        notes: dto.notes.trim(),
        photosUrls: dto.photosUrls as Prisma.InputJsonValue,
      },
      include: {
        post: true,
        supervisor: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });
  }
}

@Controller('rei/supervision')
export class ReiSupervisionController {
  constructor(private readonly supervisionService: ReiSupervisionService) {}

  @Get()
  findAll(@CurrentOrg() organizationId: string, @Query('postId') postId?: string) {
    return this.supervisionService.findAll(organizationId, postId);
  }

  @Post()
  @Roles('DIR_OPERACIONAL', 'SUPERVISOR', 'DELEGACAO')
  @Auditable('ReiSupervisionVisit')
  create(@CurrentOrg() organizationId: string, @Body() dto: CreateSupervisionVisitDto) {
    return this.supervisionService.create(organizationId, dto);
  }
}
