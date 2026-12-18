import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import {
  BatchAttendanceDto,
  CreateWamirInventoryDto,
  CreateWamirTrainerDto,
  PayTrainerDto,
  SellInventoryItemDto,
  UpdateWamirInventoryDto,
  UpdateWamirTrainerDto,
} from './school-ops.dto';
import { WamirSchoolOpsService } from './school-ops.service';

@Controller('wamir/ops')
export class WamirSchoolOpsController {
  constructor(private readonly opsService: WamirSchoolOpsService) {}

  // ---- Assiduidade ----
  @Get('attendance')
  listAttendance(
    @CurrentOrg() organizationId: string,
    @Query('classId') classId?: string,
    @Query('date') date?: string,
  ) {
    return this.opsService.listAttendance(organizationId, { classId, date });
  }

  @Post('attendance/batch')
  @Roles('ADMIN_ESCOLA', 'DIRECTOR_ESCOLA', 'TESOURARIA')
  @Auditable('WamirAttendance')
  saveBatchAttendance(
    @CurrentOrg() organizationId: string,
    @Body() dto: BatchAttendanceDto,
  ) {
    return this.opsService.saveBatchAttendance(organizationId, dto);
  }

  // ---- Formadores ----
  @Get('trainers')
  listTrainers(@CurrentOrg() organizationId: string) {
    return this.opsService.listTrainers(organizationId);
  }

  @Post('trainers')
  @Roles('ADMIN_ESCOLA', 'DIRECTOR_ESCOLA')
  @Auditable('WamirTrainer')
  createTrainer(
    @CurrentOrg() organizationId: string,
    @Body() dto: CreateWamirTrainerDto,
  ) {
    return this.opsService.createTrainer(organizationId, dto);
  }

  @Patch('trainers/:id')
  @Roles('ADMIN_ESCOLA', 'DIRECTOR_ESCOLA')
  @Auditable('WamirTrainer')
  updateTrainer(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateWamirTrainerDto,
  ) {
    return this.opsService.updateTrainer(organizationId, id, dto);
  }

  @Post('trainers/:id/pay')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirTrainer')
  payTrainer(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: PayTrainerDto,
  ) {
    return this.opsService.payTrainer(organizationId, id, dto);
  }

  // ---- Inventário ----
  @Get('inventory')
  listInventory(@CurrentOrg() organizationId: string) {
    return this.opsService.listInventory(organizationId);
  }

  @Post('inventory')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirInventoryItem')
  createInventoryItem(
    @CurrentOrg() organizationId: string,
    @Body() dto: CreateWamirInventoryDto,
  ) {
    return this.opsService.createInventoryItem(organizationId, dto);
  }

  @Patch('inventory/:id')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirInventoryItem')
  updateInventoryItem(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateWamirInventoryDto,
  ) {
    return this.opsService.updateInventoryItem(organizationId, id, dto);
  }

  @Get('inventory/assign')
  listMaterialAssignments(@CurrentOrg() organizationId: string) {
    return this.opsService.listMaterialAssignments(organizationId);
  }

  @Post('inventory/assign')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA', 'DIRECTOR_ESCOLA')
  @Auditable('WamirMaterialAssignment')
  assignInventory(
    @CurrentOrg() organizationId: string,
    @Body() body: { studentId: string; itemId: string; quantity?: number; notes?: string },
  ) {
    return this.opsService.assignInventoryToStudent(organizationId, body);
  }

  @Post('inventory/:id/sell')
  @Roles('ADMIN_ESCOLA', 'TESOURARIA')
  @Auditable('WamirInventoryItem')
  sellInventoryItem(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: SellInventoryItemDto,
  ) {
    return this.opsService.sellInventoryItem(organizationId, id, dto);
  }
}
