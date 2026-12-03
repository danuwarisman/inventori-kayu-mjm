
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { CreateDetailPembelianDto } from './create-detail-pembelian.dto';

export class UpdatePembelianDto {
  @IsInt()
  @Min(1)
  @IsOptional()
  idSupplier?: number;

  @IsDateString()
  @IsOptional()
  tanggalBeli?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateDetailPembelianDto)
  @IsOptional()
  detailPembelian?: CreateDetailPembelianDto[];
}
