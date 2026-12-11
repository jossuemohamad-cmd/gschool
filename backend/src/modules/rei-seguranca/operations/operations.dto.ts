import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import {
  ReiAttendanceStatus,
  ReiPostOperationalStatus,
  ReiShift,
} from '@prisma/client';

export class CreateReiPostDto {
  @IsString({ message: 'O contrato associado é obrigatório.' })
  @IsNotEmpty({ message: 'O contrato associado é obrigatório.' })
  contractId!: string;

  @IsString({ message: 'A delegação é obrigatória.' })
  @IsNotEmpty({ message: 'A delegação é obrigatória.' })
  branchId!: string;

  @IsString({ message: 'O nome do posto é obrigatório.' })
  @IsNotEmpty({ message: 'O nome do posto é obrigatório.' })
  name!: string;

  @IsString({ message: 'A localização exacta é obrigatória.' })
  @IsNotEmpty({ message: 'A localização exacta é obrigatória.' })
  locationAddress!: string;

  @IsString({ message: 'A província é obrigatória.' })
  @IsNotEmpty({ message: 'A província é obrigatória.' })
  province!: string;

  @IsString({ message: 'O distrito é obrigatório.' })
  @IsNotEmpty({ message: 'O distrito é obrigatório.' })
  district!: string;

  @IsInt({ message: 'O número de vigilantes necessários deve ser inteiro.' })
  @Min(1, { message: 'O posto requer pelo menos 1 vigilante.' })
  requiredGuards!: number;

  @IsOptional()
  @IsObject({ message: 'Configuração de turnos inválida.' })
  shiftsConfig?: Record<string, string>;

  @IsBoolean({ message: 'Indique se o posto é armado ou não armado.' })
  isArmed!: boolean;

  @IsOptional()
  @IsString({ message: 'ID de supervisor inválido.' })
  supervisorId?: string;
}

export class UpdateReiPostStatusDto {
  @IsEnum(ReiPostOperationalStatus, { message: 'Estado operacional inválido.' })
  operationalStatus!: ReiPostOperationalStatus;

  @IsOptional()
  @IsString({ message: 'ID de supervisor inválido.' })
  supervisorId?: string;
}

export class RecordAttendanceDto {
  @IsString({ message: 'O posto é obrigatório.' })
  @IsNotEmpty({ message: 'O posto é obrigatório.' })
  postId!: string;

  @IsString({ message: 'O vigilante é obrigatório.' })
  @IsNotEmpty({ message: 'O vigilante é obrigatório.' })
  employeeId!: string;

  @IsDateString({}, { message: 'Data de presença inválida.' })
  date!: string;

  @IsEnum(ReiShift, { message: 'Turno inválido (DIURNO ou NOCTURNO).' })
  shift!: ReiShift;

  @IsEnum(ReiAttendanceStatus, {
    message: 'Estado de presença inválido (PRESENT, ABSENT ou SUBSTITUTED).',
  })
  status!: ReiAttendanceStatus;

  @IsOptional()
  @IsString({ message: 'ID de substituto inválido.' })
  substituteEmployeeId?: string;
}
