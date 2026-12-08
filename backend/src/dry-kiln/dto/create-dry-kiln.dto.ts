import {
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  Min,
} from 'class-validator';

export class CreateDryKilnDto {
  @IsInt()
  @Min(1)
  idPalet!: number;

  @IsArray()
  @IsNotEmpty()
  @IsInt({ each: true })
  @Min(1, { each: true })
  idPlanks!: number[];

  @IsDateString()
  @IsOptional()
  date?: string;
}
