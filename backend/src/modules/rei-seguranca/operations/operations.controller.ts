import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import {
  CreateReiPostDto,
  RecordAttendanceDto,
  UpdateReiPostStatusDto,
} from './operations.dto';
import { ReiOperationsService } from './operations.service';

@Controller('rei/operations')
export class ReiOperationsController {
  constructor(private readonly operationsService: ReiOperationsService) {}

  @Get('posts')
  findAllPosts(
    @CurrentOrg() organizationId: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.operationsService.findAllPosts(organizationId, branchId);
  }

  @Post('posts')
  @Roles('DIR_OPERACIONAL', 'DIR_ADMINISTRATIVA')
  @Auditable('ReiSecurityPost')
  createPost(@CurrentOrg() organizationId: string, @Body() dto: CreateReiPostDto) {
    return this.operationsService.createPost(organizationId, dto);
  }

  @Patch('posts/:id')
  @Roles('DIR_OPERACIONAL', 'DIR_ADMINISTRATIVA')
  @Auditable('ReiSecurityPost')
  updatePostStatus(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateReiPostStatusDto,
  ) {
    return this.operationsService.updatePostStatus(organizationId, id, dto);
  }

  @Get('attendance')
  findAttendance(
    @CurrentOrg() organizationId: string,
    @Query('date') date?: string,
    @Query('postId') postId?: string,
  ) {
    return this.operationsService.findAttendance(organizationId, { date, postId });
  }

  @Post('attendance')
  @Roles('DIR_OPERACIONAL', 'SUPERVISOR', 'DELEGACAO')
  @Auditable('ReiScheduleAttendance')
  recordAttendance(
    @CurrentOrg() organizationId: string,
    @Body() dto: RecordAttendanceDto,
  ) {
    return this.operationsService.recordAttendance(organizationId, dto);
  }
}
