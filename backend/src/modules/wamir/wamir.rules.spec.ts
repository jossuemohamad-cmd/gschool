import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma, WamirDocumentType } from '@prisma/client';
import type { DocumentsExportService } from '../../core/documents-export/documents-export.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { WamirClassesService } from './classes/classes.service';
import { WamirStudentsService } from './students/students.service';
import { WamirTreasuryService } from './treasury/treasury.service';

describe('Wamir International School — Regras de Negócio Obrigatórias', () => {
  const prisma = {
    wamirCashRegister: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    wamirTransaction: {
      count: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
    },
    wamirCourse: {
      findFirst: jest.fn(),
    },
    wamirClass: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    wamirStudent: {
      count: jest.fn(),
      create: jest.fn(),
    },
  } as unknown as PrismaService;

  const exportService = {} as DocumentsExportService;
  const classesService = new WamirClassesService(prisma);
  const treasuryService = new WamirTreasuryService(prisma, exportService);
  const studentsService = new WamirStudentsService(prisma, treasuryService, exportService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deve bloquear inscrição sem upload de BI/Cédula ou Foto tipo passe', async () => {
    await expect(
      studentsService.enroll('org-wamir', {
        fullName: 'Ana Mucavel',
        birthDate: '2015-05-10',
        idDocumentType: WamirDocumentType.BI,
        idDocumentNumber: '110100123456A',
        idDocumentUrl: '',
        photoUrl: '/api/storage/files/org-wamir/foto.jpg',
        guardianName: 'Carlos Mucavel',
        guardianPhone: '841234567',
        classId: 'class-1',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('deve bloquear movimento manual de caixa quando não há Caixa Diário aberto', async () => {
    (prisma.wamirCashRegister.findFirst as jest.Mock).mockResolvedValue(null);

    await expect(
      treasuryService.createManualTransaction('org-wamir', {
        type: 'EXPENSE',
        category: 'MATERIAL',
        amount: '500.00',
        paymentMethod: 'Numerário',
        description: 'Compra de marcadores',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('deve lançar automaticamente taxa de inscrição de 250.00 MT quando caixa está aberto', async () => {
    (prisma.wamirClass.findFirst as jest.Mock).mockResolvedValue({
      id: 'class-1',
      name: '1ª Classe A',
    });
    (prisma.wamirCashRegister.findFirst as jest.Mock).mockResolvedValue({
      id: 'cash-1',
      status: 'OPEN',
    });
    (prisma.wamirStudent.count as jest.Mock).mockResolvedValue(0);
    (prisma.wamirStudent.create as jest.Mock).mockResolvedValue({
      id: 'student-1',
      studentCode: 'WAM-0001',
      fullName: 'Ana Mucavel',
      enrollmentFeePaid: true,
    });
    (prisma.wamirTransaction.count as jest.Mock).mockResolvedValue(0);
    (prisma.wamirTransaction.create as jest.Mock).mockImplementation(
      ({ data }: { data: { amount: Prisma.Decimal; receiptNumber: string } }) =>
        Promise.resolve({ id: 'tx-1', ...data }),
    );

    const result = await studentsService.enroll('org-wamir', {
      fullName: 'Ana Mucavel',
      birthDate: '2015-05-10',
      idDocumentType: WamirDocumentType.CEDULA,
      idDocumentNumber: 'CED-9988',
      idDocumentUrl: '/api/storage/files/org-wamir/doc.pdf',
      photoUrl: '/api/storage/files/org-wamir/foto.jpg',
      guardianName: 'Carlos Mucavel',
      guardianPhone: '841234567',
      classId: 'class-1',
      payEnrollmentNow: true,
    });

    expect(result.enrollmentTransaction).toBeTruthy();
    expect(result.enrollmentTransaction?.amount.toString()).toBe('250');
    expect(result.enrollmentTransaction?.receiptNumber).toBe('REC-WAM-00001');
  });

  it('deve bloquear criação de turma vinculada a curso inexistente ou de outra organização', async () => {
    (prisma.wamirCourse.findFirst as jest.Mock).mockResolvedValue(null);

    await expect(
      classesService.create('org-wamir', {
        courseId: 'curso-inexistente',
        name: 'Turma A',
        academicYear: 2026,
      }),
    ).rejects.toThrow(NotFoundException);
  });
});
