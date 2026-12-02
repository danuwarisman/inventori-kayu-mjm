import { IsDateString, IsOptional } from 'class-validator';

export class UpdateDryKilnDto {
  @IsDateString()
  @IsOptional()
  date?: string;
}
