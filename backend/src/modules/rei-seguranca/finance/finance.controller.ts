import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { ReiFinanceStatus, ReiFinanceType } from '@prisma/client';
import type { Response } from 'express';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { CreateReiInvoiceDto } from './finance.dto';
import { ReiFinanceService } from './finance.service';

@Controller('rei/finance')
export class ReiFinanceController {
  constructor(private readonly financeService: ReiFinanceService) {}

  @Get('invoices')
  findAllInvoices(
    @CurrentOrg() organizationId: string,
    @Query('type') type?: ReiFinanceType,
    @Query('status') status?: ReiFinanceStatus,
    @Query('branchId') branchId?: string,
    @Query('contractId') contractId?: string,
  ) {
    return this.financeService.findAllInvoices(organizationId, {
      type,
      status,
      branchId,
      contractId,
    });
  }

  @Post('invoices')
  @Roles('DIR_FINANCEIRA', 'DIR_ADMINISTRATIVA')
  @Auditable('ReiInvoiceFinance')
  createInvoice(
    @CurrentOrg() organizationId: string,
    @Body() dto: CreateReiInvoiceDto,
  ) {
    return this.financeService.createInvoice(organizationId, dto);
  }

  @Post('invoices/:id/pay')
  @Roles('DIR_FINANCEIRA', 'DIR_ADMINISTRATIVA')
  @Auditable('ReiInvoiceFinance')
  markAsPaid(@CurrentOrg() organizationId: string, @Param('id') id: string) {
    return this.financeService.markAsPaid(organizationId, id);
  }

  @Get('profitability/:contractId')
  getContractProfitability(
    @CurrentOrg() organizationId: string,
    @Param('contractId') contractId: string,
  ) {
    return this.financeService.getContractProfitability(organizationId, contractId);
  }

  @Get('reports/:reportType')
  async exportReport(
    @CurrentOrg() organizationId: string,
    @Param('reportType')
    reportType:
      | 'cashflow'
      | 'debts'
      | 'payroll'
      | 'profitability'
      | 'employees'
      | 'incidents',
    @Query('format') format: 'pdf' | 'xlsx' = 'pdf',
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.financeService.exportReport(
      organizationId,
      reportType,
      format,
    );
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.buffer);
  }
}
