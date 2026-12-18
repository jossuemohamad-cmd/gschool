import { Body, Controller, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { WamirTuitionStatus } from '@prisma/client';
import type { Response } from 'express';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { ApplyFinesDto, GenerateTuitionsDto, PayTuitionDto } from './tuition.dto';
import { WamirTuitionService } from './tuition.service';

@Controller('wamir/tuition')
export class WamirTuitionController {
  constructor(private readonly tuitionService: WamirTuitionService) {}

  @Get('settings')
  getSettings(@CurrentOrg() organizationId: string) {
    return this.tuitionService.getSettings(organizationId);
  }

  @Patch('settings')
  @Roles('ADMIN_ESCOLA', 'DIRECTOR_ESCOLA', 'TESOURARIA')
  @Auditable('WamirSettings')
  updateSettings(
    @CurrentOrg() organizationId: string,
    @Body()
    body: {
      defaultFinePercent?: number;
      alertDaysBeforeDue?: number;
      fineDaysAfterDue?: number;
      customStaffRoles?: string[];
      tuitionCategories?: string[];
    },
  ) {
    return this.tuitionService.updateSettings(organizationId, body);
  }

  @Get()
  findAll(
    @CurrentOrg() organizationId: string,
    @Query('referenceMonth') referenceMonth?: string,
    @Query('classId') classId?: string,
    @Query('courseId') courseId?: string,
    @Query('status') status?: WamirTuitionStatus,
    @Query('studentId') studentId?: string,
  ) {
    return this.tuitionService.findAll(organizationId, {
      referenceMonth,
      classId,
      courseId,
      status,
      studentId,
    });
  }

  @Post('generate')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirTuition')
  generate(
    @CurrentOrg() organizationId: string,
    @Body() dto: GenerateTuitionsDto,
  ) {
    return this.tuitionService.generateMonthlyTuitions(organizationId, dto);
  }

  @Post('apply-fines')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirTuition')
  applyFines(
    @CurrentOrg() organizationId: string,
    @Body() dto: ApplyFinesDto,
  ) {
    return this.tuitionService.applyOverdueFines(organizationId, dto.finePercent ?? 10);
  }

  @Get(':id/invoice')
  async downloadInvoice(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { buffer, filename } = await this.tuitionService.generateInvoicePdf(
      organizationId,
      id,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  }

  @Post(':id/pay')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirTuition')
  pay(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: PayTuitionDto,
  ) {
    return this.tuitionService.payTuition(organizationId, id, dto);
  }

  @Patch(':id/exempt')
  @Roles('ADMIN_ESCOLA', 'DIRECTOR_ESCOLA')
  @Auditable('WamirTuition')
  exempt(@CurrentOrg() organizationId: string, @Param('id') id: string) {
    return this.tuitionService.exemptTuition(organizationId, id);
  }
}
