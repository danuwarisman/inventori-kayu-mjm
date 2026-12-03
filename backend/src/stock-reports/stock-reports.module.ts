import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StockReportsController } from './stock-reports.controller';
import { StockReportsService } from './stock-reports.service';

@Module({
  imports: [PrismaModule],
  controllers: [StockReportsController],
  providers: [StockReportsService],
  exports: [StockReportsService],
})
export class StockReportsModule {}
