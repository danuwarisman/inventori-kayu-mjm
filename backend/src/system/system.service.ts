import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateActivityDto } from './dto/create-activity.dto';

/** Tabel yang ikut disalin ke file backup (urutan aman untuk restore manual). */
const BACKUP_TABLES = [
  'role',
  'user',
  'supplier',
  'pengajuanPerubahanSupplier',
  'customer',
  'kavling',
  'stokLog',
  'transaksiPembelian',
  'detailPembelian',
  'prosesSawmill',
  'plank',
  'palet',
  'detailPalet',
  'dryKiln',
  'detailDryKiln',
  'hasilDryKiln',
  'transaksiPenjualan',
  'detailPenjualan',
] as const;

const MAX_BACKUPS = 10;

@Injectable()
export class SystemService {
  constructor(private readonly prisma: PrismaService) {}

  async createBackup(userId: number) {
    const tables: Record<string, unknown[]> = {};

    for (const name of BACKUP_TABLES) {
      const delegate = (this.prisma as any)[name];

      // Password tidak ikut diekspor: backup bisa diunduh lewat browser.
      tables[name] = await delegate.findMany(
        name === 'user' ? { omit: { password: true } } : undefined,
      );
    }

    const createdAt = new Date();
    const isi = JSON.stringify(
      {
        aplikasi: 'Inventori Kayu MJM',
        versi: 1,
        dibuatPada: createdAt.toISOString(),
        tabel: tables,
      },
      null,
      2,
    );
    const namaFile = `mjm-backup-${createdAt.toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;

    const backup = await this.prisma.backup.create({
      data: {
        namaFile,
        ukuran: Buffer.byteLength(isi, 'utf8'),
        isi,
        dibuatOleh: userId,
      },
      select: { id: true, namaFile: true, ukuran: true, createdAt: true },
    });

    await this.recordActivity(
      userId,
      'BACKUP',
      `Backup database dibuat (${namaFile})`,
    );

    // Simpan 10 backup terakhir saja agar ukuran database tidak membengkak.
    const old = await this.prisma.backup.findMany({
      orderBy: { createdAt: 'desc' },
      skip: MAX_BACKUPS,
      select: { id: true },
    });

    if (old.length > 0) {
      await this.prisma.backup.deleteMany({
        where: { id: { in: old.map((b) => b.id) } },
      });
    }

    return {
      ...backup,
      jumlahTabel: BACKUP_TABLES.length,
      jumlahBaris: Object.values(tables).reduce((n, rows) => n + rows.length, 0),
    };
  }

  async listBackups() {
    return this.prisma.backup.findMany({
      orderBy: { createdAt: 'desc' },
      take: MAX_BACKUPS,
      select: { id: true, namaFile: true, ukuran: true, createdAt: true },
    });
  }

  async downloadBackup(id: number) {
    const backup = await this.prisma.backup.findUnique({
      where: { id },
      select: { namaFile: true, isi: true },
    });

    if (!backup) {
      throw new NotFoundException('Backup tidak ditemukan');
    }

    return backup;
  }

  async removeBackup(id: number) {
    const backup = await this.prisma.backup.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!backup) {
      throw new NotFoundException('Backup tidak ditemukan');
    }

    await this.prisma.backup.delete({ where: { id } });
    return { message: 'Backup dihapus' };
  }

  async activity(take = 20) {
    const rows = await this.prisma.riwayatAktivitas.findMany({
      orderBy: { waktu: 'desc' },
      take: Math.min(Math.max(take, 1), 100),
      select: {
        id: true,
        jenis: true,
        keterangan: true,
        waktu: true,
        user: { select: { nama: true } },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      jenis: row.jenis,
      keterangan: row.keterangan,
      waktu: row.waktu,
      oleh: row.user?.nama ?? 'Sistem',
    }));
  }

  async recordActivity(userId: number | null, jenis: string, keterangan: string) {
    return this.prisma.riwayatAktivitas.create({
      data: { idUser: userId, jenis, keterangan },
    });
  }

  async logExport(userId: number, dto: CreateActivityDto) {
    await this.recordActivity(userId, dto.jenis, dto.keterangan);
    return { message: 'Aktivitas tercatat' };
  }
}
