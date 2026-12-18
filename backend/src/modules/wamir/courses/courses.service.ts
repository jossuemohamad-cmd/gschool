import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { CreateWamirCourseDto, UpdateWamirCourseDto } from './courses.dto';

@Injectable()
export class WamirCoursesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string) {
    return this.prisma.wamirCourse.findMany({
      where: { organizationId },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
      include: {
        _count: { select: { classes: true } },
      },
    });
  }

  async create(organizationId: string, dto: CreateWamirCourseDto) {
    const trimmedName = dto.name.trim();
    const existing = await this.prisma.wamirCourse.findFirst({
      where: { organizationId, name: { equals: trimmedName, mode: 'insensitive' } },
    });
    if (existing) {
      throw new ConflictException('Já existe um curso registado com este nome.');
    }

    return this.prisma.wamirCourse.create({
      data: {
        organizationId,
        name: trimmedName,
        monthlyTuitionFee: new Prisma.Decimal(dto.monthlyTuitionFee),
        durationMonths: dto.durationMonths ?? null,
        defaultTrainerId: dto.defaultTrainerId ?? null,
        defaultClassId: dto.defaultClassId ?? null,
        active: dto.active ?? true,
      },
      include: {
        _count: { select: { classes: true } },
      },
    });
  }

  async update(organizationId: string, id: string, dto: UpdateWamirCourseDto) {
    const existing = await this.prisma.wamirCourse.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('Curso não encontrado.');
    }

    if (dto.name && dto.name.trim().toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await this.prisma.wamirCourse.findFirst({
        where: {
          organizationId,
          name: { equals: dto.name.trim(), mode: 'insensitive' },
          id: { not: existing.id },
        },
      });
      if (duplicate) {
        throw new ConflictException('Já existe outro curso com este nome.');
      }
    }

    return this.prisma.wamirCourse.update({
      where: { id: existing.id },
      data: {
        name: dto.name?.trim(),
        monthlyTuitionFee: dto.monthlyTuitionFee
          ? new Prisma.Decimal(dto.monthlyTuitionFee)
          : undefined,
        durationMonths: dto.durationMonths !== undefined ? dto.durationMonths : undefined,
        defaultTrainerId: dto.defaultTrainerId !== undefined ? dto.defaultTrainerId : undefined,
        defaultClassId: dto.defaultClassId !== undefined ? dto.defaultClassId : undefined,
        active: dto.active,
      },
      include: {
        _count: { select: { classes: true } },
      },
    });
  }
}
