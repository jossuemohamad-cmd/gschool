import { Controller, Get, Injectable, Query } from '@nestjs/common';
import {
  Prisma,
  ReiAttendanceStatus,
  ReiContractStatus,
  ReiEmployeeRoleHierarchy,
  ReiEmployeeStatus,
  ReiFinanceStatus,
  ReiFinanceType,
  ReiPayrollStatus,
  ReiPostOperationalStatus,
  ReiTenderStatus,
} from '@prisma/client';
import {
  CurrentUser,
  type AuthenticatedUserPayload,
} from '../../../core/auth/decorators/current-user.decorator';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { PrismaService } from '../../../prisma/prisma.service';

type ReiDashboardPeriod = 'today' | 'month' | '6m' | 'year';

function getPeriodStart(now: Date, period: ReiDashboardPeriod): Date {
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
export class ReiDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getExecutiveSummary(
    organizationId: string,
    user: AuthenticatedUserPayload,
    requestedBranchId?: string,
    rawPeriod?: string,
  ) {
    const period: ReiDashboardPeriod =
      rawPeriod === 'today' || rawPeriod === '6m' || rawPeriod === 'year'
        ? rawPeriod
        : 'month';

    // Verifica perfis do utilizador na organização para lock de delegação e visibilidade financeira
    const userRoles = await this.prisma.userOrganizationRole.findMany({
      where: { userId: user.sub, organizationId },
      select: { roleCode: true, branchId: true },
    });

    const roleCodes = new Set(userRoles.map((r) => r.roleCode));
    const isExecutive =
      user.isHoldingAdmin || roleCodes.has('DIRECTOR_EXECUTIVO');
    const canViewFinancials =
      isExecutive ||
      roleCodes.has('DIR_FINANCEIRA') ||
      roleCodes.has('DIR_COMERCIAL');

    const delegationRole = userRoles.find(
      (r) => r.roleCode === 'DELEGACAO' && r.branchId,
    );
    const lockedBranchId = !isExecutive && delegationRole?.branchId
      ? delegationRole.branchId
      : null;
    const branchId = lockedBranchId ?? (requestedBranchId || undefined);

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const periodStart = getPeriodStart(now, period);
    const in60Days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
    const monthKeys = getLastNMonthKeys(now, period === 'year' ? 12 : 6);

    const [
      totalGuards,
      totalEmployees,
      biExpiringCount,
      totalClients,
      contracts,
      activePosts,
      branches,
      invoices,
      pendingPayrolls,
      incidents,
      tendersInPrep,
      todayAttendances,
    ] = await Promise.all([
      this.prisma.reiEmployee.count({
        where: {
          organizationId,
          roleHierarchy: ReiEmployeeRoleHierarchy.VIGILANTE,
          status: ReiEmployeeStatus.ACTIVO,
          branchId,
        },
      }),
      this.prisma.reiEmployee.count({
        where: { organizationId, branchId },
      }),
      this.prisma.reiEmployee.count({
        where: {
          organizationId,
          branchId,
          status: ReiEmployeeStatus.ACTIVO,
          biExpiryDate: { lte: in60Days },
        },
      }),
      this.prisma.reiClient.count({ where: { organizationId } }),
      this.prisma.reiContract.findMany({
        where: { organizationId },
        include: { client: { select: { id: true, name: true } } },
        orderBy: { monthlyValue: 'desc' },
      }),
      this.prisma.reiSecurityPost.count({
        where: {
          organizationId,
          operationalStatus: ReiPostOperationalStatus.ACTIVO,
          branchId,
        },
      }),
      this.prisma.reiBranch.findMany({
        where: { organizationId, id: branchId },
        include: { _count: { select: { employees: true, securityPosts: true } } },
        orderBy: { name: 'asc' },
      }),
      this.prisma.reiInvoiceFinance.findMany({
        where: { organizationId, branchId },
        orderBy: { dueDate: 'desc' },
      }),
      this.prisma.reiPayroll.count({
        where: {
          organizationId,
          status: ReiPayrollStatus.PENDING,
          employee: branchId ? { branchId } : undefined,
        },
      }),
      this.prisma.reiIncident.findMany({
        where: {
          organizationId,
          post: branchId ? { branchId } : undefined,
        },
        include: { post: { select: { name: true, province: true } } },
        orderBy: { occurredAt: 'desc' },
      }),
      this.prisma.reiTender.count({
        where: { organizationId, status: ReiTenderStatus.EM_PREPARACAO },
      }),
      this.prisma.reiScheduleAttendance.findMany({
        where: {
          organizationId,
          date: { gte: todayStart, lte: todayEnd },
          post: branchId ? { branchId } : undefined,
        },
        select: { status: true },
      }),
    ]);

    const activeContractsList = contracts.filter(
      (c) => c.status !== ReiContractStatus.ENCERRADO,
    );
    const expiringContracts = activeContractsList.filter(
      (c) => c.endDate <= in60Days,
    ).length;

    // Séries mensais reais
    const monthBucket = new Map<
      string,
      { revenue: Prisma.Decimal; expense: Prisma.Decimal; incidents: number }
    >();
    for (const mk of monthKeys) {
      monthBucket.set(mk, {
        revenue: new Prisma.Decimal(0),
        expense: new Prisma.Decimal(0),
        incidents: 0,
      });
    }

    let periodRevenue = new Prisma.Decimal(0);
    let periodExpense = new Prisma.Decimal(0);
    let clientDebts = new Prisma.Decimal(0);

    for (const inv of invoices) {
      const refDate = inv.paidDate ?? inv.dueDate;
      const ym = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthBucket.get(ym);

      if (inv.type === ReiFinanceType.REVENUE) {
        if (bucket) bucket.revenue = bucket.revenue.add(inv.amount);
        if (refDate >= periodStart && inv.status === ReiFinanceStatus.PAID) {
          periodRevenue = periodRevenue.add(inv.amount);
        }
        if (
          inv.status === ReiFinanceStatus.OVERDUE ||
          (inv.status === ReiFinanceStatus.PENDING && inv.dueDate < now)
        ) {
          clientDebts = clientDebts.add(inv.amount);
        }
      } else {
        if (bucket) bucket.expense = bucket.expense.add(inv.amount);
        if (refDate >= periodStart) {
          periodExpense = periodExpense.add(inv.amount);
        }
      }
    }

    let periodIncidents = 0;
    for (const inc of incidents) {
      if (inc.occurredAt >= periodStart) periodIncidents += 1;
      const ym = `${inc.occurredAt.getFullYear()}-${String(inc.occurredAt.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthBucket.get(ym);
      if (bucket) bucket.incidents += 1;
    }

    // Cobertura de presenças hoje
    const todayAttendance = {
      present: todayAttendances.filter((a) => a.status === ReiAttendanceStatus.PRESENT).length,
      absent: todayAttendances.filter((a) => a.status === ReiAttendanceStatus.ABSENT).length,
      substituted: todayAttendances.filter(
        (a) => a.status === ReiAttendanceStatus.SUBSTITUTED,
      ).length,
      total: todayAttendances.length,
    };

    // Contratos por modalidade
    const secTotals: Record<string, { value: Prisma.Decimal; count: number }> = {
      ARMADA: { value: new Prisma.Decimal(0), count: 0 },
      MISTA: { value: new Prisma.Decimal(0), count: 0 },
      NAO_ARMADA: { value: new Prisma.Decimal(0), count: 0 },
    };
    for (const c of activeContractsList) {
      const entry = secTotals[c.securityType] ?? secTotals.NAO_ARMADA;
      entry.value = entry.value.add(c.monthlyValue);
      entry.count += 1;
    }

    const monthlySeries = monthKeys.map((mk) => {
      const b = monthBucket.get(mk)!;
      return {
        month: mk,
        revenue: canViewFinancials ? Number(b.revenue.toFixed(2)) : 0,
        expense: canViewFinancials ? Number(b.expense.toFixed(2)) : 0,
        incidents: b.incidents,
      };
    });

    const sparkRevenue = monthlySeries.slice(-6).map((m) => m.revenue);
    const sparkExpense = monthlySeries.slice(-6).map((m) => m.expense);
    const sparkIncidents = monthlySeries.slice(-6).map((m) => m.incidents);

    return {
      generatedAt: now.toISOString(),
      period,
      lockedBranchId,
      canViewFinancials,
      totalGuards,
      totalEmployees,
      biExpiringCount,
      totalClients,
      activeContracts: activeContractsList.length,
      activePosts,
      totalBranches: branches.length,
      monthlyRevenue: canViewFinancials ? periodRevenue.toFixed(2) : '0.00',
      monthlyExpense: canViewFinancials ? periodExpense.toFixed(2) : '0.00',
      netProfit: canViewFinancials ? periodRevenue.sub(periodExpense).toFixed(2) : '0.00',
      clientDebts: canViewFinancials ? clientDebts.toFixed(2) : '0.00',
      pendingPayrolls: canViewFinancials ? pendingPayrolls : 0,
      monthlyIncidents: periodIncidents,
      tendersInPrep,
      expiringContracts,
      todayAttendance,
      sparklines: {
        revenue: sparkRevenue,
        expense: sparkExpense,
        incidents: sparkIncidents,
      },
      monthlySeries,
      contractsByType: [
        {
          type: 'Segurança Armada',
          monthlyValue: canViewFinancials ? Number(secTotals.ARMADA.value.toFixed(2)) : 0,
          count: secTotals.ARMADA.count,
        },
        {
          type: 'Segurança Mista',
          monthlyValue: canViewFinancials ? Number(secTotals.MISTA.value.toFixed(2)) : 0,
          count: secTotals.MISTA.count,
        },
        {
          type: 'Não Armada',
          monthlyValue: canViewFinancials ? Number(secTotals.NAO_ARMADA.value.toFixed(2)) : 0,
          count: secTotals.NAO_ARMADA.count,
        },
      ],
      topContracts: canViewFinancials
        ? activeContractsList.slice(0, 4).map((c) => ({
            id: c.id,
            referenceCode: c.referenceCode,
            clientName: c.client.name,
            guardsCount: c.guardsCount,
            monthlyValue: new Prisma.Decimal(c.monthlyValue).toFixed(2),
            endDate: c.endDate.toISOString(),
            expiringSoon: c.endDate <= in60Days,
          }))
        : [],
      recentIncidents: incidents.slice(0, 4).map((inc) => ({
        id: inc.id,
        title: inc.description,
        severity: inc.severity,
        postName: inc.post.name,
        province: inc.post.province,
        occurredAt: inc.occurredAt.toISOString(),
      })),
      branchCoverage: branches.map((b) => ({
        id: b.id,
        name: b.name,
        province: b.province,
        postsCount: b._count.securityPosts,
        employeesCount: b._count.employees,
      })),
    };
  }
}

@Controller('rei/dashboard')
export class ReiDashboardController {
  constructor(private readonly dashboardService: ReiDashboardService) {}

  @Get()
  getSummary(
    @CurrentOrg() organizationId: string,
    @CurrentUser() user: AuthenticatedUserPayload,
    @Query('branchId') branchId?: string,
    @Query('period') period?: string,
  ) {
    return this.dashboardService.getExecutiveSummary(
      organizationId,
      user,
      branchId,
      period,
    );
  }
}
