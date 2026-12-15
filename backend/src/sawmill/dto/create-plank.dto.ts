import {
  IsInt,
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';

export class CreatePlankDto {
  @IsString()
  @IsOptional()
  kodePlank?: string;

  @IsString()
  @IsOptional()
  id_plank?: string;

  @IsInt()
  @IsPositive()
  @IsOptional()
  idSawmill?: number;

  @IsInt()
  @IsPositive()
  @IsOptional()
  idLogAsal?: number;

  @IsString()
    @IsOptional()
    @IsIn(['Grade A', 'Grade B', 'Grade C'])
    gradePapan?: string;

  @IsNumber()
  @IsPositive()
  tinggi!: number;

  @IsNumber()
  @IsPositive()
  lebar!: number;

  @IsNumber()
  @IsPositive()
  panjang!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  volumePlank?: number;

  @IsString()
  @IsOptional()
  stage?: string;

  @IsString()
  @IsOptional()
  sortimen?: string;
}
