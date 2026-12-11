import { IsEmail, IsIn, IsOptional, IsString, Length, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'Introduza um endereço de e-mail válido.' })
  email!: string;

  @IsString({ message: 'A palavra-passe é obrigatória.' })
  @MinLength(6, { message: 'A palavra-passe deve ter pelo menos 6 caracteres.' })
  password!: string;

  @IsOptional()
  @IsString({ message: 'O código 2FA deve ser uma sequência de dígitos.' })
  @Length(6, 6, { message: 'O código 2FA deve ter exactamente 6 dígitos.' })
  totpCode?: string;

  @IsOptional()
  @IsIn(['WAMIR', 'REI_SEGURANCA'], { message: 'Instituição seleccionada inválida.' })
  organizationCode?: 'WAMIR' | 'REI_SEGURANCA';
}
