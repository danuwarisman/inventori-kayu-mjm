import { IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @MinLength(1, { message: 'Password saat ini wajib diisi' })
  @MaxLength(100)
  passwordSaatIni!: string;

  @IsString()
  @MinLength(6, { message: 'Password baru minimal 6 karakter' })
  @MaxLength(100)
  passwordBaru!: string;
}
