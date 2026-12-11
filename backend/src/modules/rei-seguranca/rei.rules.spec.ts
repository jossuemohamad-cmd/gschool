import { Prisma, ReiEmployeeRoleHierarchy } from '@prisma/client';
import type { DocumentsExportService } from '../../core/documents-export/documents-export.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { ReiFinanceService } from './finance/finance.service';
import { ReiHrService } from './hr/hr.service';

describe('Rei Segurança — Regras de Negócio Obrigatórias', () => {
  const prisma = {
    reiBranch: { findFirst: jest.fn() },
    reiEmployee: { count: jest.fn(), create: jest.fn() },
    reiContract: { findFirst: jest.fn() },
    reiInvoiceFinance: { findMany: jest.fn() },
    reiScheduleAttendance: { findMany: jest.fn() },
  } as unknown as PrismaService;

  const exportService = {} as DocumentsExportService;
  const hrService = new ReiHrService(prisma);
  const financeService = new ReiFinanceService(prisma, exportService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deve gerar código único padronizado RS-0001 ao cadastrar funcionário', async () => {
    (prisma.reiBranch.findFirst as jest.Mock).mockResolvedValue({ id: 'branch-1' });
    (prisma.reiEmployee.count as jest.Mock).mockResolvedValue(0);
    (prisma.reiEmployee.create as jest.Mock).mockImplementation(
      ({ data }: { data: { employeeCode: string } }) =>
        Promise.resolve({ id: 'emp-1', ...data }),
    );

    const created = await hrService.create('org-rei', {
      fullName: 'João Sitoe',
      biNumber: '110100998877B',
      biExpiryDate: '2028-10-01',
      phone: '842223344',
      address: 'Maputo',
      roleHierarchy: ReiEmployeeRoleHierarchy.VIGILANTE,
      baseSalary: '9500.00',
      branchId: 'branch-1',
      contractStart: '2026-01-01',
    });

    expect(created.employeeCode).toBe('RS-0001');
  });

  it('deve calcular rentabilidade por contrato cruzando receita facturada vs custos directos de salários', async () => {
    (prisma.reiContract.findFirst as jest.Mock).mockResolvedValue({
      id: 'ctr-1',
      referenceCode: 'CTR-2026-01',
      client: { name: 'Banco Comercial' },
      securityPosts: [{ id: 'post-1' }],
    });
    (prisma.reiInvoiceFinance.findMany as jest.Mock).mockResolvedValue([
      { amount: new Prisma.Decimal('80000.00') },
    ]);
    (prisma.reiScheduleAttendance.findMany as jest.Mock).mockResolvedValue([
      { employee: { baseSalary: new Prisma.Decimal('10000.00') } },
      { employee: { baseSalary: new Prisma.Decimal('10000.00') } },
    ]);

    const report = await financeService.getContractProfitability('org-rei', 'ctr-1');
    expect(report.totalBilled).toBe('80000.00');
    expect(report.directPayrollCost).toBe('20000.00');
    expect(report.netProfit).toBe('60000.00');
  });
});
