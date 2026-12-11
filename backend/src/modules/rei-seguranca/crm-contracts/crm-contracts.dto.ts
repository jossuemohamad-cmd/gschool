import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ReiContractStatus, ReiSecurityType } from '@prisma/client';

export class CreateReiClientDto {
  @IsString({ message: 'O nome do cliente/instituição é obrigatório.' })
  @IsNotEmpty({ message: 'O nome do cliente/instituição é obrigatório.' })
  name!: string;

  @IsString({ message: 'O NUIT do cliente é obrigatório.' })
  @IsNotEmpty({ message: 'O NUIT do cliente é obrigatório.' })
  nuit!: string;

  @IsString({ message: 'O nome da pessoa de contacto é obrigatório.' })
  @IsNotEmpty({ message: 'O nome da pessoa de contacto é obrigatório.' })
  contactPerson!: string;

  @IsString({ message: 'O telefone é obrigatório.' })
  @IsNotEmpty({ message: 'O telefone é obrigatório.' })
  phone!: string;

  @IsOptional()
  @IsEmail({}, { message: 'E-mail inválido.' })
  email?: string;

  @IsString({ message: 'O endereço é obrigatório.' })
  @IsNotEmpty({ message: 'O endereço é obrigatório.' })
  address!: string;
}

export class UpdateReiClientDto {
  @IsOptional()
  @IsString({ message: 'Nome inválido.' })
  name?: string;

  @IsOptional()
  @IsString({ message: 'NUIT inválido.' })
  nuit?: string;

  @IsOptional()
  @IsString({ message: 'Pessoa de contacto inválida.' })
  contactPerson?: string;

  @IsOptional()
  @IsString({ message: 'Telefone inválido.' })
  phone?: string;

  @IsOptional()
  @IsEmail({}, { message: 'E-mail inválido.' })
  email?: string;

  @IsOptional()
  @IsString({ message: 'Endereço inválido.' })
  address?: string;
}

export class CreateReiContractDto {
  @IsString({ message: 'O cliente é obrigatório.' })
  @IsNotEmpty({ message: 'O cliente é obrigatório.' })
  clientId!: string;

  @IsString({ message: 'A referência do contrato é obrigatória.' })
  @IsNotEmpty({ message: 'A referência do contrato é obrigatória.' })
  referenceCode!: string;

  @IsNumberString({}, { message: 'O valor mensal deve ser decimal válido.' })
  monthlyValue!: string;

  @IsNumberString({}, { message: 'O valor global deve ser decimal válido.' })
  globalValue!: string;

  @IsInt({ message: 'O número de postos deve ser inteiro.' })
  @Min(1, { message: 'O contrato deve ter pelo menos 1 posto.' })
  postsCount!: number;

  @IsInt({ message: 'O número de vigilantes deve ser inteiro.' })
  @Min(1, { message: 'O contrato deve ter pelo menos 1 vigilante.' })
  guardsCount!: number;

  @IsEnum(ReiSecurityType, { message: 'Modalidade de segurança inválida.' })
  securityType!: ReiSecurityType;

  @IsDateString({}, { message: 'Data de início inválida.' })
  startDate!: string;

  @IsDateString({}, { message: 'Data de término inválida.' })
  endDate!: string;

  @IsOptional()
  @IsEnum(ReiContractStatus, { message: 'Estado do contrato inválido.' })
  status?: ReiContractStatus;
}

export class UpdateReiContractDto {
  @IsOptional()
  @IsNumberString({}, { message: 'Valor mensal inválido.' })
  monthlyValue?: string;

  @IsOptional()
  @IsNumberString({}, { message: 'Valor global inválido.' })
  globalValue?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Data de término inválida.' })
  endDate?: string;

  @IsOptional()
  @IsEnum(ReiContractStatus, { message: 'Estado do contrato inválido.' })
  status?: ReiContractStatus;
}
