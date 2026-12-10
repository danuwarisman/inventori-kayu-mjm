import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { SupplierModule } from './supplier/supplier.module';
import { LogModule } from './log/log.module';
import { SawmillModule } from './sawmill/sawmill.module';
import { DryKilnModule } from './dry-kiln/dry-kiln.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { SystemModule } from './system/system.module';
import { CustomerModule } from './customer/customer.module';
import { PembelianModule } from './pembelian/pembelian.module';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { PraDryKilnModule } from './pra-dry-kiln/pra-dry-kiln.module';
import { StockReportsModule } from './stock-reports/stock-reports.module';
import { SalesModule } from './sales/sales.module';

// endpoint terlindungi, lalu pakai @Public() untuk route publik seperti login.
// Lihat catatan lengkap di src/auth/auth.module.ts.
@Module({
  imports: [
    PrismaModule,
    SupplierModule,
    LogModule,
    SawmillModule,
    DryKilnModule,
    PraDryKilnModule,
    StockReportsModule,
    SalesModule,
    AuthModule,
    UsersModule,
    SystemModule,
    CustomerModule,
    PembelianModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
