import { Controller, Get, Injectable, Query } from '@nestjs/common';
import {
  Prisma,
  ReiContractStatus,
  ReiEmployeeRoleHierarchy,
  ReiEmployeeStatus,
  ReiFinanceStatus,
  ReiFinanceType,
  ReiPayrollStatus,
  ReiPostOperationalStatus,
  ReiTenderStatus,
} from '@prisma/client';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class ReiDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getExecutiveSummary(organizationId: string, branchId?: string) {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const in60Days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

    const [
      totalGuards,
      totalEmployees,
      totalClients,
      activeContracts,
      activePosts,
      totalBranches,
      invoices,
      pendingPayrolls,
      monthlyIncidents,
      tendersInPrep,
      expiringContracts,
    ] = await Promise.all([
      this.prisma.reiEmployee.count({
        where: {
          organizationId,
          roleHierarchy: ReiEmployeeRoleHierarchy.VIGILANTE,
          status: ReiEmployeeStatus.ACTIVO,
          branchId: branchId ?? undefined,
        },
      }),
      this.prisma.reiEmployee.count({
        where: { organizationId, branchId: branchId ?? undefined },
      }),
      this.prisma.reiClient.count({ where: { organizationId } }),
      this.prisma.reiContract.count({
        where: { organizationId, status: ReiContractStatus.ACTIVO },
      }),
      this.prisma.reiSecurityPost.count({
        where: {
          organizationId,
          operationalStatus: ReiPostOperationalStatus.ACTIVO,
          branchId: branchId ?? undefined,
        },
      }),
      this.prisma.reiBranch.count({ where: { organizationId } }),
      this.prisma.reiInvoiceFinance.findMany({
        where: { organizationId, branchId: branchId ?? undefined },
      }),
      this.prisma.reiPayroll.count({
        where: {
          organizationId,
          status: ReiPayrollStatus.PENDING,
          employee: branchId ? { branchId } : undefined,
        },
      }),
      this.prisma.reiIncident.count({
        where: {
          organizationId,
          occurredAt: { gte: monthStart },
          post: branchId ? { branchId } : undefined,
        },
      }),
      this.prisma.reiTender.count({
        where: { organizationId, status: ReiTenderStatus.EM_PREPARACAO },
      }),
      this.prisma.reiContract.count({
        where: {
          organizationId,
          status: ReiContractStatus.ACTIVO,
          endDate: { lte: in60Days },
        },
      }),
    ]);

    let monthlyRevenue = new Prisma.Decimal(0);
    let monthlyExpense = new Prisma.Decimal(0);
    let clientDebts = new Prisma.Decimal(0);

    for (const inv of invoices) {
      const isCurrentMonth = inv.createdAt >= monthStart;
      if (inv.type === ReiFinanceType.REVENUE) {
        if (isCurrentMonth && inv.status === ReiFinanceStatus.PAID) {
          monthlyRevenue = monthlyRevenue.add(inv.amount);
        }
        if (
          inv.status === ReiFinanceStatus.OVERDUE ||
          (inv.status === ReiFinanceStatus.PENDING && inv.dueDate < now)
        ) {
          clientDebts = clientDebts.add(inv.amount);
        }
      } else if (isCurrentMonth) {
        monthlyExpense = monthlyExpense.add(inv.amount);
      }
    }

    return {
      totalGuards,
      totalEmployees,
      totalClients,
      activeContracts,
      activePosts,
      totalBranches,
      monthlyRevenue: monthlyRevenue.toFixed(2),
      monthlyExpense: monthlyExpense.toFixed(2),
      netProfit: monthlyRevenue.sub(monthlyExpense).toFixed(2),
      clientDebts: clientDebts.toFixed(2),
      pendingPayrolls,
      monthlyIncidents,
      tendersInPrep,
      expiringContracts,
    };
  }
}

@Controller('rei/dashboard')
export class ReiDashboardController {
  constructor(private readonly dashboardService: ReiDashboardService) {}

  @Get()
  getSummary(
    @CurrentOrg() organizationId: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.dashboardService.getExecutiveSummary(organizationId, branchId);
  }
}
