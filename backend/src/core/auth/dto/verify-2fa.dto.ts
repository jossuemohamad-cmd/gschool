import { IsString, Length } from 'class-validator';

export class VerifyTwoFactorDto {
  @IsString({ message: 'O token temporário é obrigatório.' })
  tempToken!: string;

  @IsString({ message: 'O código 2FA é obrigatório.' })
  @Length(6, 6, { message: 'O código 2FA deve ter exactamente 6 dígitos.' })
  code!: string;
}

export class EnableTwoFactorDto {
  @IsString({ message: 'O código 2FA é obrigatório.' })
  @Length(6, 6, { message: 'O código 2FA deve ter exactamente 6 dígitos.' })
  code!: string;
}
