import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { WamirAttendanceStatus } from '@prisma/client';

export class AttendanceRecordInputDto {
  @IsString({ message: 'O ID do aluno é obrigatório.' })
  @IsNotEmpty({ message: 'O ID do aluno é obrigatório.' })
  studentId!: string;

  @IsEnum(WamirAttendanceStatus, {
    message: 'O estado deve ser PRESENT, ABSENT ou JUSTIFIED.',
  })
  status!: WamirAttendanceStatus;

  @IsOptional()
  @IsString({ message: 'Observação inválida.' })
  notes?: string;
}

export class BatchAttendanceDto {
  @IsString({ message: 'A turma é obrigatória.' })
  @IsNotEmpty({ message: 'A turma é obrigatória.' })
  classId!: string;

  @IsDateString({}, { message: 'A data da chamada deve ser válida.' })
  date!: string;

  @IsArray({ message: 'A lista de presenças deve ser um array.' })
  @ValidateNested({ each: true })
  @Type(() => AttendanceRecordInputDto)
  records!: AttendanceRecordInputDto[];
}

export class CreateWamirTrainerDto {
  @IsString({ message: 'O nome completo do formador é obrigatório.' })
  @IsNotEmpty({ message: 'O nome completo do formador é obrigatório.' })
  fullName!: string;

  @IsString({ message: 'O telefone do formador é obrigatório.' })
  @IsNotEmpty({ message: 'O telefone do formador é obrigatório.' })
  phone!: string;

  @IsOptional()
  @IsEmail({}, { message: 'E-mail inválido.' })
  email?: string;

  @IsString({ message: 'A especialidade/área é obrigatória.' })
  @IsNotEmpty({ message: 'A especialidade/área é obrigatória.' })
  specialty!: string;

  @IsNumberString({}, { message: 'Os honorários mensais devem ser numéricos.' })
  monthlyFee!: string;
}

export class UpdateWamirTrainerDto {
  @IsOptional()
  @IsString({ message: 'Nome inválido.' })
  fullName?: string;

  @IsOptional()
  @IsString({ message: 'Telefone inválido.' })
  phone?: string;

  @IsOptional()
  @IsEmail({}, { message: 'E-mail inválido.' })
  email?: string;

  @IsOptional()
  @IsString({ message: 'Especialidade inválida.' })
  specialty?: string;

  @IsOptional()
  @IsNumberString({}, { message: 'Honorários inválidos.' })
  monthlyFee?: string;

  @IsOptional()
  @IsBoolean({ message: 'Estado activo inválido.' })
  active?: boolean;
}

export class PayTrainerDto {
  @IsString({ message: 'O mês de referência é obrigatório.' })
  @IsNotEmpty({ message: 'O mês de referência é obrigatório.' })
  referenceMonth!: string;

  @IsString({ message: 'O método de pagamento é obrigatório.' })
  @IsNotEmpty({ message: 'O método de pagamento é obrigatório.' })
  paymentMethod!: string;

  @IsOptional()
  @IsNumberString({}, { message: 'O valor a pagar deve ser numérico.' })
  amount?: string;

  @IsOptional()
  @IsString({ message: 'Referência inválida.' })
  paymentReference?: string;
}

export class CreateWamirInventoryDto {
  @IsString({ message: 'O nome do artigo é obrigatório.' })
  @IsNotEmpty({ message: 'O nome do artigo é obrigatório.' })
  name!: string;

  @IsString({ message: 'A categoria é obrigatória.' })
  @IsNotEmpty({ message: 'A categoria é obrigatória.' })
  category!: string;

  @IsNumberString({}, { message: 'O preço unitário deve ser numérico.' })
  unitPrice!: string;

  @IsInt({ message: 'A quantidade em stock deve ser inteira.' })
  @Min(0, { message: 'O stock não pode ser negativo.' })
  stockQty!: number;

  @IsOptional()
  @IsInt({ message: 'O stock mínimo deve ser inteiro.' })
  @Min(0, { message: 'O stock mínimo não pode ser negativo.' })
  minStock?: number;
}

export class UpdateWamirInventoryDto {
  @IsOptional()
  @IsString({ message: 'Nome inválido.' })
  name?: string;

  @IsOptional()
  @IsString({ message: 'Categoria inválida.' })
  category?: string;

  @IsOptional()
  @IsNumberString({}, { message: 'Preço unitário inválido.' })
  unitPrice?: string;

  @IsOptional()
  @IsInt({ message: 'Quantidade inválida.' })
  @Min(0, { message: 'O stock não pode ser negativo.' })
  stockQty?: number;

  @IsOptional()
  @IsInt({ message: 'Stock mínimo inválido.' })
  @Min(0, { message: 'O stock mínimo não pode ser negativo.' })
  minStock?: number;
}

export class SellInventoryItemDto {
  @IsInt({ message: 'A quantidade deve ser inteira.' })
  @Min(1, { message: 'A quantidade mínima de venda é 1.' })
  quantity!: number;

  @IsString({ message: 'O método de pagamento é obrigatório.' })
  @IsNotEmpty({ message: 'O método de pagamento é obrigatório.' })
  paymentMethod!: string;

  @IsOptional()
  @IsString({ message: 'ID do aluno inválido.' })
  studentId?: string;

  @IsOptional()
  @IsString({ message: 'Referência inválida.' })
  paymentReference?: string;
}
