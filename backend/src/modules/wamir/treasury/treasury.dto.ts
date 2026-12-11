import { IsEnum, IsNotEmpty, IsNumberString, IsOptional, IsString } from 'class-validator';
import { WamirTransactionCategory, WamirTransactionType } from '@prisma/client';

export class OpenCashRegisterDto {
  @IsNumberString({}, { message: 'O saldo inicial deve ser um valor decimal válido.' })
  openingBalance!: string;
}

export class CreateWamirTransactionDto {
  @IsEnum(WamirTransactionType, { message: 'Tipo de movimento inválido (INCOME ou EXPENSE).' })
  type!: WamirTransactionType;

  @IsEnum(WamirTransactionCategory, { message: 'Categoria financeira inválida.' })
  category!: WamirTransactionCategory;

  @IsNumberString({}, { message: 'O montante deve ser um valor decimal válido.' })
  amount!: string;

  @IsString({ message: 'O método de pagamento é obrigatório.' })
  @IsNotEmpty({ message: 'O método de pagamento é obrigatório.' })
  paymentMethod!: string;

  @IsString({ message: 'A descrição do movimento é obrigatória.' })
  @IsNotEmpty({ message: 'A descrição do movimento é obrigatória.' })
  description!: string;

  @IsOptional()
  @IsString({ message: 'O ID do aluno deve ser válido.' })
  studentId?: string;
}
