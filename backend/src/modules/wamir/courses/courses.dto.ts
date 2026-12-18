import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateWamirCourseDto {
  @IsString({ message: 'O nome do curso é obrigatório.' })
  @IsNotEmpty({ message: 'O nome do curso é obrigatório.' })
  name!: string;

  @IsNumberString({}, { message: 'A propina mensal deve ser um valor decimal válido.' })
  monthlyTuitionFee!: string;

  @IsOptional()
  @IsInt({ message: 'A duração deve ser um número inteiro de meses.' })
  @Min(1, { message: 'A duração mínima é de 1 mês.' })
  @Max(120, { message: 'A duração máxima é de 120 meses.' })
  durationMonths?: number;

  @IsOptional()
  @IsString({ message: 'O formador deve ser um ID válido.' })
  defaultTrainerId?: string;

  @IsOptional()
  @IsString({ message: 'A turma deve ser um ID válido.' })
  defaultClassId?: string;

  @IsOptional()
  @IsBoolean({ message: 'O estado activo deve ser booleano.' })
  active?: boolean;
}

export class UpdateWamirCourseDto {
  @IsOptional()
  @IsString({ message: 'O nome do curso deve ser um texto válido.' })
  @IsNotEmpty({ message: 'O nome do curso não pode estar vazio.' })
  name?: string;

  @IsOptional()
  @IsNumberString({}, { message: 'A propina mensal deve ser um valor decimal válido.' })
  monthlyTuitionFee?: string;

  @IsOptional()
  @IsInt({ message: 'A duração deve ser um número inteiro de meses.' })
  @Min(1, { message: 'A duração mínima é de 1 mês.' })
  @Max(120, { message: 'A duração máxima é de 120 meses.' })
  durationMonths?: number | null;

  @IsOptional()
  @IsString({ message: 'O formador deve ser um ID válido.' })
  defaultTrainerId?: string | null;

  @IsOptional()
  @IsString({ message: 'A turma deve ser um ID válido.' })
  defaultClassId?: string | null;

  @IsOptional()
  @IsBoolean({ message: 'O estado activo deve ser booleano.' })
  active?: boolean;
}
