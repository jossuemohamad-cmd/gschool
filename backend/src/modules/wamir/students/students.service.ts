import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  WamirTransactionCategory,
  WamirTransactionType,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { WamirTreasuryService } from '../treasury/treasury.service';
import type { CreateWamirStudentDto, UpdateWamirStudentDto } from './students.dto';

const ENROLLMENT_FEE_MT = new Prisma.Decimal('250.00');

@Injectable()
export class WamirStudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly treasuryService: WamirTreasuryService,
  ) {}

  async findAll(
    organizationId: string,
    filters: { search?: string; classId?: string; courseId?: string },
  ) {
    const where: Prisma.WamirStudentWhereInput = { organizationId };
    if (filters.classId) {
      where.classId = filters.classId;
    } else if (filters.courseId) {
      where.schoolClass = { courseId: filters.courseId };
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { studentCode: { contains: q, mode: 'insensitive' } },
        { guardianName: { contains: q, mode: 'insensitive' } },
      ];
    }

    return this.prisma.wamirStudent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        schoolClass: { include: { course: true } },
      },
    });
  }

  async findOne(organizationId: string, id: string) {
    const student = await this.prisma.wamirStudent.findFirst({
      where: { id, organizationId },
      include: {
        schoolClass: { include: { course: true } },
        tuitions: { orderBy: { referenceMonth: 'desc' } },
        transactions: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!student) {
      throw new NotFoundException('Aluno não encontrado.');
    }
    return student;
  }

  async getGuardianStatement(organizationId: string, search: string) {
    const q = search?.trim();
    if (!q) {
      throw new BadRequestException(
        'Informe o nome, telefone ou email do encarregado de educação.',
      );
    }

    const students = await this.prisma.wamirStudent.findMany({
      where: {
        organizationId,
        OR: [
          { guardianName: { contains: q, mode: 'insensitive' } },
          { guardianPhone: { contains: q, mode: 'insensitive' } },
          { guardianEmail: { contains: q, mode: 'insensitive' } },
        ],
      },
      orderBy: { fullName: 'asc' },
      include: {
        schoolClass: { include: { course: true } },
        tuitions: { orderBy: { referenceMonth: 'desc' } },
        transactions: { orderBy: { createdAt: 'desc' } },
      },
    });

    let totalPaid = new Prisma.Decimal(0);
    let totalOutstanding = new Prisma.Decimal(0);

    for (const student of students) {
      for (const tx of student.transactions) {
        if (tx.type === WamirTransactionType.INCOME) {
          totalPaid = totalPaid.add(tx.amount);
        }
      }
      for (const tuition of student.tuitions) {
        if (tuition.status === 'PENDING' || tuition.status === 'OVERDUE') {
          totalOutstanding = totalOutstanding.add(tuition.amount);
        }
      }
    }

    return {
      query: q,
      students,
      summary: {
        totalStudents: students.length,
        totalPaid: totalPaid.toFixed(2),
        totalOutstanding: totalOutstanding.toFixed(2),
      },
    };
  }

  async enroll(organizationId: string, dto: CreateWamirStudentDto) {
    if (!dto.idDocumentUrl?.trim() || !dto.photoUrl?.trim()) {
      throw new BadRequestException(
        'A inscrição exige obrigatoriamente o upload da cópia de BI/Cédula e da fotografia tipo passe.',
      );
    }

    const schoolClass = await this.prisma.wamirClass.findFirst({
      where: { id: dto.classId, organizationId },
    });
    if (!schoolClass) {
      throw new NotFoundException('Turma seleccionada não encontrada.');
    }

    const payNow = dto.payEnrollmentNow ?? true;
    if (payNow) {
      await this.treasuryService.requireOpenCashRegister(organizationId);
    }

    const count = await this.prisma.wamirStudent.count({
      where: { organizationId },
    });
    const studentCode = `WAM-${String(count + 1).padStart(4, '0')}`;

    const student = await this.prisma.wamirStudent.create({
      data: {
        organizationId,
        studentCode,
        fullName: dto.fullName.trim(),
        birthDate: new Date(dto.birthDate),
        idDocumentType: dto.idDocumentType,
        idDocumentNumber: dto.idDocumentNumber.trim(),
        idDocumentUrl: dto.idDocumentUrl.trim(),
        photoUrl: dto.photoUrl.trim(),
        guardianName: dto.guardianName.trim(),
        guardianPhone: dto.guardianPhone.trim(),
        guardianEmail: dto.guardianEmail?.trim() || null,
        classId: schoolClass.id,
        enrollmentFeePaid: payNow,
      },
      include: { schoolClass: { include: { course: true } } },
    });

    let enrollmentTransaction = null;
    if (payNow) {
      enrollmentTransaction = await this.treasuryService.recordTransaction({
        organizationId,
        studentId: student.id,
        type: WamirTransactionType.INCOME,
        category: WamirTransactionCategory.INSCRICAO,
        amount: ENROLLMENT_FEE_MT,
        paymentMethod: dto.paymentMethod?.trim() || 'Numerário',
        description: `Taxa de inscrição — ${student.fullName} (${student.studentCode})`,
      });
    }

    return {
      student,
      enrollmentTransaction,
    };
  }

  async payEnrollmentFee(
    organizationId: string,
    studentId: string,
    paymentMethod: string,
  ) {
    const student = await this.prisma.wamirStudent.findFirst({
      where: { id: studentId, organizationId },
    });
    if (!student) {
      throw new NotFoundException('Aluno não encontrado.');
    }
    if (student.enrollmentFeePaid) {
      throw new BadRequestException('A taxa de inscrição deste aluno já foi liquidada.');
    }

    const transaction = await this.treasuryService.recordTransaction({
      organizationId,
      studentId: student.id,
      type: WamirTransactionType.INCOME,
      category: WamirTransactionCategory.INSCRICAO,
      amount: ENROLLMENT_FEE_MT,
      paymentMethod,
      description: `Taxa de inscrição — ${student.fullName} (${student.studentCode})`,
    });

    const updatedStudent = await this.prisma.wamirStudent.update({
      where: { id: student.id },
      data: { enrollmentFeePaid: true },
    });

    return {
      student: updatedStudent,
      transaction,
    };
  }

  async update(organizationId: string, id: string, dto: UpdateWamirStudentDto) {
    const existing = await this.prisma.wamirStudent.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('Aluno não encontrado.');
    }

    if (dto.classId) {
      const cls = await this.prisma.wamirClass.findFirst({
        where: { id: dto.classId, organizationId },
      });
      if (!cls) throw new NotFoundException('Turma seleccionada não encontrada.');
    }

    return this.prisma.wamirStudent.update({
      where: { id: existing.id },
      data: {
        fullName: dto.fullName?.trim(),
        guardianName: dto.guardianName?.trim(),
        guardianPhone: dto.guardianPhone?.trim(),
        guardianEmail: dto.guardianEmail !== undefined ? dto.guardianEmail.trim() || null : undefined,
        classId: dto.classId,
        status: dto.status,
      },
      include: { schoolClass: { include: { course: true } } },
    });
  }
}
