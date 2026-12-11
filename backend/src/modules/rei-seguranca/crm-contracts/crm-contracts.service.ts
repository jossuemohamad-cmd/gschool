import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ReiContractStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  CreateReiClientDto,
  CreateReiContractDto,
  UpdateReiClientDto,
  UpdateReiContractDto,
} from './crm-contracts.dto';

@Injectable()
export class ReiCrmContractsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllClients(organizationId: string) {
    return this.prisma.reiClient.findMany({
      where: { organizationId },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { contracts: true } },
      },
    });
  }

  async createClient(organizationId: string, dto: CreateReiClientDto) {
    return this.prisma.reiClient.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        nuit: dto.nuit.trim(),
        contactPerson: dto.contactPerson.trim(),
        phone: dto.phone.trim(),
        email: dto.email?.trim() || null,
        address: dto.address.trim(),
      },
    });
  }

  async updateClient(
    organizationId: string,
    id: string,
    dto: UpdateReiClientDto,
  ) {
    const existing = await this.prisma.reiClient.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('Cliente não encontrado.');
    }

    return this.prisma.reiClient.update({
      where: { id: existing.id },
      data: {
        name: dto.name?.trim(),
        nuit: dto.nuit?.trim(),
        contactPerson: dto.contactPerson?.trim(),
        phone: dto.phone?.trim(),
        email: dto.email !== undefined ? dto.email.trim() || null : undefined,
        address: dto.address?.trim(),
      },
    });
  }

  async findAllContracts(organizationId: string, status?: ReiContractStatus) {
    return this.prisma.reiContract.findMany({
      where: { organizationId, status: status ?? undefined },
      orderBy: { endDate: 'asc' },
      include: {
        client: true,
        securityPosts: true,
      },
    });
  }

  async createContract(organizationId: string, dto: CreateReiContractDto) {
    const client = await this.prisma.reiClient.findFirst({
      where: { id: dto.clientId, organizationId },
    });
    if (!client) {
      throw new NotFoundException('Cliente não encontrado.');
    }

    return this.prisma.reiContract.create({
      data: {
        organizationId,
        clientId: client.id,
        referenceCode: dto.referenceCode.trim().toUpperCase(),
        monthlyValue: new Prisma.Decimal(dto.monthlyValue),
        globalValue: new Prisma.Decimal(dto.globalValue),
        postsCount: dto.postsCount,
        guardsCount: dto.guardsCount,
        securityType: dto.securityType,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        status: dto.status ?? ReiContractStatus.ACTIVO,
      },
      include: { client: true },
    });
  }

  async updateContract(
    organizationId: string,
    id: string,
    dto: UpdateReiContractDto,
  ) {
    const existing = await this.prisma.reiContract.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('Contrato não encontrado.');
    }

    return this.prisma.reiContract.update({
      where: { id: existing.id },
      data: {
        monthlyValue: dto.monthlyValue
          ? new Prisma.Decimal(dto.monthlyValue)
          : undefined,
        globalValue: dto.globalValue
          ? new Prisma.Decimal(dto.globalValue)
          : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        status: dto.status,
      },
      include: { client: true },
    });
  }
}
