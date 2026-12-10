import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Roles, Role } from '../auth/roles.decorator';
import { CreateActivityDto } from './dto/create-activity.dto';
import { SystemService } from './system.service';

@Controller('system')
export class SystemController {
  constructor(private readonly systemService: SystemService) {}

  @Post('backup')
  @Roles(Role.MANAGER, Role.ADMIN_KANTOR)
  createBackup(@Req() req: any) {
    return this.systemService.createBackup(req.user.userId);
  }

  @Get('backups')
  @Roles(Role.MANAGER, Role.ADMIN_KANTOR)
  listBackups() {
    return this.systemService.listBackups();
  }

  @Get('backups/:id/download')
  @Roles(Role.MANAGER, Role.ADMIN_KANTOR)
  downloadBackup(@Param('id', ParseIntPipe) id: number) {
    return this.systemService.downloadBackup(id);
  }

  @Delete('backups/:id')
  @Roles(Role.MANAGER, Role.ADMIN_KANTOR)
  removeBackup(@Param('id', ParseIntPipe) id: number) {
    return this.systemService.removeBackup(id);
  }

  @Get('activity')
  activity(@Query('take') take?: string) {
    return this.systemService.activity(Number(take) || 20);
  }

  @Post('activity')
  logActivity(@Body() dto: CreateActivityDto, @Req() req: any) {
    return this.systemService.logExport(req.user.userId, dto);
  }
}
