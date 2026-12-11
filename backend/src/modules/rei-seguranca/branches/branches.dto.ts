import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateReiBranchDto {
  @IsString({ message: 'O nome da delegação é obrigatório.' })
  @IsNotEmpty({ message: 'O nome da delegação é obrigatório.' })
  name!: string;

  @IsString({ message: 'A província é obrigatória.' })
  @IsNotEmpty({ message: 'A província é obrigatória.' })
  province!: string;

  @IsString({ message: 'O endereço é obrigatório.' })
  @IsNotEmpty({ message: 'O endereço é obrigatório.' })
  address!: string;

  @IsString({ message: 'O contacto telefónico é obrigatório.' })
  @IsNotEmpty({ message: 'O contacto telefónico é obrigatório.' })
  phone!: string;
}

export class UpdateReiBranchDto {
  @IsOptional()
  @IsString({ message: 'Nome inválido.' })
  name?: string;

  @IsOptional()
  @IsString({ message: 'Província inválida.' })
  province?: string;

  @IsOptional()
  @IsString({ message: 'Endereço inválido.' })
  address?: string;

  @IsOptional()
  @IsString({ message: 'Contacto inválido.' })
  phone?: string;
}
