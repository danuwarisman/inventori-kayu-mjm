import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { Public } from './public.decorator';
import { Roles, Role } from './roles.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto, @Req() req: any) {
    return this.authService.login(dto, {
      ip: req.ip ?? req.socket?.remoteAddress,
      userAgent: req.headers?.['user-agent'],
    });
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Req() req: any) {
    return this.authService.logout(req.user.userId);
  }

  @Get('me')
  me(@Req() req: any) {
    return this.authService.profile(req.user.userId);
  }

  @Patch('profile')
  updateProfile(@Body() dto: UpdateProfileDto, @Req() req: any) {
    return this.authService.updateProfile(req.user.userId, dto);
  }

  // Hanya manager yang boleh mengubah password (termasuk miliknya sendiri).
  // Admin yang lupa password harus lewat manager (Account Management).
  @Post('change-password')
  @Roles(Role.MANAGER)
  @HttpCode(HttpStatus.OK)
  changePassword(@Body() dto: ChangePasswordDto, @Req() req: any) {
    return this.authService.changePassword(req.user.userId, dto);
  }

  @Patch('preferences')
  updatePreferences(@Body() dto: UpdatePreferencesDto, @Req() req: any) {
    return this.authService.updatePreferences(req.user.userId, dto);
  }

  @Get('login-history')
  loginHistory(@Req() req: any, @Query('take') take?: string) {
    return this.authService.loginHistory(req.user.userId, Number(take) || 20);
  }
}
