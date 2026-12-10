import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const BCRYPT_ROUNDS = 10;

const USER_SELECT = {
  id: true,
  username: true,
  nama: true,
  email: true,
  telepon: true,
  alamat: true,
  roleId: true,
  role: { select: { id: true, nama: true } },
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private async roleId(role: string) {
    const found = await this.prisma.role.findFirst({
      where: { nama: { equals: role, mode: 'insensitive' } },
    });

    if (!found) {
      throw new BadRequestException(`Role "${role}" tidak tersedia`);
    }

    return found.id;
  }

  private toItem(user: any) {
    return { ...user, isActive: user.deletedAt === null };
  }

  async findAll() {
    const users = await this.prisma.user.findMany({
      where: { deletedAt: null },
      orderBy: { id: 'asc' },
      select: USER_SELECT,
    });

    return users.map((u) => this.toItem(u));
  }

  async create(dto: CreateUserDto) {
    const existing = await this.prisma.user.findUnique({
      where: { username: dto.username.trim() },
      select: { id: true, deletedAt: true },
    });

    if (existing) {
      throw new ConflictException(
        existing.deletedAt
          ? 'Username ini milik akun yang sudah dinonaktifkan'
          : 'Username sudah dipakai',
      );
    }

    const user = await this.prisma.user.create({
      data: {
        username: dto.username.trim(),
        password: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        nama: dto.nama.trim(),
        email: dto.email?.trim() || null,
        telepon: dto.telepon?.trim() || null,
        alamat: dto.alamat?.trim() || null,
        roleId: await this.roleId(dto.role),
      },
      select: USER_SELECT,
    });

    return this.toItem(user);
  }

  async update(id: number, dto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, username: true, deletedAt: true },
    });

    // Akun nonaktif tetap bisa di-update agar bisa diaktifkan kembali (isActive: true).
    if (!user) {
      throw new NotFoundException('Akun tidak ditemukan');
    }

    if (dto.username && dto.username.trim() !== user.username) {
      const taken = await this.prisma.user.findUnique({
        where: { username: dto.username.trim() },
        select: { id: true },
      });

      if (taken) {
        throw new ConflictException('Username sudah dipakai');
      }
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.username !== undefined && { username: dto.username.trim() }),
        ...(dto.nama !== undefined && { nama: dto.nama.trim() }),
        ...(dto.email !== undefined && { email: dto.email.trim() || null }),
        ...(dto.telepon !== undefined && {
          telepon: dto.telepon.trim() || null,
        }),
        ...(dto.alamat !== undefined && { alamat: dto.alamat.trim() || null }),
        ...(dto.role !== undefined && { roleId: await this.roleId(dto.role) }),
        ...(dto.password !== undefined && {
          password: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        }),
        ...(dto.isActive !== undefined && {
          deletedAt: dto.isActive ? null : new Date(),
        }),
      },
      select: USER_SELECT,
    });

    return this.toItem(updated);
  }

  async remove(id: number, currentUserId: number) {
    if (id === currentUserId) {
      throw new BadRequestException(
        'Tidak bisa menghapus akun yang sedang dipakai',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, deletedAt: true },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('Akun tidak ditemukan');
    }

    await this.prisma.user.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { message: 'Akun dinonaktifkan' };
  }
}
