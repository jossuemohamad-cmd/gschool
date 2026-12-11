import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
} from 'class-validator';
import { ReiFinanceStatus, ReiFinanceType } from '@prisma/client';

export class CreateReiInvoiceDto {
  @IsEnum(ReiFinanceType, { message: 'Tipo inválido (REVENUE ou EXPENSE).' })
  type!: ReiFinanceType;

  @IsString({ message: 'A categoria é obrigatória.' })
  @IsNotEmpty({ message: 'A categoria é obrigatória.' })
  category!: string;

  @IsOptional()
  @IsString({ message: 'Descrição inválida.' })
  description?: string;

  @IsOptional()
  @IsString({ message: 'ID de contrato inválido.' })
  contractId?: string;

  @IsOptional()
  @IsString({ message: 'ID de delegação inválido.' })
  branchId?: string;

  @IsNumberString({}, { message: 'O valor base deve ser decimal válido.' })
  amount!: string;

  @IsOptional()
  @IsNumberString({}, { message: 'A taxa de IVA deve ser decimal válida (ex.: 16).' })
  vatRatePercent?: string;

  @IsDateString({}, { message: 'Data de vencimento inválida.' })
  dueDate!: string;

  @IsOptional()
  @IsEnum(ReiFinanceStatus, { message: 'Estado inválido.' })
  status?: ReiFinanceStatus;
}
