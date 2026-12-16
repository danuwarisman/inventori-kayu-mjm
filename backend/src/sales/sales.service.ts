import {
  ConflictException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSalesDto } from './dto/create-sales.dto';
import { StatusPenjualan } from '../../generated/prisma/enums';

@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  private assertPlankReadyToSell(plank: {
    idPlank: number;
    kodePlank?: string | null;
    stage?: string | null;
  }): void {
    const stage = String(plank.stage ?? '').toLowerCase();
    if (stage !== 'finish drykiln') {
      throw new BadRequestException(
        `Plank ${plank.kodePlank || `#${plank.idPlank}`} belum siap jual (stage: ${plank.stage ?? '-'}). Selesaikan proses drying kiln terlebih dahulu.`,
      );
    }
  }

  private async markPlankSold(
    tx: { plank: { updateMany: (args: unknown) => Promise<{ count: number }> } },
    plank: { idPlank: number; kodePlank?: string | null },
  ): Promise<void> {
    const sold = await tx.plank.updateMany({
      where: { idPlank: plank.idPlank, stage: 'finish drykiln', deletedAt: null },
      data: { stage: 'Terjual' },
    });
    if (sold.count !== 1) {
      throw new ConflictException(
        `Plank ${plank.kodePlank || `#${plank.idPlank}`} sudah terjual atau tidak siap jual (penjualan ganda ditolak).`,
      );
    }
  }

  private calculateAutoPrice(
    grade: string,
    thickness: number,
    randomant: number,
  ): number {
    const base =
      grade === 'Grade A' ? 4500000 : grade === 'Grade B' ? 3500000 : 2500000;
    const factor = 1 + Math.max(0, randomant - 40) / 200;
    return Math.round(base * factor);
  }

  async findAll() {
    return this.prisma.transaksiPenjualan.findMany({
      where: { deletedAt: null },
      include: {
        customer: true,
        user: {
          select: { id: true, username: true, nama: true },
        },
        detailPenjualan: {
          include: {
            plank: true,
          },
        },
      },
      orderBy: { idPenjualan: 'desc' },
    });
  }

  async findOne(id: number) {
    const sale = await this.prisma.transaksiPenjualan.findFirst({
      where: { idPenjualan: id, deletedAt: null },
      include: {
        customer: true,
        user: {
          select: { id: true, username: true, nama: true },
        },
        detailPenjualan: {
          include: {
            plank: true,
          },
        },
      },
    });

    if (!sale) {
      throw new NotFoundException(`Transaksi penjualan #${id} tidak ditemukan`);
    }

    return sale;
  }

  async create(dto: CreateSalesDto) {
    const customer = await this.prisma.customer.findUnique({
      where: { idCustomer: dto.idCustomer },
    });

    if (!customer || customer.deletedAt) {
      throw new NotFoundException('Customer tidak ditemukan');
    }

    if (!dto.idUser) {
      throw new BadRequestException('User tidak teridentifikasi. Silakan login ulang.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: dto.idUser },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('User tidak ditemukan');
    }

    const userId = dto.idUser as number;

    return this.prisma.$transaction(async (tx) => {
      const transaksi = await tx.transaksiPenjualan.create({
        data: {
          idCustomer: dto.idCustomer,
          idUserInput: userId,
          tanggalJual: new Date(dto.tanggalJual),
          statusPenjualan: StatusPenjualan.MENUNGGU,
        },
      });

      for (const item of dto.detailPenjualan) {
        if (!item.idPlank && !item.idPalet) {
          throw new BadRequestException(
            `Baris penjualan "${item.referensiBarang ?? '-'}" tidak memiliki plank yang valid. Pilih plank dari daftar stok siap jual.`,
          );
        }

        let hargaSatuan = item.hargaSatuan;
        let grade = 'Grade A';
        let thickness = 2.5;
        let randomant = 45;

        if (item.idPalet) {
          const palet = await tx.palet.findUnique({
            where: { idPalet: item.idPalet },
            include: {
              detailPalet: {
                include: {
                  plank: {
                    include: {
                      stokLog: true,
                    },
                  },
                },
              },
            },
          });

          if (!palet) {
            throw new NotFoundException(
              `Palet #${item.idPalet} tidak ditemukan`,
            );
          }

          grade = palet.grade || 'Grade A';
          const firstPlank = palet.detailPalet[0]?.plank;
          thickness = firstPlank ? Number(firstPlank.tinggi ?? 2.5) : 2.5;

          // Calculate randomant for palet
          const planks = palet.detailPalet.map((d) => d.plank);
          const totalVolPlank = planks.reduce(
            (sum, p) => sum + Number(p.volumePlank),
            0,
          );
          const uniqueLogs = Array.from(
            new Set(planks.map((p) => p.stokLog).filter(Boolean)),
          );
          const totalVolLog = uniqueLogs.reduce(
            (sum, l) => sum + Number(l?.volumeLog ?? 1),
            0,
          );
          randomant =
            totalVolLog > 0 ? (totalVolPlank / totalVolLog) * 100 : 45;

          if (!hargaSatuan) {
            hargaSatuan = (palet as any).harga
              ? Number((palet as any).harga)
              : this.calculateAutoPrice(grade, thickness, randomant);
          }

          for (const dPalet of palet.detailPalet) {
            if (String(dPalet.plank.stage ?? '').toLowerCase() === 'terjual') {
              throw new BadRequestException(
                `Plank ${dPalet.plank.kodePlank || `#${dPalet.idPlank}`} di palet ini sudah terjual (penjualan ganda ditolak).`,
              );
            }
            this.assertPlankReadyToSell(dPalet.plank);
            await this.markPlankSold(tx, dPalet.plank);
            await tx.detailPenjualan.create({
              data: {
                idPenjualan: transaksi.idPenjualan,
                referensiBarang: `PAL-${palet.idPalet}`,
                idPlank: dPalet.idPlank,
                kuantitasTerjual: dPalet.plank.volumePlank,
                hargaSatuan,
              },
            });

          }
        } else if (item.idPlank) {
          const plank = await tx.plank.findUnique({
            where: { idPlank: item.idPlank },
            include: { stokLog: true },
          });

          if (!plank) {
            throw new NotFoundException(
              `Plank #${item.idPlank} tidak ditemukan`,
            );
          }

          if (plank.deletedAt) {
            throw new BadRequestException(
              `Plank #${item.idPlank} sudah dihapus dan tidak bisa dijual.`,
            );
          }

          const requestedQty = Number(item.kuantitasTerjual);
          if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
            throw new BadRequestException(
              `Jumlah terjual untuk plank ${plank.kodePlank || `#${plank.idPlank}`} tidak valid.`,
            );
          }
          if (requestedQty > 1) {
            throw new BadRequestException(
              `Jumlah melebihi stok tersedia untuk plank ${plank.kodePlank || `#${plank.idPlank}`} (stok 1 pcs).`,
            );
          }

          if (String(plank.stage ?? '').toLowerCase() === 'terjual') {
            throw new BadRequestException(
              `Plank ${plank.kodePlank || `#${item.idPlank}`} sudah terjual (penjualan ganda ditolak).`,
            );
          }

          this.assertPlankReadyToSell(plank);

          const alreadySold = await tx.detailPenjualan.findFirst({
            where: {
              idPlank: plank.idPlank,
              deletedAt: null,
              transaksiPenjualan: { deletedAt: null },
            },
            select: { idDetail: true } as any,
          });

          if (alreadySold) {
            throw new BadRequestException(
              `Plank ${plank.kodePlank || `#${item.idPlank}`} sudah tercatat pada transaksi penjualan lain.`,
            );
          }

          grade = plank.gradePapan || 'Grade A';
          thickness = Number(plank.tinggi ?? 2.5);
          const logVol = plank.stokLog ? Number(plank.stokLog.volumeLog) : 1;
          randomant =
            logVol > 0 ? (Number(plank.volumePlank) / logVol) * 100 : 45;

          if (!hargaSatuan) {
            hargaSatuan = this.calculateAutoPrice(grade, thickness, randomant);
          }

          await this.markPlankSold(tx, plank);
          await tx.detailPenjualan.create({
            data: {
              idPenjualan: transaksi.idPenjualan,
              referensiBarang: plank.kodePlank || `PLK-${plank.idPlank}`,
              idPlank: plank.idPlank,
              kuantitasTerjual: item.kuantitasTerjual || plank.volumePlank,
              hargaSatuan,
            },
          });


        }
      }

      return tx.transaksiPenjualan.findUnique({
        where: { idPenjualan: transaksi.idPenjualan },
        include: {
          customer: true,
          user: { select: { id: true, username: true, nama: true } },
          detailPenjualan: {
            include: { plank: true },
          },
        },
      });
    });
  }

  async approve(id: number) {
    const sale = await this.findOne(id);
    if (sale.statusPenjualan === StatusPenjualan.DITOLAK) {
      throw new BadRequestException(
        'Transaksi penjualan sudah ditolak dan tidak dapat disetujui.',
      );
    }
    if (sale.statusPenjualan !== StatusPenjualan.MENUNGGU) {
      return sale;
    }
    await this.prisma.transaksiPenjualan.update({
      where: { idPenjualan: id },
      data: { statusPenjualan: StatusPenjualan.DISETUJUI },
    });
    return this.findOne(id);
  }

  async reject(id: number) {
    const sale = await this.findOne(id);
    if (
      sale.statusPenjualan === StatusPenjualan.DITOLAK ||
      sale.statusPenjualan === StatusPenjualan.DIBATALKAN
    ) {
      return sale;
    }
    await this.prisma.$transaction(async (tx) => {
      const details = await tx.detailPenjualan.findMany({
        where: { idPenjualan: id, deletedAt: null },
        select: { idDetail: true, idPlank: true },
      });
      const plankIds = details
        .map((d) => d.idPlank)
        .filter((v): v is number => v != null);
      if (plankIds.length) {
        await tx.plank.updateMany({
          where: {
            idPlank: { in: plankIds },
            stage: 'Terjual',
            deletedAt: null,
          },
          data: { stage: 'finish drykiln' },
        });
        await tx.detailPenjualan.updateMany({
          where: { idDetail: { in: details.map((d) => d.idDetail) } },
          data: { deletedAt: new Date() },
        });
      }
      await tx.transaksiPenjualan.update({
        where: { idPenjualan: id },
        data: { statusPenjualan: StatusPenjualan.DITOLAK },
      });
    });
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.findOne(id);
    return this.prisma.$transaction(async (tx) => {
      const details = await tx.detailPenjualan.findMany({
        where: { idPenjualan: id, deletedAt: null, idPlank: { not: null } },
        select: { idDetail: true, idPlank: true },
      });

      // Kembalikan plank yang tadinya terjual agar bisa dijual lagi.
      const plankIds = details
        .map((d) => d.idPlank)
        .filter((v): v is number => v != null);
      if (plankIds.length) {
        await tx.plank.updateMany({
          where: { idPlank: { in: plankIds }, stage: 'Terjual', deletedAt: null },
          data: { stage: 'finish drykiln' },
        });
        await tx.detailPenjualan.updateMany({
          where: { idDetail: { in: details.map((d) => d.idDetail) } },
          data: { deletedAt: new Date() },
        });
      }

      return tx.transaksiPenjualan.update({
        where: { idPenjualan: id },
        data: { deletedAt: new Date() },
      });
    });
  }
}
