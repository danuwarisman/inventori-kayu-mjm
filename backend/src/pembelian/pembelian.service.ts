import {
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
              panjang: detail.panjang,
              diameter: detail.diameter,
              dimensiLog: detail.dimensiLog,
              jumlahDipesan: detail.jumlahDipesan,
              hargaPerLog: detail.hargaPerLog,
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

      for (const detail of pembelian.detailPembelian) {
        const panjang = Number(detail.panjang);
        const diameter = Number(detail.diameter);

        const radiusMeter = diameter / 200;
        const panjangMeter = panjang / 100;

        const volumeLog = Number(
          (Math.PI * Math.pow(radiusMeter, 2) * panjangMeter).toFixed(3),
        );

        for (let i = 0; i < (detail.jumlahDipesan || 1); i++) {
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
              panjang,
              diameter,
              dimensiLog: detail.dimensiLog || `${panjang}x${diameter}`,
              volumeLog,
              statusLog: 'Log',
              suplier: supplier.namaSupplier,
              harga: detail.hargaPerLog,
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
    await this.findOne(id);

    return this.prisma.$transaction(async (tx) => {
      if (data.detailPembelian !== undefined) {
        await tx.detailPembelian.deleteMany({ where: { idPembelian: id } });
        await tx.detailPembelian.createMany({
          data: data.detailPembelian.map((detail) => ({
            idPembelian: id,
            asalSortimen: detail.asalSortimen,
            panjang: detail.panjang,
            diameter: detail.diameter,
            dimensiLog: detail.dimensiLog,
            jumlahDipesan: detail.jumlahDipesan,
            hargaPerLog: detail.hargaPerLog,
          })),
        });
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

    return this.prisma.transaksiPembelian.update({
      where: { idPembelian: id },
      data: { deletedAt: new Date() },
    });
  }
}
