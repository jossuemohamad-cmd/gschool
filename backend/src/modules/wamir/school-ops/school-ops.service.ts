import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  WamirAttendanceStatus,
  WamirTransactionCategory,
  WamirTransactionType,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { WamirTreasuryService } from '../treasury/treasury.service';
import type {
  BatchAttendanceDto,
  CreateWamirInventoryDto,
  CreateWamirTrainerDto,
  PayTrainerDto,
  SellInventoryItemDto,
  UpdateWamirInventoryDto,
  UpdateWamirTrainerDto,
} from './school-ops.dto';

@Injectable()
export class WamirSchoolOpsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly treasuryService: WamirTreasuryService,
  ) {}

  // ============================================================================
  // 1. ASSIDUIDADE / PRESENÇAS POR TURMA
  // ============================================================================

  async listAttendance(
    organizationId: string,
    filters: { classId?: string; date?: string },
  ) {
    const where: Prisma.WamirAttendanceWhereInput = { organizationId };
    if (filters.classId) where.classId = filters.classId;
    if (filters.date) {
      const start = new Date(`${filters.date.slice(0, 10)}T00:00:00.000Z`);
      const end = new Date(`${filters.date.slice(0, 10)}T23:59:59.999Z`);
      where.date = { gte: start, lte: end };
    }

    const records = await this.prisma.wamirAttendance.findMany({
      where,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: {
        student: { select: { id: true, studentCode: true, fullName: true } },
        schoolClass: {
          select: { id: true, name: true, shift: true, course: { select: { name: true } } },
        },
      },
    });

    // Resumo de faltas injustificadas por aluno (para alerta de excesso de faltas)
    const absenceGroups = await this.prisma.wamirAttendance.groupBy({
      by: ['studentId'],
      where: {
        organizationId,
        classId: filters.classId ?? undefined,
        status: WamirAttendanceStatus.ABSENT,
      },
      _count: { _all: true },
    });

    const absenceCounts: Record<string, number> = {};
    for (const g of absenceGroups) {
      absenceCounts[g.studentId] = g._count._all;
    }

    return { records, absenceCounts };
  }

  async saveBatchAttendance(organizationId: string, dto: BatchAttendanceDto) {
    const schoolClass = await this.prisma.wamirClass.findFirst({
      where: { id: dto.classId, organizationId },
    });
    if (!schoolClass) {
      throw new NotFoundException('Turma não encontrada.');
    }

    const dateOnly = new Date(`${dto.date.slice(0, 10)}T00:00:00.000Z`);
    let saved = 0;

    for (const rec of dto.records) {
      const student = await this.prisma.wamirStudent.findFirst({
        where: { id: rec.studentId, organizationId },
      });
      if (!student) continue;

      await this.prisma.wamirAttendance.upsert({
        where: {
          organizationId_studentId_date: {
            organizationId,
            studentId: student.id,
            date: dateOnly,
          },
        },
        update: {
          classId: schoolClass.id,
          status: rec.status,
          notes: rec.notes?.trim() || null,
        },
        create: {
          organizationId,
          classId: schoolClass.id,
          studentId: student.id,
          date: dateOnly,
          status: rec.status,
          notes: rec.notes?.trim() || null,
        },
      });
      saved += 1;
    }

    return { saved, date: dto.date.slice(0, 10) };
  }

  // ============================================================================
  // 2. FORMADORES (DOCENTES) & HONORÁRIOS
  // ============================================================================

  async listTrainers(organizationId: string) {
    return this.prisma.wamirTrainer.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { classes: true } },
      },
    });
  }

  async createTrainer(organizationId: string, dto: CreateWamirTrainerDto) {
    const count = await this.prisma.wamirTrainer.count({ where: { organizationId } });
    const trainerCode = `FRM-${String(count + 1).padStart(4, '0')}`;

    return this.prisma.wamirTrainer.create({
      data: {
        organizationId,
        trainerCode,
        fullName: dto.fullName.trim(),
        roleTitle: dto.roleTitle?.trim() || 'Formador',
        docType: dto.docType ?? null,
        docNumber: dto.docNumber?.trim() || null,
        idDocumentUrl: dto.idDocumentUrl?.trim() || null,
        photoUrl: dto.photoUrl?.trim() || null,
        phone: dto.phone.trim(),
        province: dto.province?.trim() || null,
        city: dto.city?.trim() || null,
        neighborhood: dto.neighborhood?.trim() || null,
        email: dto.email?.trim() || null,
        academicLevel: dto.academicLevel?.trim() || 'Médio',
        specialty: dto.specialty?.trim() || 'Geral',
        salaryType: dto.salaryType === 'HOURLY' ? 'HOURLY' : 'FIXED',
        monthlyFee: new Prisma.Decimal(dto.monthlyFee),
      },
      include: { _count: { select: { classes: true } } },
    });
  }

  async updateTrainer(
    organizationId: string,
    id: string,
    dto: UpdateWamirTrainerDto,
  ) {
    const existing = await this.prisma.wamirTrainer.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Formador não encontrado.');

    return this.prisma.wamirTrainer.update({
      where: { id: existing.id },
      data: {
        fullName: dto.fullName?.trim(),
        phone: dto.phone?.trim(),
        email: dto.email !== undefined ? dto.email.trim() || null : undefined,
        specialty: dto.specialty?.trim(),
        monthlyFee:
          dto.monthlyFee !== undefined ? new Prisma.Decimal(dto.monthlyFee) : undefined,
        active: dto.active,
      },
      include: { _count: { select: { classes: true } } },
    });
  }

  async payTrainer(organizationId: string, id: string, dto: PayTrainerDto) {
    const trainer = await this.prisma.wamirTrainer.findFirst({
      where: { id, organizationId },
    });
    if (!trainer) throw new NotFoundException('Formador não encontrado.');

    const amount = dto.amount
      ? new Prisma.Decimal(dto.amount)
      : new Prisma.Decimal(trainer.monthlyFee);
    if (amount.lte(0)) {
      throw new BadRequestException('O valor dos honorários deve ser superior a zero.');
    }

    const transaction = await this.treasuryService.recordTransaction({
      organizationId,
      type: WamirTransactionType.EXPENSE,
      category: WamirTransactionCategory.HONORARIOS,
      amount,
      paymentMethod: dto.paymentMethod,
      paymentReference: dto.paymentReference,
      description: `Honorários ${dto.referenceMonth} — ${trainer.fullName} (${trainer.trainerCode})`,
    });

    return { trainer, transaction };
  }

  // ============================================================================
  // 3. INVENTÁRIO DE MATERIAL DIDÁTICO & UNIFORMES
  // ============================================================================

  async listInventory(organizationId: string) {
    return this.prisma.wamirInventoryItem.findMany({
      where: { organizationId },
      orderBy: { name: 'asc' },
    });
  }

  async createInventoryItem(organizationId: string, dto: CreateWamirInventoryDto) {
    const count = await this.prisma.wamirInventoryItem.count({
      where: { organizationId },
    });
    const sku = `MAT-${String(count + 1).padStart(4, '0')}`;

    return this.prisma.wamirInventoryItem.create({
      data: {
        organizationId,
        sku,
        name: dto.name.trim(),
        category: dto.category.trim().toUpperCase(),
        unitPrice: new Prisma.Decimal(dto.unitPrice),
        stockQty: dto.stockQty,
        minStock: dto.minStock ?? 5,
      },
    });
  }

  async listMaterialAssignments(organizationId: string) {
    return this.prisma.wamirMaterialAssignment.findMany({
      where: { organizationId },
      orderBy: { assignedAt: 'desc' },
      include: {
        student: { select: { id: true, studentCode: true, fullName: true } },
        item: { select: { id: true, sku: true, name: true, category: true } },
      },
    });
  }

  async assignInventoryToStudent(
    organizationId: string,
    input: { studentId: string; itemId: string; quantity?: number; notes?: string },
  ) {
    const qty = Math.max(1, input.quantity ?? 1);
    const item = await this.prisma.wamirInventoryItem.findFirst({
      where: { id: input.itemId, organizationId },
    });
    if (!item) throw new NotFoundException('Artigo de inventário não encontrado.');
    if (item.stockQty < qty) {
      throw new BadRequestException(`Stock insuficiente (${item.stockQty} disponíveis).`);
    }
    const student = await this.prisma.wamirStudent.findFirst({
      where: { id: input.studentId, organizationId },
    });
    if (!student) throw new NotFoundException('Aluno não encontrado.');

    return this.prisma.$transaction(async (tx) => {
      await tx.wamirInventoryItem.update({
        where: { id: item.id },
        data: { stockQty: { decrement: qty } },
      });
      return tx.wamirMaterialAssignment.create({
        data: {
          organizationId,
          studentId: student.id,
          itemId: item.id,
          quantity: qty,
          notes: input.notes?.trim() || null,
        },
        include: {
          student: { select: { id: true, studentCode: true, fullName: true } },
          item: { select: { id: true, sku: true, name: true, category: true } },
        },
      });
    });
  }

  async updateInventoryItem(
    organizationId: string,
    id: string,
    dto: UpdateWamirInventoryDto,
  ) {
    const existing = await this.prisma.wamirInventoryItem.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Artigo de inventário não encontrado.');

    return this.prisma.wamirInventoryItem.update({
      where: { id: existing.id },
      data: {
        name: dto.name?.trim(),
        category: dto.category?.trim().toUpperCase(),
        unitPrice:
          dto.unitPrice !== undefined ? new Prisma.Decimal(dto.unitPrice) : undefined,
        stockQty: dto.stockQty,
        minStock: dto.minStock,
      },
    });
  }

  async sellInventoryItem(
    organizationId: string,
    id: string,
    dto: SellInventoryItemDto,
  ) {
    const item = await this.prisma.wamirInventoryItem.findFirst({
      where: { id, organizationId },
    });
    if (!item) throw new NotFoundException('Artigo de inventário não encontrado.');
    if (item.stockQty < dto.quantity) {
      throw new BadRequestException(
        `Stock insuficiente para "${item.name}" (disponível: ${item.stockQty}).`,
      );
    }

    let studentName = '';
    if (dto.studentId) {
      const student = await this.prisma.wamirStudent.findFirst({
        where: { id: dto.studentId, organizationId },
      });
      if (!student) throw new NotFoundException('Aluno seleccionado não encontrado.');
      studentName = ` — ${student.fullName} (${student.studentCode})`;
    }

    const totalAmount = new Prisma.Decimal(item.unitPrice).mul(dto.quantity);

    // Garante caixa aberto e regista receita na categoria MATERIAL
    const transaction = await this.treasuryService.recordTransaction({
      organizationId,
      studentId: dto.studentId ?? null,
      type: WamirTransactionType.INCOME,
      category: WamirTransactionCategory.MATERIAL,
      amount: totalAmount,
      paymentMethod: dto.paymentMethod,
      paymentReference: dto.paymentReference,
      description: `Venda de ${dto.quantity}x ${item.name} (${item.sku})${studentName}`,
    });

    const updatedItem = await this.prisma.wamirInventoryItem.update({
      where: { id: item.id },
      data: { stockQty: { decrement: dto.quantity } },
    });

    return { item: updatedItem, transaction };
  }
}
