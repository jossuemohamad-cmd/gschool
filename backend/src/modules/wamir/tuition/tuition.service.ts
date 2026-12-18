import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  WamirStudentStatus,
  WamirTransactionCategory,
  WamirTransactionType,
  WamirTuitionStatus,
} from '@prisma/client';
import { DocumentsExportService } from '../../../core/documents-export/documents-export.service';
import { buildDocumentFilename } from '../../../common/utils/filename.util';
import { PrismaService } from '../../../prisma/prisma.service';
import { WamirTreasuryService } from '../treasury/treasury.service';
import type { GenerateTuitionsDto, PayTuitionDto } from './tuition.dto';

const TUITION_STATUS_PT: Record<WamirTuitionStatus, string> = {
  PAID: 'Pago',
  PENDING: 'Pendente',
  OVERDUE: 'Em Atraso',
  EXEMPT: 'Isento',
};

@Injectable()
export class WamirTuitionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly treasuryService: WamirTreasuryService,
    private readonly exportService: DocumentsExportService,
  ) {}

  async findAll(
    organizationId: string,
    filters: {
      referenceMonth?: string;
      classId?: string;
      courseId?: string;
      status?: WamirTuitionStatus;
      studentId?: string;
    },
  ) {
    const where: Prisma.WamirTuitionWhereInput = { organizationId };
    if (filters.referenceMonth) where.referenceMonth = filters.referenceMonth;
    if (filters.status) where.status = filters.status;
    if (filters.studentId) where.studentId = filters.studentId;
    if (filters.classId) {
      where.student = { classId: filters.classId };
    } else if (filters.courseId) {
      where.student = { schoolClass: { courseId: filters.courseId } };
    }

    return this.prisma.wamirTuition.findMany({
      where,
      orderBy: [{ referenceMonth: 'desc' }, { dueDate: 'asc' }],
      include: {
        student: {
          include: { schoolClass: { include: { course: true } } },
        },
      },
    });
  }

  async generateMonthlyTuitions(
    organizationId: string,
    dto: GenerateTuitionsDto,
  ): Promise<{ created: number }> {
    const students = await this.prisma.wamirStudent.findMany({
      where: {
        organizationId,
        status: WamirStudentStatus.ACTIVE,
        classId: dto.classId ?? undefined,
      },
      include: { schoolClass: true },
    });

    let created = 0;
    const dueDate = new Date(dto.dueDate);

    for (const student of students) {
      const existing = await this.prisma.wamirTuition.findUnique({
        where: {
          organizationId_studentId_referenceMonth: {
            organizationId,
            studentId: student.id,
            referenceMonth: dto.referenceMonth,
          },
        },
      });
      if (!existing) {
        const baseAmount = new Prisma.Decimal(student.schoolClass.monthlyTuitionFee);
        const discountPct = new Prisma.Decimal(student.discountPercent ?? 0);
        const discountAmount = discountPct.gt(0)
          ? baseAmount.mul(discountPct).div(100).toDecimalPlaces(2)
          : new Prisma.Decimal(0);
        const isFullScholarship = discountPct.gte(100);

        await this.prisma.wamirTuition.create({
          data: {
            organizationId,
            studentId: student.id,
            referenceMonth: dto.referenceMonth,
            amount: baseAmount,
            discountAmount,
            fineAmount: new Prisma.Decimal(0),
            paidAmount: new Prisma.Decimal(0),
            dueDate,
            status: isFullScholarship ? WamirTuitionStatus.EXEMPT : WamirTuitionStatus.PENDING,
          },
        });
        created += 1;
      }
    }

    return { created };
  }

  async getSettings(organizationId: string) {
    const existing = await this.prisma.wamirSettings.findUnique({
      where: { organizationId },
    });
    if (existing) return existing;
    return this.prisma.wamirSettings.create({
      data: {
        organizationId,
        defaultFinePercent: new Prisma.Decimal(10),
        alertDaysBeforeDue: 5,
        fineDaysAfterDue: 5,
        customStaffRoles: ['Secretaria', 'Contabilista', 'Segurança', 'Limpeza'],
        tuitionCategories: ['Propina Mensal', 'Taxa de Inscrição', 'Estágio', 'Certificado', 'Material Didático'],
      },
    });
  }

  async updateSettings(
    organizationId: string,
    input: {
      defaultFinePercent?: number;
      alertDaysBeforeDue?: number;
      fineDaysAfterDue?: number;
      customStaffRoles?: string[];
      tuitionCategories?: string[];
    },
  ) {
    const current = await this.getSettings(organizationId);
    return this.prisma.wamirSettings.update({
      where: { id: current.id },
      data: {
        defaultFinePercent:
          input.defaultFinePercent !== undefined
            ? new Prisma.Decimal(input.defaultFinePercent)
            : undefined,
        alertDaysBeforeDue: input.alertDaysBeforeDue,
        fineDaysAfterDue: input.fineDaysAfterDue,
        customStaffRoles: input.customStaffRoles as Prisma.InputJsonValue | undefined,
        tuitionCategories: input.tuitionCategories as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async applyOverdueFines(
    organizationId: string,
    finePercent?: number,
  ): Promise<{ updated: number }> {
    const settings = await this.getSettings(organizationId);
    const effectivePct = finePercent ?? Number(settings.defaultFinePercent);
    const graceDays = settings.fineDaysAfterDue ?? 5;
    const now = new Date();
    const fineThreshold = new Date(now.getTime() - graceDays * 24 * 60 * 60 * 1000);

    const candidates = await this.prisma.wamirTuition.findMany({
      where: {
        organizationId,
        status: { in: [WamirTuitionStatus.PENDING, WamirTuitionStatus.OVERDUE] },
        dueDate: { lt: now },
      },
    });

    let updated = 0;
    const pct = new Prisma.Decimal(effectivePct);

    for (const t of candidates) {
      const currentFine = new Prisma.Decimal(t.fineAmount);
      const baseNet = new Prisma.Decimal(t.amount).sub(t.discountAmount);
      const pastGrace = t.dueDate <= fineThreshold;
      const computedFine =
        !pastGrace || currentFine.gt(0) || baseNet.lte(0)
          ? currentFine
          : baseNet.mul(pct).div(100).toDecimalPlaces(2);

      if (t.status !== WamirTuitionStatus.OVERDUE || !computedFine.equals(currentFine)) {
        await this.prisma.wamirTuition.update({
          where: { id: t.id },
          data: {
            status: WamirTuitionStatus.OVERDUE,
            fineAmount: computedFine,
          },
        });
        updated += 1;
      }
    }

    return { updated };
  }

  async payTuition(
    organizationId: string,
    tuitionId: string,
    dto: PayTuitionDto,
  ) {
    const tuition = await this.prisma.wamirTuition.findFirst({
      where: { id: tuitionId, organizationId },
      include: { student: true },
    });
    if (!tuition) {
      throw new NotFoundException('Propina não encontrada.');
    }
    if (tuition.status === WamirTuitionStatus.PAID) {
      throw new BadRequestException('Esta propina já se encontra totalmente paga.');
    }
    if (tuition.status === WamirTuitionStatus.EXEMPT) {
      throw new BadRequestException('Esta propina está isenta.');
    }

    const effectiveFine =
      dto.fineAmount !== undefined
        ? new Prisma.Decimal(dto.fineAmount)
        : new Prisma.Decimal(tuition.fineAmount);

    const netTotal = new Prisma.Decimal(tuition.amount)
      .sub(tuition.discountAmount)
      .add(effectiveFine);
    const alreadyPaid = new Prisma.Decimal(tuition.paidAmount);
    const remaining = netTotal.sub(alreadyPaid);

    if (remaining.lte(0)) {
      throw new BadRequestException('Não existe saldo remanescente por pagar nesta propina.');
    }

    const payValue =
      dto.paidAmount !== undefined && dto.paidAmount !== ''
        ? new Prisma.Decimal(dto.paidAmount)
        : remaining;

    if (payValue.lte(0)) {
      throw new BadRequestException('O valor do pagamento deve ser superior a zero.');
    }
    if (payValue.gt(remaining)) {
      throw new BadRequestException(
        `O valor informado excede o saldo em dívida (${remaining.toFixed(2)} MT).`,
      );
    }

    const newPaidAmount = alreadyPaid.add(payValue);
    const isFullyPaid = newPaidAmount.gte(netTotal);
    const isPartial = !isFullyPaid;

    const transaction = await this.treasuryService.recordTransaction({
      organizationId,
      studentId: tuition.studentId,
      type: WamirTransactionType.INCOME,
      category: WamirTransactionCategory.PROPINA,
      amount: payValue,
      paymentMethod: dto.paymentMethod,
      paymentReference: dto.paymentReference,
      proofUrl: dto.proofUrl,
      description: `${isPartial ? 'Pagamento Parcial de Propina' : 'Propina'} ${tuition.referenceMonth} — ${tuition.student.fullName} (${tuition.student.studentCode})${dto.paymentReference ? ` [Ref: ${dto.paymentReference}]` : ''}`,
    });

    const updated = await this.prisma.wamirTuition.update({
      where: { id: tuition.id },
      data: {
        fineAmount: effectiveFine,
        paidAmount: newPaidAmount,
        paymentReference: dto.paymentReference?.trim() || tuition.paymentReference,
        proofUrl: dto.proofUrl?.trim() || tuition.proofUrl,
        status: isFullyPaid ? WamirTuitionStatus.PAID : tuition.status,
        paidDate: isFullyPaid ? new Date() : tuition.paidDate,
        invoiceId: tuition.invoiceId ?? transaction.id,
      },
      include: { student: { include: { schoolClass: { include: { course: true } } } } },
    });

    return { tuition: updated, transaction, remainingAfter: netTotal.sub(newPaidAmount).toFixed(2) };
  }

  async generateInvoicePdf(
    organizationId: string,
    tuitionId: string,
  ): Promise<{ buffer: Buffer; invoiceNumber: string; filename: string }> {
    const tuition = await this.prisma.wamirTuition.findFirst({
      where: { id: tuitionId, organizationId },
      include: {
        student: { include: { schoolClass: { include: { course: true } } } },
      },
    });
    if (!tuition) {
      throw new NotFoundException('Propina não encontrada.');
    }

    let invoiceNumber =
      tuition.invoiceId && tuition.invoiceId.startsWith('FAC-WAM-')
        ? tuition.invoiceId
        : null;

    if (!invoiceNumber) {
      const existingCount = await this.prisma.wamirTuition.count({
        where: {
          organizationId,
          invoiceId: { startsWith: 'FAC-WAM-' },
        },
      });
      invoiceNumber = `FAC-WAM-${String(existingCount + 1).padStart(5, '0')}`;
      if (!tuition.invoiceId) {
        await this.prisma.wamirTuition.update({
          where: { id: tuition.id },
          data: { invoiceId: invoiceNumber },
        });
      }
    }

    const netTotal = new Prisma.Decimal(tuition.amount)
      .sub(tuition.discountAmount)
      .add(tuition.fineAmount);
    const remaining = netTotal.sub(tuition.paidAmount);

    const html = this.exportService.wrapCorporateHtml(
      'Wamir International School — Vilankulo (Em frente ao campo polivalente)',
      `Factura N.º ${invoiceNumber}`,
      `
        <div class="box">
          <p><strong>Factura N.º:</strong> ${invoiceNumber}</p>
          <p><strong>Aluno:</strong> ${tuition.student.fullName} (${tuition.student.studentCode})</p>
          <p><strong>Curso:</strong> ${tuition.student.schoolClass.course.name}</p>
          <p><strong>Turma:</strong> ${tuition.student.schoolClass.name}${tuition.student.schoolClass.shift ? ` (${tuition.student.schoolClass.shift})` : ''} — ${tuition.student.schoolClass.academicYear}</p>
          <p><strong>Encarregado de Educação:</strong> ${tuition.student.guardianName} — ${tuition.student.guardianPhone}</p>
          <p><strong>Mês de Referência:</strong> ${tuition.referenceMonth}</p>
          <p><strong>Data de Vencimento:</strong> ${this.exportService.formatDateMZ(tuition.dueDate)}</p>
          <p><strong>Estado:</strong> ${TUITION_STATUS_PT[tuition.status]}</p>
          <p><strong>Propina Base:</strong> ${this.exportService.formatCurrencyMT(tuition.amount.toString())}</p>
          ${new Prisma.Decimal(tuition.discountAmount).gt(0) ? `<p><strong>Desconto / Bolsa:</strong> -${this.exportService.formatCurrencyMT(tuition.discountAmount.toString())}</p>` : ''}
          ${new Prisma.Decimal(tuition.fineAmount).gt(0) ? `<p><strong>Multa por Atraso:</strong> +${this.exportService.formatCurrencyMT(tuition.fineAmount.toString())}</p>` : ''}
          ${new Prisma.Decimal(tuition.paidAmount).gt(0) ? `<p><strong>Valor Já Pago:</strong> ${this.exportService.formatCurrencyMT(tuition.paidAmount.toString())}</p>` : ''}
          ${tuition.paymentReference ? `<p><strong>Referência Pagamento:</strong> ${tuition.paymentReference}</p>` : ''}
          ${tuition.paidDate ? `<p><strong>Data de Liquidação:</strong> ${this.exportService.formatDateMZ(tuition.paidDate)}</p>` : ''}
          <p style="font-size:15px; margin-top:12px;"><strong>Valor a Pagar:</strong> ${this.exportService.formatCurrencyMT(remaining.gt(0) ? remaining.toString() : netTotal.toString())}</p>
        </div>
      `,
    );

    const buffer = await this.exportService.generatePdfFromHtml(html);
    const filename = buildDocumentFilename(
      ['Fatura-Propina', tuition.referenceMonth, tuition.student.fullName, tuition.student.studentCode],
      'pdf',
    );
    return { buffer, invoiceNumber, filename };
  }

  async exemptTuition(organizationId: string, tuitionId: string) {
    const tuition = await this.prisma.wamirTuition.findFirst({
      where: { id: tuitionId, organizationId },
    });
    if (!tuition) {
      throw new NotFoundException('Propina não encontrada.');
    }
    if (tuition.status === WamirTuitionStatus.PAID) {
      throw new BadRequestException('Não é possível isentar uma propina já paga.');
    }

    return this.prisma.wamirTuition.update({
      where: { id: tuition.id },
      data: { status: WamirTuitionStatus.EXEMPT },
    });
  }
}
