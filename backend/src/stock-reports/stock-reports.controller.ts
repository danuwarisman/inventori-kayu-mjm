import { Controller, Get } from '@nestjs/common';
import { StockReportsService } from './stock-reports.service';

@Controller('stock-reports')
export class StockReportsController {
  constructor(
    private readonly stockReportsService: StockReportsService,
  ) {}

  @Get()
  findAll() {
    return this.stockReportsService.findAll();
  }

  @Get('summary')
  getSummary() {
    return this.stockReportsService.getSummary();
  }
}
