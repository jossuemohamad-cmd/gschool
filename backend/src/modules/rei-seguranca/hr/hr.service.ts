import { Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  ReiEmployeeRoleHierarchy,
  ReiEmployeeStatus,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { CreateReiEmployeeDto, UpdateReiEmployeeDto } from './hr.dto';

@Injectable()
export class ReiHrService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    organizationId: string,
    filters: {
      search?: string;
      branchId?: string;
      roleHierarchy?: ReiEmployeeRoleHierarchy;
      status?: ReiEmployeeStatus;
    },
  ) {
    const where: Prisma.ReiEmployeeWhereInput = { organizationId };
    if (filters.branchId) where.branchId = filters.branchId;
    if (filters.roleHierarchy) where.roleHierarchy = filters.roleHierarchy;
    if (filters.status) where.status = filters.status;
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { employeeCode: { contains: q, mode: 'insensitive' } },
        { biNumber: { contains: q, mode: 'insensitive' } },
      ];
    }

    return this.prisma.reiEmployee.findMany({
      where,
      orderBy: { employeeCode: 'asc' },
      include: { branch: true },
    });
  }

  async findOne(organizationId: string, id: string) {
    const employee = await this.prisma.reiEmployee.findFirst({
      where: { id, organizationId },
      include: {
        branch: true,
        trainings: { orderBy: { completionDate: 'desc' } },
        assignedAssets: true,
        payrolls: { orderBy: { referenceMonth: 'desc' }, take: 12 },
      },
    });
    if (!employee) {
      throw new NotFoundException('Funcionário não encontrado.');
    }
    return employee;
  }

  async create(organizationId: string, dto: CreateReiEmployeeDto) {
    const branch = await this.prisma.reiBranch.findFirst({
      where: { id: dto.branchId, organizationId },
    });
    if (!branch) {
      throw new NotFoundException('Delegação seleccionada não encontrada.');
    }

    // Código único imutável (ex.: RS-0001)
    const count = await this.prisma.reiEmployee.count({
      where: { organizationId },
    });
    const employeeCode = `RS-${String(count + 1).padStart(4, '0')}`;

    return this.prisma.reiEmployee.create({
      data: {
        organizationId,
        employeeCode,
        fullName: dto.fullName.trim(),
        photoUrl: dto.photoUrl?.trim() || null,
        biNumber: dto.biNumber.trim().toUpperCase(),
        biExpiryDate: new Date(dto.biExpiryDate),
        nuit: dto.nuit?.trim() || null,
        phone: dto.phone.trim(),
        address: dto.address.trim(),
        roleHierarchy: dto.roleHierarchy,
        baseSalary: new Prisma.Decimal(dto.baseSalary),
        branchId: branch.id,
        contractStart: new Date(dto.contractStart),
        contractEnd: dto.contractEnd ? new Date(dto.contractEnd) : null,
        contractDocUrl: dto.contractDocUrl?.trim() || null,
        status: dto.status ?? ReiEmployeeStatus.ACTIVO,
      },
      include: { branch: true },
    });
  }

  async update(organizationId: string, id: string, dto: UpdateReiEmployeeDto) {
    const existing = await this.prisma.reiEmployee.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('Funcionário não encontrado.');
    }

    if (dto.branchId) {
      const branch = await this.prisma.reiBranch.findFirst({
        where: { id: dto.branchId, organizationId },
      });
      if (!branch) {
        throw new NotFoundException('Delegação seleccionada não encontrada.');
      }
    }

    return this.prisma.reiEmployee.update({
      where: { id: existing.id },
      data: {
        fullName: dto.fullName?.trim(),
        photoUrl: dto.photoUrl,
        biNumber: dto.biNumber?.trim().toUpperCase(),
        biExpiryDate: dto.biExpiryDate ? new Date(dto.biExpiryDate) : undefined,
        nuit: dto.nuit?.trim(),
        phone: dto.phone?.trim(),
        address: dto.address?.trim(),
        roleHierarchy: dto.roleHierarchy,
        baseSalary: dto.baseSalary ? new Prisma.Decimal(dto.baseSalary) : undefined,
        branchId: dto.branchId,
        contractEnd: dto.contractEnd ? new Date(dto.contractEnd) : undefined,
        status: dto.status,
      },
      include: { branch: true },
    });
  }
}
