import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateCustomerDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  namaCustomer!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  alamatCustomer!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(15)
  kontakCustomer!: string;

  @IsOptional()
  @ValidateIf((o: CreateCustomerDto) => !!o.emailCustomer)
  @IsEmail()
  @MaxLength(100)
  emailCustomer?: string;
}
