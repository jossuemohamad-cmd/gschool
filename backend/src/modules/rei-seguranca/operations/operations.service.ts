import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ReiAttendanceStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  CreateReiPostDto,
  RecordAttendanceDto,
  UpdateReiPostStatusDto,
} from './operations.dto';

@Injectable()
export class ReiOperationsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllPosts(organizationId: string, branchId?: string) {
    return this.prisma.reiSecurityPost.findMany({
      where: { organizationId, branchId: branchId ?? undefined },
      orderBy: { name: 'asc' },
      include: {
        contract: { include: { client: true } },
        branch: true,
        supervisor: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });
  }

  async createPost(organizationId: string, dto: CreateReiPostDto) {
    const [contract, branch] = await Promise.all([
      this.prisma.reiContract.findFirst({
        where: { id: dto.contractId, organizationId },
      }),
      this.prisma.reiBranch.findFirst({
        where: { id: dto.branchId, organizationId },
      }),
    ]);

    if (!contract) throw new NotFoundException('Contrato associado não encontrado.');
    if (!branch) throw new NotFoundException('Delegação seleccionada não encontrada.');

    if (dto.supervisorId) {
      const supervisor = await this.prisma.reiEmployee.findFirst({
        where: { id: dto.supervisorId, organizationId },
      });
      if (!supervisor) throw new NotFoundException('Supervisor não encontrado.');
    }

    return this.prisma.reiSecurityPost.create({
      data: {
        organizationId,
        contractId: contract.id,
        branchId: branch.id,
        name: dto.name.trim(),
        locationAddress: dto.locationAddress.trim(),
        province: dto.province.trim(),
        district: dto.district.trim(),
        requiredGuards: dto.requiredGuards,
        shiftsConfig: (dto.shiftsConfig ?? { diurno: '06:00-18:00', nocturno: '18:00-06:00' }) as Prisma.InputJsonValue,
        isArmed: dto.isArmed,
        supervisorId: dto.supervisorId ?? null,
      },
      include: {
        contract: { include: { client: true } },
        branch: true,
        supervisor: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });
  }

  async updatePostStatus(
    organizationId: string,
    id: string,
    dto: UpdateReiPostStatusDto,
  ) {
    const post = await this.prisma.reiSecurityPost.findFirst({
      where: { id, organizationId },
    });
    if (!post) throw new NotFoundException('Posto de segurança não encontrado.');

    return this.prisma.reiSecurityPost.update({
      where: { id: post.id },
      data: {
        operationalStatus: dto.operationalStatus,
        supervisorId: dto.supervisorId !== undefined ? dto.supervisorId : undefined,
      },
    });
  }

  async findAttendance(
    organizationId: string,
    filters: { date?: string; postId?: string },
  ) {
    const where: Prisma.ReiScheduleAttendanceWhereInput = { organizationId };
    if (filters.postId) where.postId = filters.postId;
    if (filters.date) {
      const start = new Date(`${filters.date}T00:00:00.000Z`);
      const end = new Date(`${filters.date}T23:59:59.999Z`);
      where.date = { gte: start, lte: end };
    }

    return this.prisma.reiScheduleAttendance.findMany({
      where,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: {
        post: true,
        employee: { select: { id: true, employeeCode: true, fullName: true } },
        substitute: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });
  }

  async recordAttendance(organizationId: string, dto: RecordAttendanceDto) {
    if (
      dto.status === ReiAttendanceStatus.SUBSTITUTED &&
      !dto.substituteEmployeeId
    ) {
      throw new BadRequestException(
        'Para registar uma substituição, deve indicar o vigilante substituto.',
      );
    }

    const [post, employee] = await Promise.all([
      this.prisma.reiSecurityPost.findFirst({
        where: { id: dto.postId, organizationId },
      }),
      this.prisma.reiEmployee.findFirst({
        where: { id: dto.employeeId, organizationId },
      }),
    ]);

    if (!post) throw new NotFoundException('Posto de segurança não encontrado.');
    if (!employee) throw new NotFoundException('Vigilante não encontrado.');

    if (dto.substituteEmployeeId) {
      const sub = await this.prisma.reiEmployee.findFirst({
        where: { id: dto.substituteEmployeeId, organizationId },
      });
      if (!sub) {
        throw new NotFoundException('Vigilante substituto não encontrado nesta instituição.');
      }
    }

    return this.prisma.reiScheduleAttendance.create({
      data: {
        organizationId,
        postId: post.id,
        employeeId: employee.id,
        date: new Date(dto.date),
        shift: dto.shift,
        status: dto.status,
        substituteEmployeeId: dto.substituteEmployeeId ?? null,
      },
      include: {
        post: true,
        employee: { select: { id: true, employeeCode: true, fullName: true } },
        substitute: { select: { id: true, employeeCode: true, fullName: true } },
      },
    });
  }
}
