import { IsDateString, IsInt, IsOptional, Min } from 'class-validator';

export class CreateDryKilnDto {
  @IsInt()
  @Min(1)
  idPalet: number;

  @IsDateString()
  @IsOptional()
  date?: string;
}
