import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { CreateWamirClassDto, UpdateWamirClassDto } from './classes.dto';

@Injectable()
export class WamirClassesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string) {
    return this.prisma.wamirClass.findMany({
      where: { organizationId },
      orderBy: [{ academicYear: 'desc' }, { name: 'asc' }],
      include: {
        _count: { select: { students: true } },
      },
    });
  }

  async create(organizationId: string, dto: CreateWamirClassDto) {
    return this.prisma.wamirClass.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        academicYear: dto.academicYear,
        monthlyTuitionFee: new Prisma.Decimal(dto.monthlyTuitionFee),
      },
    });
  }

  async update(organizationId: string, id: string, dto: UpdateWamirClassDto) {
    const existing = await this.prisma.wamirClass.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('Turma não encontrada.');
    }

    return this.prisma.wamirClass.update({
      where: { id: existing.id },
      data: {
        name: dto.name?.trim(),
        academicYear: dto.academicYear,
        monthlyTuitionFee: dto.monthlyTuitionFee
          ? new Prisma.Decimal(dto.monthlyTuitionFee)
          : undefined,
      },
    });
  }
}
