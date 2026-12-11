import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
} from 'class-validator';
import { ReiEmployeeRoleHierarchy, ReiEmployeeStatus } from '@prisma/client';

export class CreateReiEmployeeDto {
  @IsString({ message: 'O nome completo é obrigatório.' })
  @IsNotEmpty({ message: 'O nome completo é obrigatório.' })
  fullName!: string;

  @IsOptional()
  @IsString({ message: 'URL de fotografia inválida.' })
  photoUrl?: string;

  @IsString({ message: 'O número do BI é obrigatório.' })
  @IsNotEmpty({ message: 'O número do BI é obrigatório.' })
  biNumber!: string;

  @IsDateString({}, { message: 'A data de validade do BI é obrigatória.' })
  biExpiryDate!: string;

  @IsOptional()
  @IsString({ message: 'NUIT inválido.' })
  nuit?: string;

  @IsString({ message: 'O contacto telefónico é obrigatório.' })
  @IsNotEmpty({ message: 'O contacto telefónico é obrigatório.' })
  phone!: string;

  @IsString({ message: 'O endereço é obrigatório.' })
  @IsNotEmpty({ message: 'O endereço é obrigatório.' })
  address!: string;

  @IsEnum(ReiEmployeeRoleHierarchy, { message: 'Função hierárquica inválida.' })
  roleHierarchy!: ReiEmployeeRoleHierarchy;

  @IsNumberString({}, { message: 'O salário base deve ser um valor decimal válido.' })
  baseSalary!: string;

  @IsString({ message: 'A delegação é obrigatória.' })
  @IsNotEmpty({ message: 'A delegação é obrigatória.' })
  branchId!: string;

  @IsDateString({}, { message: 'A data de início de contrato é obrigatória.' })
  contractStart!: string;

  @IsOptional()
  @IsDateString({}, { message: 'Data de término de contrato inválida.' })
  contractEnd?: string;

  @IsOptional()
  @IsString({ message: 'URL do contrato inválida.' })
  contractDocUrl?: string;

  @IsOptional()
  @IsEnum(ReiEmployeeStatus, { message: 'Estado profissional inválido.' })
  status?: ReiEmployeeStatus;
}

export class UpdateReiEmployeeDto {
  @IsOptional()
  @IsString({ message: 'Nome inválido.' })
  fullName?: string;

  @IsOptional()
  @IsString({ message: 'URL de fotografia inválida.' })
  photoUrl?: string;

  @IsOptional()
  @IsString({ message: 'Número de BI inválido.' })
  biNumber?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Data de validade de BI inválida.' })
  biExpiryDate?: string;

  @IsOptional()
  @IsString({ message: 'NUIT inválido.' })
  nuit?: string;

  @IsOptional()
  @IsString({ message: 'Telefone inválido.' })
  phone?: string;

  @IsOptional()
  @IsString({ message: 'Endereço inválido.' })
  address?: string;

  @IsOptional()
  @IsEnum(ReiEmployeeRoleHierarchy, { message: 'Função hierárquica inválida.' })
  roleHierarchy?: ReiEmployeeRoleHierarchy;

  @IsOptional()
  @IsNumberString({}, { message: 'Salário base inválido.' })
  baseSalary?: string;

  @IsOptional()
  @IsString({ message: 'Delegação inválida.' })
  branchId?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Data de término inválida.' })
  contractEnd?: string;

  @IsOptional()
  @IsEnum(ReiEmployeeStatus, { message: 'Estado profissional inválido.' })
  status?: ReiEmployeeStatus;
}
