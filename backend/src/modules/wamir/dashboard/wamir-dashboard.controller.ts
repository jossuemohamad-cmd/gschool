import { Controller, Get, Injectable, Query } from '@nestjs/common';
import {
  Prisma,
  WamirAttendanceStatus,
  WamirCashRegisterStatus,
  WamirStudentStatus,
  WamirTransactionType,
  WamirTuitionStatus,
} from '@prisma/client';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { PrismaService } from '../../../prisma/prisma.service';

export type DashboardPeriod = 'today' | 'month' | '6m' | 'year';

function getPeriodStart(now: Date, period: DashboardPeriod): Date {
  if (period === 'today') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  if (period === '6m') {
    return new Date(now.getFullYear(), now.getMonth() - 5, 1);
  }
  if (period === 'year') {
    return new Date(now.getFullYear(), 0, 1);
  }
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

function getLastNMonthKeys(now: Date, n: number): string[] {
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return keys;
}

@Injectable()
export class WamirDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(organizationId: string, rawPeriod?: string) {
    const period: DashboardPeriod =
      rawPeriod === 'today' || rawPeriod === '6m' || rawPeriod === 'year'
        ? rawPeriod
        : 'month';

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const periodStart = getPeriodStart(now, period);
    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthKeys = getLastNMonthKeys(now, period === 'year' ? 12 : 6);

    const [
      students,
      coursesCount,
      classesCount,
      tuitions,
      transactions,
      openRegister,
      attendances,
      inventoryItems,
    ] = await Promise.all([
      this.prisma.wamirStudent.findMany({
        where: { organizationId },
        select: {
          id: true,
          studentCode: true,
          fullName: true,
          status: true,
          createdAt: true,
          schoolClass: { select: { shift: true } },
        },
      }),
      this.prisma.wamirCourse.count({ where: { organizationId, active: true } }),
      this.prisma.wamirClass.count({ where: { organizationId } }),
      this.prisma.wamirTuition.findMany({
        where: { organizationId },
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              fullName: true,
              guardianName: true,
              guardianPhone: true,
              schoolClass: { select: { name: true, course: { select: { name: true } } } },
            },
          },
        },
        orderBy: [{ dueDate: 'asc' }],
      }),
      this.prisma.wamirTransaction.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        include: {
          student: { select: { id: true, studentCode: true, fullName: true } },
        },
      }),
      this.prisma.wamirCashRegister.findFirst({
        where: { organizationId, status: WamirCashRegisterStatus.OPEN },
        include: { transactions: true },
      }),
      this.prisma.wamirAttendance.findMany({
        where: { organizationId },
        select: { studentId: true, status: true, date: true },
      }),
      this.prisma.wamirInventoryItem.findMany({
        where: { organizationId, active: true },
        orderBy: { stockQty: 'asc' },
      }),
    ]);

    // 1. Caixa diário em tempo real
    let currentCashBalance = new Prisma.Decimal(0);
    let todayIncome = new Prisma.Decimal(0);
    let todayExpense = new Prisma.Decimal(0);

    if (openRegister) {
      currentCashBalance = new Prisma.Decimal(openRegister.openingBalance);
      for (const tx of openRegister.transactions) {
        if (tx.type === WamirTransactionType.INCOME) {
          currentCashBalance = currentCashBalance.add(tx.amount);
        } else {
          currentCashBalance = currentCashBalance.sub(tx.amount);
        }
      }
    }

    for (const tx of transactions) {
      if (tx.createdAt >= todayStart) {
        if (tx.type === WamirTransactionType.INCOME) {
          todayIncome = todayIncome.add(tx.amount);
        } else {
          todayExpense = todayExpense.add(tx.amount);
        }
      }
    }

    // 2. Receitas, despesas e categorias no período
    let periodRevenue = new Prisma.Decimal(0);
    let periodExpense = new Prisma.Decimal(0);
    let prevMonthRevenue = new Prisma.Decimal(0);
    let currentMonthRevenue = new Prisma.Decimal(0);

    const catMap: Record<string, Prisma.Decimal> = {
      PROPINA: new Prisma.Decimal(0),
      INSCRICAO: new Prisma.Decimal(0),
      MATERIAL: new Prisma.Decimal(0),
      OUTROS: new Prisma.Decimal(0),
    };

    const monthBucket = new Map<
      string,
      {
        income: Prisma.Decimal;
        expense: Prisma.Decimal;
        tuitionPaid: Prisma.Decimal;
        tuitionExpected: Prisma.Decimal;
        overdueCount: number;
      }
    >();
    for (const mk of monthKeys) {
      monthBucket.set(mk, {
        income: new Prisma.Decimal(0),
        expense: new Prisma.Decimal(0),
        tuitionPaid: new Prisma.Decimal(0),
        tuitionExpected: new Prisma.Decimal(0),
        overdueCount: 0,
      });
    }

    for (const tx of transactions) {
      const txYm = `${tx.createdAt.getFullYear()}-${String(tx.createdAt.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthBucket.get(txYm);

      if (tx.type === WamirTransactionType.INCOME) {
        if (tx.createdAt >= periodStart) {
          periodRevenue = periodRevenue.add(tx.amount);
          const catKey = catMap[tx.category] ? tx.category : 'OUTROS';
          catMap[catKey] = catMap[catKey].add(tx.amount);
        }
        if (tx.createdAt >= currentMonthStart) {
          currentMonthRevenue = currentMonthRevenue.add(tx.amount);
        } else if (tx.createdAt >= prevMonthStart && tx.createdAt < currentMonthStart) {
          prevMonthRevenue = prevMonthRevenue.add(tx.amount);
        }
        if (bucket) bucket.income = bucket.income.add(tx.amount);
      } else {
        if (tx.createdAt >= periodStart) {
          periodExpense = periodExpense.add(tx.amount);
        }
        if (bucket) bucket.expense = bucket.expense.add(tx.amount);
      }
    }

    // 3. Propinas, taxa de liquidação e inadimplência prioritária
    let paidCount = 0;
    let overdueCount = 0;
    let overdueAmount = new Prisma.Decimal(0);
    const overduePriority: Array<{
      id: string;
      studentCode: string;
      studentName: string;
      guardianName: string;
      guardianPhone: string;
      courseName: string;
      referenceMonth: string;
      dueDate: string;
      remainingAmount: string;
    }> = [];

    for (const t of tuitions) {
      const net = new Prisma.Decimal(t.amount).sub(t.discountAmount).add(t.fineAmount);
      const remaining = net.sub(t.paidAmount);
      const bucket = monthBucket.get(t.referenceMonth);
      if (bucket) {
        bucket.tuitionExpected = bucket.tuitionExpected.add(net);
        if (t.status === WamirTuitionStatus.PAID) {
          bucket.tuitionPaid = bucket.tuitionPaid.add(net);
        } else if (new Prisma.Decimal(t.paidAmount).gt(0)) {
          bucket.tuitionPaid = bucket.tuitionPaid.add(t.paidAmount);
        }
      }

      if (t.status === WamirTuitionStatus.PAID) {
        paidCount += 1;
      } else if (
        t.status === WamirTuitionStatus.OVERDUE ||
        (t.status === WamirTuitionStatus.PENDING && t.dueDate < now)
      ) {
        overdueCount += 1;
        if (remaining.gt(0)) {
          overdueAmount = overdueAmount.add(remaining);
          if (bucket) bucket.overdueCount += 1;
          if (overduePriority.length < 5) {
            overduePriority.push({
              id: t.id,
              studentCode: t.student.studentCode,
              studentName: t.student.fullName,
              guardianName: t.student.guardianName,
              guardianPhone: t.student.guardianPhone,
              courseName: t.student.schoolClass.course?.name ?? '—',
              referenceMonth: t.referenceMonth,
              dueDate: t.dueDate.toISOString(),
              remainingAmount: remaining.toFixed(2),
            });
          }
        }
      }
    }

    const paidRatePct =
      tuitions.length > 0 ? Math.round((paidCount / tuitions.length) * 100) : 0;

    // 4. Assiduidade e alertas de faltas
    const totalAtt = attendances.length;
    const presentAtt = attendances.filter(
      (a) => a.status === WamirAttendanceStatus.PRESENT,
    ).length;
    const attendanceRatePct = totalAtt > 0 ? Math.round((presentAtt / totalAtt) * 100) : 100;

    const absenceByStudent = new Map<string, number>();
    for (const a of attendances) {
      if (a.status === WamirAttendanceStatus.ABSENT) {
        absenceByStudent.set(a.studentId, (absenceByStudent.get(a.studentId) ?? 0) + 1);
      }
    }

    const studentMap = new Map(students.map((s) => [s.id, s]));
    const highAbsenceStudents = Array.from(absenceByStudent.entries())
      .filter(([, count]) => count >= 3)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([sid, absences]) => {
        const st = studentMap.get(sid);
        return {
          studentId: sid,
          studentCode: st?.studentCode ?? '—',
          fullName: st?.fullName ?? 'Aluno',
          absences,
        };
      });

    // 5. Stock baixo
    const lowStockItems = inventoryItems
      .filter((item) => item.stockQty <= item.minStock)
      .slice(0, 5)
      .map((item) => ({
        id: item.id,
        sku: item.sku,
        name: item.name,
        stockQty: item.stockQty,
        minStock: item.minStock,
      }));

    // 6. Variação percentual vs mês anterior
    const revenueChangePct = prevMonthRevenue.gt(0)
      ? Math.round(
          currentMonthRevenue
            .sub(prevMonthRevenue)
            .div(prevMonthRevenue)
            .mul(100)
            .toNumber(),
        )
      : currentMonthRevenue.gt(0)
        ? 100
        : 0;

    const monthlySeries = monthKeys.map((mk) => {
      const b = monthBucket.get(mk)!;
      return {
        month: mk,
        income: Number(b.income.toFixed(2)),
        expense: Number(b.expense.toFixed(2)),
        tuitionPaid: Number(b.tuitionPaid.toFixed(2)),
        tuitionExpected: Number(b.tuitionExpected.toFixed(2)),
        overdueCount: b.overdueCount,
      };
    });

    // Sparklines 100% reais derivados da série mensal
    const sparkRevenue = monthlySeries.slice(-6).map((m) => m.income || m.tuitionPaid);
    const sparkExpense = monthlySeries.slice(-6).map((m) => m.expense);
    const sparkOverdue = monthlySeries.slice(-6).map((m) => m.overdueCount);
    const sparkNet = monthlySeries.slice(-6).map((m) => Math.max(m.income - m.expense, 0));

    const activeStudents = students.filter((s) => s.status === WamirStudentStatus.ACTIVE).length;

    return {
      generatedAt: now.toISOString(),
      period,
      cashRegister: {
        status: openRegister ? 'OPEN' : 'CLOSED',
        openedAt: openRegister?.openedAt?.toISOString() ?? null,
        openingBalance: openRegister ? new Prisma.Decimal(openRegister.openingBalance).toFixed(2) : '0.00',
        currentBalance: currentCashBalance.toFixed(2),
        todayIncome: todayIncome.toFixed(2),
        todayExpense: todayExpense.toFixed(2),
      },
      kpis: {
        periodRevenue: periodRevenue.toFixed(2),
        periodExpense: periodExpense.toFixed(2),
        revenueChangePct,
        activeStudents,
        totalStudents: students.length,
        totalCourses: coursesCount,
        totalClasses: classesCount,
        paidRatePct,
        overdueCount,
        overdueAmount: overdueAmount.toFixed(2),
        attendanceRatePct,
        highAbsenceCount: highAbsenceStudents.length,
        lowStockCount: lowStockItems.length,
      },
      sparklines: {
        revenue: sparkRevenue,
        expense: sparkExpense,
        overdue: sparkOverdue,
        netCash: sparkNet,
      },
      monthlySeries,
      revenueByCategory: [
        { category: 'Propinas', amount: Number(catMap.PROPINA.toFixed(2)) },
        { category: 'Inscrições', amount: Number(catMap.INSCRICAO.toFixed(2)) },
        { category: 'Material Escolar', amount: Number(catMap.MATERIAL.toFixed(2)) },
        { category: 'Outros Serviços', amount: Number(catMap.OUTROS.toFixed(2)) },
      ],
      overduePriority,
      recentTransactions: transactions.slice(0, 5).map((tx) => ({
        id: tx.id,
        receiptNumber: tx.receiptNumber,
        type: tx.type,
        category: tx.category,
        amount: new Prisma.Decimal(tx.amount).toFixed(2),
        paymentMethod: tx.paymentMethod,
        description: tx.description,
        studentName: tx.student?.fullName ?? null,
        createdAt: tx.createdAt.toISOString(),
      })),
      alerts: {
        lowStockItems,
        highAbsenceStudents,
      },
    };
  }
}

@Controller('wamir/dashboard')
export class WamirDashboardController {
  constructor(private readonly dashboardService: WamirDashboardService) {}

  @Get()
  getSummary(
    @CurrentOrg() organizationId: string,
    @Query('period') period?: string,
  ) {
    return this.dashboardService.getSummary(organizationId, period);
  }
}
