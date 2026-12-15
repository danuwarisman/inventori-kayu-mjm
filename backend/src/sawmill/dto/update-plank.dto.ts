import {
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';

export class UpdatePlankDto {
  @IsString()
  @IsOptional()
  kodePlank?: string;

  @IsString()
    @IsOptional()
    @IsIn(['Grade A', 'Grade B', 'Grade C'])
    gradePapan?: string;

  @IsNumber()
  @IsPositive()
  @IsOptional()
  tinggi?: number;

  @IsNumber()
  @IsPositive()
  @IsOptional()
  lebar?: number;

  @IsNumber()
  @IsPositive()
  @IsOptional()
  panjang?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  volumePlank?: number;

  @IsString()
  @IsOptional()
  stage?: string;
}
