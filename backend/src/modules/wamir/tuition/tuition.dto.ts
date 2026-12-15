import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsNumberString,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class GenerateTuitionsDto {
  @IsString({ message: 'O mês de referência é obrigatório.' })
  @Matches(/^\d{4}-\d{2}$/, { message: 'O mês de referência deve seguir o formato AAAA-MM.' })
  referenceMonth!: string;

  @IsDateString({}, { message: 'A data de vencimento deve ser válida.' })
  dueDate!: string;

  @IsOptional()
  @IsString({ message: 'O ID da turma deve ser válido.' })
  classId?: string;
}

export class PayTuitionDto {
  @IsString({ message: 'O método de pagamento é obrigatório.' })
  @IsNotEmpty({ message: 'O método de pagamento é obrigatório.' })
  paymentMethod!: string;

  @IsOptional()
  @IsNumberString({}, { message: 'O valor pago deve ser numérico válido.' })
  paidAmount?: string;

  @IsOptional()
  @IsNumberString({}, { message: 'O valor da multa deve ser numérico válido.' })
  fineAmount?: string;

  @IsOptional()
  @IsString({ message: 'A referência de pagamento deve ser texto.' })
  paymentReference?: string;

  @IsOptional()
  @IsString({ message: 'O URL do comprovativo deve ser texto.' })
  proofUrl?: string;
}

export class ApplyFinesDto {
  @IsOptional()
  @IsNumber({}, { message: 'A percentagem de multa deve ser numérica.' })
  @Min(1, { message: 'A multa mínima é 1%.' })
  @Max(50, { message: 'A multa máxima é 50%.' })
  finePercent?: number;
}
