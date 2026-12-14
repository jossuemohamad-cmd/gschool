import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  WamirStudentStatus,
  WamirTransactionCategory,
  WamirTransactionType,
  WamirTuitionStatus,
} from '@prisma/client';
import { DocumentsExportService } from '../../../core/documents-export/documents-export.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { WamirTreasuryService } from '../treasury/treasury.service';
import type { GenerateTuitionsDto } from './tuition.dto';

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
        await this.prisma.wamirTuition.create({
          data: {
            organizationId,
            studentId: student.id,
            referenceMonth: dto.referenceMonth,
            amount: student.schoolClass.monthlyTuitionFee,
            dueDate,
            status: WamirTuitionStatus.PENDING,
          },
        });
        created += 1;
      }
    }

    return { created };
  }

  async payTuition(
    organizationId: string,
    tuitionId: string,
    paymentMethod: string,
  ) {
    const tuition = await this.prisma.wamirTuition.findFirst({
      where: { id: tuitionId, organizationId },
      include: { student: true },
    });
    if (!tuition) {
      throw new NotFoundException('Propina não encontrada.');
    }
    if (tuition.status === WamirTuitionStatus.PAID) {
      throw new BadRequestException('Esta propina já se encontra paga.');
    }
    if (tuition.status === WamirTuitionStatus.EXEMPT) {
      throw new BadRequestException('Esta propina está isenta.');
    }

    const transaction = await this.treasuryService.recordTransaction({
      organizationId,
      studentId: tuition.studentId,
      type: WamirTransactionType.INCOME,
      category: WamirTransactionCategory.PROPINA,
      amount: new Prisma.Decimal(tuition.amount),
      paymentMethod,
      description: `Propina ${tuition.referenceMonth} — ${tuition.student.fullName} (${tuition.student.studentCode})`,
    });

    const updated = await this.prisma.wamirTuition.update({
      where: { id: tuition.id },
      data: {
        status: WamirTuitionStatus.PAID,
        paidDate: new Date(),
        invoiceId: tuition.invoiceId ?? transaction.id,
      },
      include: { student: { include: { schoolClass: { include: { course: true } } } } },
    });

    return { tuition: updated, transaction };
  }

  async generateInvoicePdf(
    organizationId: string,
    tuitionId: string,
  ): Promise<{ buffer: Buffer; invoiceNumber: string }> {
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
          ${tuition.paidDate ? `<p><strong>Data de Liquidação:</strong> ${this.exportService.formatDateMZ(tuition.paidDate)}</p>` : ''}
          <p style="font-size:15px; margin-top:12px;"><strong>Valor a Pagar:</strong> ${this.exportService.formatCurrencyMT(tuition.amount.toString())}</p>
        </div>
      `,
    );

    const buffer = await this.exportService.generatePdfFromHtml(html);
    return { buffer, invoiceNumber };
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
