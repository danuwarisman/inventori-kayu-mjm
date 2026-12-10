import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  username?: string;

  @IsOptional()
  @IsString()
  @MinLength(6, { message: 'Password minimal 6 karakter' })
  @MaxLength(100)
  password?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nama?: string;

  @IsOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  role?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Format email tidak valid' })
  @MaxLength(100)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  telepon?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  alamat?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
