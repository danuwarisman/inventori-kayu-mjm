import { IsNotEmpty, IsNumber } from 'class-validator';

export class UpdateStockPriceDto {
  @IsNumber()
  @IsNotEmpty()
  harga!: number;
}
