import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { CreateWamirClassDto, UpdateWamirClassDto } from './classes.dto';

@Injectable()
export class WamirClassesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string, courseId?: string) {
    return this.prisma.wamirClass.findMany({
      where: {
        organizationId,
        courseId: courseId || undefined,
      },
      orderBy: [{ academicYear: 'desc' }, { course: { name: 'asc' } }, { name: 'asc' }],
      include: {
        course: true,
        trainer: true,
        _count: { select: { students: true } },
      },
    });
  }

  async create(organizationId: string, dto: CreateWamirClassDto) {
    const course = await this.prisma.wamirCourse.findFirst({
      where: { id: dto.courseId, organizationId },
    });
    if (!course) {
      throw new NotFoundException('Curso seleccionado não encontrado.');
    }

    const monthlyTuitionFee = dto.monthlyTuitionFee
      ? new Prisma.Decimal(dto.monthlyTuitionFee)
      : new Prisma.Decimal(course.monthlyTuitionFee);

    return this.prisma.wamirClass.create({
      data: {
        organizationId,
        courseId: course.id,
        trainerId: dto.trainerId || null,
        name: dto.name.trim(),
        roomNumber: dto.roomNumber?.trim() || null,
        floor: dto.floor?.trim() || null,
        shift: dto.shift?.trim() || null,
        academicYear: dto.academicYear,
        maxStudents: dto.maxStudents ?? null,
        monthlyTuitionFee,
      },
      include: {
        course: true,
        trainer: true,
        _count: { select: { students: true } },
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

    if (dto.courseId) {
      const course = await this.prisma.wamirCourse.findFirst({
        where: { id: dto.courseId, organizationId },
      });
      if (!course) {
        throw new NotFoundException('Curso seleccionado não encontrado.');
      }
    }

    return this.prisma.wamirClass.update({
      where: { id: existing.id },
      data: {
        courseId: dto.courseId,
        trainerId: dto.trainerId !== undefined ? dto.trainerId : undefined,
        name: dto.name?.trim(),
        roomNumber: dto.roomNumber !== undefined ? dto.roomNumber?.trim() || null : undefined,
        floor: dto.floor !== undefined ? dto.floor?.trim() || null : undefined,
        shift: dto.shift !== undefined ? dto.shift?.trim() || null : undefined,
        academicYear: dto.academicYear,
        maxStudents: dto.maxStudents !== undefined ? dto.maxStudents : undefined,
        monthlyTuitionFee: dto.monthlyTuitionFee
          ? new Prisma.Decimal(dto.monthlyTuitionFee)
          : undefined,
      },
      include: {
        course: true,
        trainer: true,
        _count: { select: { students: true } },
      },
    });
  }
}
