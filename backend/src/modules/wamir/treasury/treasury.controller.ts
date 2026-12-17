import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { WamirTransactionCategory, WamirTransactionType } from '@prisma/client';
import type { Response } from 'express';
import { Auditable } from '../../../core/audit/audit.interceptor';
import {
  type AuthenticatedUserPayload,
  CurrentUser,
} from '../../../core/auth/decorators/current-user.decorator';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { CreateWamirTransactionDto, OpenCashRegisterDto } from './treasury.dto';
import { WamirTreasuryService } from './treasury.service';

@Controller('wamir/treasury')
export class WamirTreasuryController {
  constructor(private readonly treasuryService: WamirTreasuryService) {}

  @Get('cash-register/current')
  getCurrent(@CurrentOrg() organizationId: string) {
    return this.treasuryService.getCurrentCashRegister(organizationId);
  }

  @Post('cash-register/open')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirCashRegister')
  openCashRegister(
    @CurrentOrg() organizationId: string,
    @CurrentUser() user: AuthenticatedUserPayload,
    @Body() dto: OpenCashRegisterDto,
  ) {
    return this.treasuryService.openCashRegister(organizationId, user.sub, dto);
  }

  @Post('cash-register/close')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirCashRegister')
  closeCashRegister(
    @CurrentOrg() organizationId: string,
    @CurrentUser() user: AuthenticatedUserPayload,
  ) {
    return this.treasuryService.closeCashRegister(organizationId, user.sub);
  }

  @Get('transactions')
  listTransactions(
    @CurrentOrg() organizationId: string,
    @Query('type') type?: WamirTransactionType,
    @Query('category') category?: WamirTransactionCategory,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.treasuryService.listTransactions(organizationId, {
      type,
      category,
      from,
      to,
    });
  }

  @Post('transactions')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirTransaction')
  createTransaction(
    @CurrentOrg() organizationId: string,
    @Body() dto: CreateWamirTransactionDto,
  ) {
    return this.treasuryService.createManualTransaction(organizationId, dto);
  }

  @Get('transactions/:id/receipt')
  async downloadReceipt(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { buffer, filename } = await this.treasuryService.generateReceiptPdf(organizationId, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  }

  @Get('reports/:reportType')
  async exportReport(
    @CurrentOrg() organizationId: string,
    @Param('reportType')
    reportType: 'daily' | 'monthly' | 'annual' | 'by-category' | 'by-class',
    @Query('format') format: 'pdf' | 'xlsx' = 'pdf',
    @Query('date') date: string | undefined,
    @Query('month') month: string | undefined,
    @Query('year') year: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.treasuryService.exportReport(
      organizationId,
      reportType,
      format,
      { date, month, year },
    );
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.buffer);
  }
}
