import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { WamirDocumentType, WamirStudentStatus } from '@prisma/client';

export class CreateWamirStudentDto {
  @IsString({ message: 'O nome completo do aluno é obrigatório.' })
  @IsNotEmpty({ message: 'O nome completo do aluno é obrigatório.' })
  fullName!: string;

  @IsDateString({}, { message: 'A data de nascimento deve estar num formato válido.' })
  birthDate!: string;

  @IsEnum(WamirDocumentType, {
    message: 'O tipo de documento deve ser BI, CEDULA ou PASSPORT_DIRE.',
  })
  idDocumentType!: WamirDocumentType;

  @IsString({ message: 'O número do documento de identificação é obrigatório.' })
  @IsNotEmpty({ message: 'O número do documento de identificação é obrigatório.' })
  idDocumentNumber!: string;

  @IsString({ message: 'O upload da cópia de BI ou Cédula é obrigatório.' })
  @IsNotEmpty({ message: 'O upload da cópia de BI ou Cédula é obrigatório.' })
  idDocumentUrl!: string;

  @IsString({ message: 'O upload da fotografia tipo passe é obrigatório.' })
  @IsNotEmpty({ message: 'O upload da fotografia tipo passe é obrigatório.' })
  photoUrl!: string;

  @IsOptional()
  @IsString({ message: 'O contacto telefónico do aluno deve ser texto.' })
  phone?: string;

  @IsOptional()
  @IsString({ message: 'A província deve ser texto.' })
  province?: string;

  @IsOptional()
  @IsString({ message: 'A cidade deve ser texto.' })
  city?: string;

  @IsOptional()
  @IsString({ message: 'O bairro deve ser texto.' })
  neighborhood?: string;

  @IsOptional()
  @IsEmail({}, { message: 'O e-mail do aluno é inválido.' })
  email?: string;

  @IsOptional()
  @IsString({ message: 'O nível académico deve ser Médio, Superior ou Equivalente.' })
  academicLevel?: string;

  @IsOptional()
  @IsEnum(WamirDocumentType, {
    message: 'O tipo de documento do encarregado deve ser BI, CEDULA ou PASSPORT_DIRE.',
  })
  guardianDocType?: WamirDocumentType;

  @IsOptional()
  @IsString({ message: 'O número do documento do encarregado deve ser texto.' })
  guardianDocNumber?: string;

  @IsString({ message: 'O nome do encarregado de educação é obrigatório.' })
  @IsNotEmpty({ message: 'O nome do encarregado de educação é obrigatório.' })
  guardianName!: string;

  @IsString({ message: 'O contacto telefónico do encarregado é obrigatório.' })
  @IsNotEmpty({ message: 'O contacto telefónico do encarregado é obrigatório.' })
  guardianPhone!: string;

  @IsOptional()
  @IsEmail({}, { message: 'O e-mail do encarregado é inválido.' })
  guardianEmail?: string;

  @IsString({ message: 'A turma é obrigatória.' })
  @IsNotEmpty({ message: 'A turma é obrigatória.' })
  classId!: string;

  @IsOptional()
  @IsBoolean({ message: 'O campo de pagamento imediato deve ser booleano.' })
  payEnrollmentNow?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'O campo de pagamento da primeira mensalidade deve ser booleano.' })
  payFirstTuitionNow?: boolean;

  @IsOptional()
  @IsString({ message: 'A origem da inscrição deve ser INTERNAL ou PORTAL.' })
  enrollmentSource?: string;

  @IsOptional()
  @IsString({ message: 'O método de pagamento deve ser um texto válido.' })
  paymentMethod?: string;

  @IsOptional()
  @IsNumber({}, { message: 'A percentagem de desconto/bolsa deve ser numérica.' })
  @Min(0, { message: 'O desconto mínimo é 0%.' })
  @Max(100, { message: 'O desconto máximo é 100%.' })
  discountPercent?: number;

  @IsOptional()
  @IsString({ message: 'O motivo da bolsa/desconto deve ser texto.' })
  discountReason?: string;
}

export class PayEnrollmentDto {
  @IsString({ message: 'O método de pagamento é obrigatório.' })
  @IsNotEmpty({ message: 'O método de pagamento é obrigatório.' })
  paymentMethod!: string;
}

export class UpdateWamirStudentDto {
  @IsOptional()
  @IsString({ message: 'Nome completo inválido.' })
  fullName?: string;

  @IsOptional()
  @IsString({ message: 'Nome do encarregado inválido.' })
  guardianName?: string;

  @IsOptional()
  @IsString({ message: 'Telefone do encarregado inválido.' })
  guardianPhone?: string;

  @IsOptional()
  @IsEmail({}, { message: 'E-mail do encarregado inválido.' })
  guardianEmail?: string;

  @IsOptional()
  @IsString({ message: 'ID de turma inválido.' })
  classId?: string;

  @IsOptional()
  @IsEnum(WamirStudentStatus, { message: 'Estado do aluno inválido.' })
  status?: WamirStudentStatus;

  @IsOptional()
  @IsNumber({}, { message: 'A percentagem de desconto/bolsa deve ser numérica.' })
  @Min(0, { message: 'O desconto mínimo é 0%.' })
  @Max(100, { message: 'O desconto máximo é 100%.' })
  discountPercent?: number;

  @IsOptional()
  @IsString({ message: 'O motivo da bolsa/desconto deve ser texto.' })
  discountReason?: string;
}
