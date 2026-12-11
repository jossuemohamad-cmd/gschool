import { Module } from '@nestjs/common';
import {
  ReiArchiveController,
  ReiArchiveService,
} from './archive/archive.controller';
import {
  ReiAssetsController,
  ReiAssetsService,
} from './assets/assets.controller';
import { ReiBranchesController } from './branches/branches.controller';
import { ReiBranchesService } from './branches/branches.service';
import { ReiCrmContractsController } from './crm-contracts/crm-contracts.controller';
import { ReiCrmContractsService } from './crm-contracts/crm-contracts.service';
import {
  ReiDashboardController,
  ReiDashboardService,
} from './dashboard/dashboard.controller';
import { ReiFinanceController } from './finance/finance.controller';
import { ReiFinanceService } from './finance/finance.service';
import { ReiHrController } from './hr/hr.controller';
import { ReiHrService } from './hr/hr.service';
import {
  ReiIncidentsController,
  ReiIncidentsService,
} from './incidents/incidents.controller';
import { ReiOperationsController } from './operations/operations.controller';
import { ReiOperationsService } from './operations/operations.service';
import {
  ReiPayrollController,
  ReiPayrollService,
} from './payroll/payroll.controller';
import {
  ReiSupervisionController,
  ReiSupervisionService,
} from './supervision/supervision.controller';
import {
  ReiTendersController,
  ReiTendersService,
} from './tenders/tenders.controller';
import {
  ReiTrainingController,
  ReiTrainingService,
} from './training/training.controller';

@Module({
  controllers: [
    ReiBranchesController,
    ReiHrController,
    ReiCrmContractsController,
    ReiOperationsController,
    ReiFinanceController,
    ReiDashboardController,
    ReiSupervisionController,
    ReiIncidentsController,
    ReiAssetsController,
    ReiTendersController,
    ReiPayrollController,
    ReiTrainingController,
    ReiArchiveController,
  ],
  providers: [
    ReiBranchesService,
    ReiHrService,
    ReiCrmContractsService,
    ReiOperationsService,
    ReiFinanceService,
    ReiDashboardService,
    ReiSupervisionService,
    ReiIncidentsService,
    ReiAssetsService,
    ReiTendersService,
    ReiPayrollService,
    ReiTrainingService,
    ReiArchiveService,
  ],
})
export class ReiSegurancaModule {}
