import { Body, Controller, Get, Injectable, NotFoundException, Post, Query } from '@nestjs/common';
import { IsDateString, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { PrismaService } from '../../../prisma/prisma.service';

export class CreateReiTrainingDto {
  @IsString({ message: 'O funcionário é obrigatório.' })
  @IsNotEmpty({ message: 'O funcionário é obrigatório.' })
  employeeId!: string;

  @IsString({ message: 'O nome do curso é obrigatório.' })
  @IsNotEmpty({ message: 'O nome do curso é obrigatório.' })
  courseName!: string;

  @IsDateString({}, { message: 'Data de conclusão inválida.' })
  completionDate!: string;

  @IsOptional()
  @IsString({ message: 'Avaliação inválida.' })
  grade?: string;

  @IsOptional()
  @IsString({ message: 'URL do certificado inválida.' })
  certificateUrl?: string;
}

@Injectable()
export class ReiTrainingService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string, employeeId?: string) {
    return this.prisma.reiTraining.findMany({
      where: { organizationId, employeeId: employeeId ?? undefined },
      orderBy: { completionDate: 'desc' },
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });
  }

  async create(organizationId: string, dto: CreateReiTrainingDto) {
    const employee = await this.prisma.reiEmployee.findFirst({
      where: { id: dto.employeeId, organizationId },
    });
    if (!employee) throw new NotFoundException('Funcionário não encontrado.');

    return this.prisma.reiTraining.create({
      data: {
        organizationId,
        employeeId: employee.id,
        courseName: dto.courseName.trim(),
        completionDate: new Date(dto.completionDate),
        grade: dto.grade?.trim() || null,
        certificateUrl: dto.certificateUrl?.trim() || null,
      },
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });
  }
}

@Controller('rei/training')
export class ReiTrainingController {
  constructor(private readonly trainingService: ReiTrainingService) {}

  @Get()
  findAll(
    @CurrentOrg() organizationId: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.trainingService.findAll(organizationId, employeeId);
  }

  @Post()
  @Roles('DIR_ADMINISTRATIVA', 'DIR_OPERACIONAL')
  @Auditable('ReiTraining')
  create(@CurrentOrg() organizationId: string, @Body() dto: CreateReiTrainingDto) {
    return this.trainingService.create(organizationId, dto);
  }
}
