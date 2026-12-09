import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { StockReportsService } from './stock-reports.service';
import { UpdateStockPriceDto } from './dto/update-stock-price.dto';

@Controller()
export class StockReportsController {
  constructor(private readonly stockReportsService: StockReportsService) {}

  @Get('stock-reports')
  findAll() {
    return this.stockReportsService.findAll();
  }

  @Get('stock-reports/summary')
  getSummary() {
    return this.stockReportsService.getSummary();
  }

  @Patch('stock-reports/:id/price')
  updatePrice(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStockPriceDto,
  ) {
    return this.stockReportsService.updatePrice(id, dto.harga);
  }

  // Alias endpoint stok untuk modul sales / integrasi frontend.
  @Get('stock')
  listStock(
    @Query('stage') stage?: string,
    @Query('grade') grade?: string,
    @Query('sortimen') sortimen?: string,
  ) {
    return this.stockReportsService.listAvailablePlanks({ stage, grade, sortimen });
  }
}
