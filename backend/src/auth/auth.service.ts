import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';

const BCRYPT_ROUNDS = 10;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(dto: LoginDto, meta: { ip?: string; userAgent?: string } = {}) {
    const user = await this.prisma.user.findUnique({
      where: { username: dto.username },
      include: { role: true },
    });

    const passwordMatch = !!user
      ? await bcrypt.compare(dto.password, user.password)
      : false;
    const allowed = !!user && !user.deletedAt && passwordMatch;

    // Catat percobaan login (berhasil maupun gagal) untuk halaman Settings.
    await this.prisma.riwayatLogin
      .create({
        data: {
          idUser: user?.id ?? null,
          username: dto.username,
          ip: meta.ip?.slice(0, 100),
          userAgent: meta.userAgent?.slice(0, 250),
          status: allowed ? 'BERHASIL' : 'GAGAL',
        },
      })
      .catch(() => undefined);

    if (!allowed) {
      throw new UnauthorizedException('Username atau password salah');
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user!.id,
      username: user!.username,
      tv: user!.tokenVersion,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
      user: {
        id: user!.id,
        username: user!.username,
        nama: user!.nama,
        role: user!.role.nama.toUpperCase(),
      },
    };
  }

  // Logout: naikkan tokenVersion sehingga JWT yang diterbitkan sebelumnya
  // langsung ditolak di strategy. JWT tidak bisa dihapus di server, jadi
  // versi token adalah cara menaruh revocation. Efek: semua sesi user
  // tersebut berakhir (bukan hanya perangkat ini).
  async logout(userId: number) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });
    return { ok: true };
  }

  async profile(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { role: true },
    });

    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan');
    }

    return {
      id: user.id,
      username: user.username,
      nama: user.nama,
      email: user.email ?? '',
      telepon: user.telepon ?? '',
      alamat: user.alamat ?? '',
      role: user.role.nama.toUpperCase(),
      emailNotifications: user.emailNotifications,
      stockAlerts: user.stockAlerts,
    };
  }

  async updateProfile(userId: number, dto: UpdateProfileDto) {
    const data: Record<string, string | null> = {};

    if (dto.nama !== undefined) data.nama = dto.nama.trim();
    if (dto.email !== undefined) data.email = dto.email.trim() || null;
    if (dto.telepon !== undefined) data.telepon = dto.telepon.trim() || null;
    if (dto.alamat !== undefined) data.alamat = dto.alamat.trim() || null;

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Tidak ada perubahan yang dikirim');
    }

    await this.prisma.user.update({ where: { id: userId }, data });
    return this.profile(userId);
  }

  async changePassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan');
    }

    const valid = await bcrypt.compare(dto.passwordSaatIni, user.password);

    if (!valid) {
      throw new BadRequestException('Password saat ini salah');
    }

    if (dto.passwordSaatIni === dto.passwordBaru) {
      throw new BadRequestException(
        'Password baru harus berbeda dari password saat ini',
      );
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: await bcrypt.hash(dto.passwordBaru, BCRYPT_ROUNDS) },
    });

    await this.recordActivity(
      userId,
      'PASSWORD',
      `Password akun ${user.username} diperbarui`,
    );

    return { message: 'Password berhasil diperbarui' };
  }

  async updatePreferences(userId: number, dto: UpdatePreferencesDto) {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.emailNotifications !== undefined && {
          emailNotifications: dto.emailNotifications,
        }),
        ...(dto.stockAlerts !== undefined && { stockAlerts: dto.stockAlerts }),
      },
    });

    return this.profile(userId);
  }

  loginHistory(userId: number, take = 20) {
    return this.prisma.riwayatLogin.findMany({
      where: { idUser: userId },
      orderBy: { waktu: 'desc' },
      take: Math.min(Math.max(take, 1), 100),
      select: {
        id: true,
        ip: true,
        userAgent: true,
        status: true,
        waktu: true,
      },
    });
  }

  async recordActivity(
    userId: number | null,
    jenis: string,
    keterangan: string,
  ) {
    await this.prisma.riwayatAktivitas
      .create({ data: { idUser: userId, jenis, keterangan } })
      .catch(() => undefined);
  }
}
