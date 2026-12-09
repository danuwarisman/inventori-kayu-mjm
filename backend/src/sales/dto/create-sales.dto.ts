import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class DetailPenjualanDto {
  @IsOptional()
  @IsString()
  referensiBarang?: string;

  @IsOptional()
  @IsInt()
  idPalet?: number;

  @IsOptional()
  @IsInt()
  idPlank?: number;

  @IsNumber()
  @IsNotEmpty()
  kuantitasTerjual!: number;

  @IsOptional()
  @IsNumber()
  hargaSatuan?: number;
}

export class CreateSalesDto {
  @IsInt()
  @IsNotEmpty()
  idCustomer!: number;

  @IsOptional()
  @IsInt()
  idUser?: number;

  @IsString()
  @IsNotEmpty()
  tanggalJual!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DetailPenjualanDto)
  @IsNotEmpty()
  detailPenjualan!: DetailPenjualanDto[];
}
