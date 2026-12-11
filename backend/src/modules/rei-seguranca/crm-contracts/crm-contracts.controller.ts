import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ReiContractStatus } from '@prisma/client';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import {
  CreateReiClientDto,
  CreateReiContractDto,
  UpdateReiClientDto,
  UpdateReiContractDto,
} from './crm-contracts.dto';
import { ReiCrmContractsService } from './crm-contracts.service';

@Controller('rei')
export class ReiCrmContractsController {
  constructor(private readonly crmService: ReiCrmContractsService) {}

  @Get('clients')
  findAllClients(@CurrentOrg() organizationId: string) {
    return this.crmService.findAllClients(organizationId);
  }

  @Post('clients')
  @Roles('DIR_COMERCIAL', 'DIR_ADMINISTRATIVA')
  @Auditable('ReiClient')
  createClient(@CurrentOrg() organizationId: string, @Body() dto: CreateReiClientDto) {
    return this.crmService.createClient(organizationId, dto);
  }

  @Patch('clients/:id')
  @Roles('DIR_COMERCIAL', 'DIR_ADMINISTRATIVA')
  @Auditable('ReiClient')
  updateClient(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateReiClientDto,
  ) {
    return this.crmService.updateClient(organizationId, id, dto);
  }

  @Get('contracts')
  findAllContracts(
    @CurrentOrg() organizationId: string,
    @Query('status') status?: ReiContractStatus,
  ) {
    return this.crmService.findAllContracts(organizationId, status);
  }

  @Post('contracts')
  @Roles('DIR_COMERCIAL', 'DIR_ADMINISTRATIVA')
  @Auditable('ReiContract')
  createContract(
    @CurrentOrg() organizationId: string,
    @Body() dto: CreateReiContractDto,
  ) {
    return this.crmService.createContract(organizationId, dto);
  }

  @Patch('contracts/:id')
  @Roles('DIR_COMERCIAL', 'DIR_ADMINISTRATIVA')
  @Auditable('ReiContract')
  updateContract(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateReiContractDto,
  ) {
    return this.crmService.updateContract(organizationId, id, dto);
  }
}
