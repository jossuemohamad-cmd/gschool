import { IsInt, IsNotEmpty, IsNumberString, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateWamirClassDto {
  @IsString({ message: 'O nome da turma é obrigatório.' })
  @IsNotEmpty({ message: 'O nome da turma é obrigatório.' })
  name!: string;

  @IsInt({ message: 'O ano lectivo deve ser um número inteiro.' })
  @Min(2020, { message: 'O ano lectivo deve ser igual ou superior a 2020.' })
  @Max(2100, { message: 'O ano lectivo é inválido.' })
  academicYear!: number;

  @IsNumberString({}, { message: 'A propina mensal deve ser um valor decimal válido.' })
  monthlyTuitionFee!: string;
}

export class UpdateWamirClassDto {
  @IsOptional()
  @IsString({ message: 'O nome da turma deve ser um texto válido.' })
  name?: string;

  @IsOptional()
  @IsInt({ message: 'O ano lectivo deve ser um número inteiro.' })
  academicYear?: number;

  @IsOptional()
  @IsNumberString({}, { message: 'A propina mensal deve ser um valor decimal válido.' })
  monthlyTuitionFee?: string;
}
