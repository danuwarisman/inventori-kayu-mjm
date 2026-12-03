
import {
  IsNotEmpty,
  IsNumber,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateDetailPembelianDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  asalSortimen!: string;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  volume!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  hargaPerKubik!: number;
}
