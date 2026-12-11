import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type { CreateReiBranchDto, UpdateReiBranchDto } from './branches.dto';

@Injectable()
export class ReiBranchesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string) {
    return this.prisma.reiBranch.findMany({
      where: { organizationId },
      orderBy: { province: 'asc' },
      include: {
        _count: { select: { employees: true, securityPosts: true } },
      },
    });
  }

  async create(organizationId: string, dto: CreateReiBranchDto) {
    return this.prisma.reiBranch.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        province: dto.province.trim(),
        address: dto.address.trim(),
        phone: dto.phone.trim(),
      },
    });
  }

  async update(organizationId: string, id: string, dto: UpdateReiBranchDto) {
    const existing = await this.prisma.reiBranch.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('Delegação não encontrada.');
    }

    return this.prisma.reiBranch.update({
      where: { id: existing.id },
      data: {
        name: dto.name?.trim(),
        province: dto.province?.trim(),
        address: dto.address?.trim(),
        phone: dto.phone?.trim(),
      },
    });
  }
}
