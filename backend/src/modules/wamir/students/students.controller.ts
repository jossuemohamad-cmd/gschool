import { Body, Controller, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import {
  CreateWamirStudentDto,
  PayEnrollmentDto,
  UpdateWamirStudentDto,
} from './students.dto';
import {
  WamirStudentsService,
  type WamirAcademicDocumentType,
} from './students.service';

@Controller('wamir/students')
export class WamirStudentsController {
  constructor(private readonly studentsService: WamirStudentsService) {}

  @Get()
  findAll(
    @CurrentOrg() organizationId: string,
    @Query('search') search?: string,
    @Query('classId') classId?: string,
    @Query('courseId') courseId?: string,
  ) {
    return this.studentsService.findAll(organizationId, { search, classId, courseId });
  }

  @Get('guardian-statement')
  getGuardianStatement(
    @CurrentOrg() organizationId: string,
    @Query('search') search: string,
  ) {
    return this.studentsService.getGuardianStatement(organizationId, search);
  }

  @Get(':id/card')
  async downloadCard(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { buffer, filename } = await this.studentsService.generateStudentCardPdf(
      organizationId,
      id,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  }

  @Get(':id/document')
  async downloadAcademicDocument(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Query('type') type: WamirAcademicDocumentType = 'FREQUENCY',
    @Res() res: Response,
  ): Promise<void> {
    const validType: WamirAcademicDocumentType =
      type === 'INTERNSHIP' || type === 'CERTIFICATE' ? type : 'FREQUENCY';
    const { buffer, filename } = await this.studentsService.generateAcademicDocumentPdf(
      organizationId,
      id,
      validType,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  }

  @Get('cards/batch')
  async downloadBatchCards(
    @CurrentOrg() organizationId: string,
    @Query('ids') ids: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const { buffer, filename } = await this.studentsService.generateBatchBadgesPdf(
      organizationId,
      ids,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  }

  @Get(':id/extras')
  listExtras(@CurrentOrg() organizationId: string, @Param('id') id: string) {
    return this.studentsService.listStudentExtras(organizationId, id);
  }

  @Post(':id/extras')
  @Roles('ADMIN_ESCOLA', 'DIRECTOR_ESCOLA', 'TESOURARIA')
  @Auditable('WamirStudentExtra')
  addExtra(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() body: { recordType: string; title: string; details?: string; numericValue?: number },
  ) {
    return this.studentsService.addStudentExtra(organizationId, id, body);
  }

  @Get(':id')
  findOne(@CurrentOrg() organizationId: string, @Param('id') id: string) {
    return this.studentsService.findOne(organizationId, id);
  }

  @Post()
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirStudent')
  enroll(
    @CurrentOrg() organizationId: string,
    @Body() dto: CreateWamirStudentDto,
  ) {
    return this.studentsService.enroll(organizationId, dto);
  }

  @Post('portal')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirStudent')
  enrollFromPortal(
    @CurrentOrg() organizationId: string,
    @Body() dto: CreateWamirStudentDto,
  ) {
    return this.studentsService.enroll(organizationId, {
      ...dto,
      enrollmentSource: 'PORTAL',
      payEnrollmentNow: false,
      payFirstTuitionNow: false,
    });
  }

  @Post(':id/confirm-payment')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirStudent')
  confirmPayment(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: PayEnrollmentDto,
  ) {
    return this.studentsService.confirmPaymentAndActivate(
      organizationId,
      id,
      dto.paymentMethod,
    );
  }

  @Post(':id/pay-enrollment')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirStudent')
  payEnrollment(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: PayEnrollmentDto,
  ) {
    return this.studentsService.payEnrollmentFee(
      organizationId,
      id,
      dto.paymentMethod,
    );
  }

  @Patch(':id')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirStudent')
  update(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateWamirStudentDto,
  ) {
    return this.studentsService.update(organizationId, id, dto);
  }
}
