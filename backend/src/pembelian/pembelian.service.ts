import {
  ConflictException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePembelianDto } from './dto/create-pembelian.dto';
import { UpdatePembelianDto } from './dto/update-pembelian.dto';
import { StatusPembelian } from '../../generated/prisma/enums';

@Injectable()
export class PembelianService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.transaksiPembelian.findMany({
      where: { deletedAt: null },
      include: {
        supplier: true,
        user: {
          select: {
            id: true,
            username: true,
            nama: true,
          },
        },
        detailPembelian: true,
        stokLogs: true,
      },
      orderBy: { idPembelian: 'desc' },
    });
  }

  async findOne(id: number) {
    const pembelian = await this.prisma.transaksiPembelian.findFirst({
      where: {
        idPembelian: id,
        deletedAt: null,
      },
      include: {
        supplier: true,
        user: {
          select: {
            id: true,
            username: true,
            nama: true,
          },
        },
        detailPembelian: true,
        stokLogs: true,
      },
    });

    if (!pembelian) {
      throw new NotFoundException('Transaksi pembelian tidak ditemukan');
    }

    return pembelian;
  }

  async create(data: CreatePembelianDto) {
    const supplier = await this.prisma.supplier.findUnique({
      where: { idSupplier: data.idSupplier },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier tidak ditemukan');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: data.idUser },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('User tidak ditemukan atau sudah dihapus');
    }

    if (!data.detailPembelian || data.detailPembelian.length === 0) {
      throw new BadRequestException('Detail pembelian wajib diisi.');
    }

    return this.prisma.$transaction(async (tx) => {
      const pembelian = await tx.transaksiPembelian.create({
        data: {
          idSupplier: data.idSupplier,
          idUser: data.idUser,
          tanggalBeli: new Date(data.tanggalBeli),
          statusPembelian: StatusPembelian.DITERIMA,
          detailPembelian: {
            create: data.detailPembelian.map((detail) => ({
              asalSortimen: detail.asalSortimen,
              volume: detail.volume,
              hargaPerKubik: detail.hargaPerKubik,
            })),
          },
        },
        include: {
          supplier: true,
          user: {
            select: {
              id: true,
              username: true,
              nama: true,
            },
          },
          detailPembelian: true,
        },
      });

      const tahun = new Date().getFullYear();

      // Buat kavling + stok log per baris detail PO (volume komersial).
      // Dimensi fisik per-batang diisi saat pengukuran aktual di Master Data.
      for (const detail of pembelian.detailPembelian) {
        const volume = Number((detail as any).volume ?? 0);
        const hargaPerKubik = Number((detail as any).hargaPerKubik ?? 0);

        const kavling = await tx.kavling.create({
          data: {
            kodeKavling: `TEMP-${randomUUID()}`,
          },
        });

        const kodeKavling = `KAV-${tahun}-${String(kavling.idKavling).padStart(3, '0')}`;
        await tx.kavling.update({
          where: { idKavling: kavling.idKavling },
          data: { kodeKavling },
        });

        const stok = await tx.stokLog.create({
          data: {
            idKavling: kavling.idKavling,
            idPembelian: pembelian.idPembelian,
            asalSortimen: detail.asalSortimen,
            dimensiLog: `${volume.toFixed(3)} m3`,
            volumeLog: volume,
            statusLog: 'Log',
            suplier: supplier.namaSupplier,
            harga: Number((volume * hargaPerKubik).toFixed(2)),
            tanggalMasuk: new Date(data.tanggalBeli),
          },
        });

        await tx.stokLog.update({
          where: { idLog: stok.idLog },
          data: {
            kodeLog: `L-${tahun}-${stok.idLog}`,
          },
        });
      }

      return tx.transaksiPembelian.findUnique({
        where: { idPembelian: pembelian.idPembelian },
        include: {
          supplier: true,
          user: {
            select: {
              id: true,
              username: true,
              nama: true,
            },
          },
          detailPembelian: true,
          stokLogs: true,
        },
      });
    });
  }

  async update(id: number, data: UpdatePembelianDto) {
    const existing = await this.findOne(id);

    if (
      existing.statusPembelian === StatusPembelian.DITOLAK ||
      existing.statusPembelian === StatusPembelian.DIBATALKAN
    ) {
      throw new ConflictException(
        `Pembelian tidak dapat diedit karena status ${existing.statusPembelian}.`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // Kunci: begitu log sudah diproses ke Sawmill (ada plank), PO tidak bisa diubah.
      const logs = await tx.stokLog.findMany({
        where: { idPembelian: id, deletedAt: null },
        select: { idLog: true },
      });
      const logIds = logs.map((l) => l.idLog);
      if (logIds.length > 0) {
        const usedCount = await tx.plank.count({
          where: { idLogAsal: { in: logIds }, deletedAt: null },
        });
        if (usedCount > 0) {
          throw new ConflictException(
            'Pembelian sudah terkunci: sebagian log sudah diproses ke Sawmill.',
          );
        }
      }

      if (data.detailPembelian !== undefined) {
        if (data.detailPembelian.length === 0) {
          throw new BadRequestException('Detail pembelian wajib diisi.');
        }

        if (logIds.length > 0) {
          await tx.stokLog.updateMany({
            where: { idLog: { in: logIds }, deletedAt: null },
            data: { deletedAt: new Date() },
          });
        }

        await tx.detailPembelian.deleteMany({ where: { idPembelian: id } });
        const createdDetails = await Promise.all(
          data.detailPembelian.map((detail) =>
            tx.detailPembelian.create({
              data: {
                idPembelian: id,
                asalSortimen: detail.asalSortimen,
                volume: detail.volume,
                hargaPerKubik: detail.hargaPerKubik,
              },
            }),
          ),
        );

        const supplier = data.idSupplier
          ? await tx.supplier.findUnique({ where: { idSupplier: data.idSupplier } })
          : null;
        const supplierName =
          supplier?.namaSupplier ?? (existing as any).supplier?.namaSupplier ?? null;
        const tanggal = data.tanggalBeli ? new Date(data.tanggalBeli) : new Date(existing.tanggalBeli);
        const tahun = tanggal.getFullYear();

        for (const detail of createdDetails) {
          const volume = Number((detail as any).volume ?? 0);
          const hargaPerKubik = Number((detail as any).hargaPerKubik ?? 0);
          const kavling = await tx.kavling.create({ data: { kodeKavling: `TEMP-${randomUUID()}` } });
          const kodeKavling = `KAV-${tahun}-${String(kavling.idKavling).padStart(3, '0')}`;
          await tx.kavling.update({ where: { idKavling: kavling.idKavling }, data: { kodeKavling } });
          const stok = await tx.stokLog.create({
            data: {
              idKavling: kavling.idKavling,
              idPembelian: id,
              asalSortimen: detail.asalSortimen,
              dimensiLog: `${volume.toFixed(3)} m3`,
              volumeLog: volume,
              statusLog: 'Log',
              suplier: supplierName,
              harga: Number((volume * hargaPerKubik).toFixed(2)),
              tanggalMasuk: tanggal,
            },
          });
          await tx.stokLog.update({ where: { idLog: stok.idLog }, data: { kodeLog: `L-${tahun}-${stok.idLog}` } });
        }
      }

      return tx.transaksiPembelian.update({
        where: { idPembelian: id },
        data: {
          ...(data.idSupplier !== undefined && {
            idSupplier: data.idSupplier,
          }),
          ...(data.tanggalBeli !== undefined && {
            tanggalBeli: new Date(data.tanggalBeli),
          }),
        },
        include: {
          supplier: true,
          detailPembelian: true,
          stokLogs: true,
        },
      });
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.$transaction(async (tx) => {
      const logs = await tx.stokLog.findMany({
        where: { idPembelian: id, deletedAt: null },
        select: { idLog: true },
      });
      const logIds = logs.map((l) => l.idLog);
      if (logIds.length > 0) {
        const usedCount = await tx.plank.count({
          where: { idLogAsal: { in: logIds }, deletedAt: null },
        });
        if (usedCount > 0) {
          throw new BadRequestException(
            'Pembelian tidak dapat dihapus karena sebagian log sudah diproses ke Sawmill.',
          );
        }
        await tx.stokLog.updateMany({
          where: { idLog: { in: logIds }, deletedAt: null },
          data: { deletedAt: new Date() },
        });
      }

      return tx.transaksiPembelian.update({
        where: { idPembelian: id },
        data: { deletedAt: new Date() },
      });
    });
  }
}
