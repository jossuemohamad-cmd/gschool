import { IsDateString, IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';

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
}
