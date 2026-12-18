import { IsInt, IsNotEmpty, IsNumberString, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateWamirClassDto {
  @IsString({ message: 'O curso é obrigatório.' })
  @IsNotEmpty({ message: 'O curso é obrigatório.' })
  courseId!: string;

  @IsString({ message: 'O nome da turma é obrigatório.' })
  @IsNotEmpty({ message: 'O nome da turma é obrigatório.' })
  name!: string;

  @IsOptional()
  @IsString({ message: 'O turno deve ser um texto válido.' })
  shift?: string;

  @IsInt({ message: 'O ano lectivo deve ser um número inteiro.' })
  @Min(2020, { message: 'O ano lectivo deve ser igual ou superior a 2020.' })
  @Max(2100, { message: 'O ano lectivo é inválido.' })
  academicYear!: number;

  @IsOptional()
  @IsString({ message: 'O formador deve ser um ID válido.' })
  trainerId?: string;

  @IsOptional()
  @IsString({ message: 'O número da porta/sala deve ser texto.' })
  roomNumber?: string;

  @IsOptional()
  @IsString({ message: 'O andar/piso deve ser texto.' })
  floor?: string;

  @IsOptional()
  @IsInt({ message: 'O limite de alunos deve ser um número inteiro.' })
  @Min(1, { message: 'O limite mínimo é 1 aluno.' })
  maxStudents?: number;

  @IsOptional()
  @IsNumberString({}, { message: 'A propina mensal deve ser um valor decimal válido.' })
  monthlyTuitionFee?: string;
}

export class UpdateWamirClassDto {
  @IsOptional()
  @IsString({ message: 'O curso deve ser válido.' })
  courseId?: string;

  @IsOptional()
  @IsString({ message: 'O nome da turma deve ser um texto válido.' })
  name?: string;

  @IsOptional()
  @IsString({ message: 'O turno deve ser um texto válido.' })
  shift?: string | null;

  @IsOptional()
  @IsInt({ message: 'O ano lectivo deve ser um número inteiro.' })
  @Min(2020, { message: 'O ano lectivo deve ser igual ou superior a 2020.' })
  @Max(2100, { message: 'O ano lectivo é inválido.' })
  academicYear?: number;

  @IsOptional()
  @IsString({ message: 'O formador deve ser um ID válido.' })
  trainerId?: string | null;

  @IsOptional()
  @IsString({ message: 'O número da porta/sala deve ser texto.' })
  roomNumber?: string | null;

  @IsOptional()
  @IsString({ message: 'O andar/piso deve ser texto.' })
  floor?: string | null;

  @IsOptional()
  @IsInt({ message: 'O limite de alunos deve ser um número inteiro.' })
  @Min(1, { message: 'O limite mínimo é 1 aluno.' })
  maxStudents?: number | null;

  @IsOptional()
  @IsNumberString({}, { message: 'A propina mensal deve ser um valor decimal válido.' })
  monthlyTuitionFee?: string;
}
