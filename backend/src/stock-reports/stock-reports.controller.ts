import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
} from '@nestjs/common';
import { StockReportsService } from './stock-reports.service';
import { UpdateStockPriceDto } from './dto/update-stock-price.dto';

@Controller('stock-reports')
export class StockReportsController {
  constructor(private readonly stockReportsService: StockReportsService) {}

  @Get()
  findAll() {
    return this.stockReportsService.findAll();
  }

  @Get('summary')
  getSummary() {
    return this.stockReportsService.getSummary();
  }

  @Patch(':id/price')
  updatePrice(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStockPriceDto,
  ) {
    return this.stockReportsService.updatePrice(id, dto.harga);
  }
}
