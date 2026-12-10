import { randomUUID } from 'node:crypto';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLogDto } from './dto/create-log.dto';
import { UpdateLogDto } from './dto/update-log.dto';

@Injectable()
export class LogService {
  constructor(private readonly prisma: PrismaService) {}

  private mapLog(item: any) {
    const p = item.panjang ? Number(item.panjang) : 0;
    const d = item.diameter ? Number(item.diameter) : 0;
    const v = item.volumeLog ? Number(item.volumeLog) : 0;
    const totalVolumePlank = Array.isArray(item.planks)
      ? item.planks.reduce(
          (total: number, plank: any) =>
            total + Number(plank.volumePlank ?? 0),
          0,
        )
      : 0;

    const rendemen =
      v > 0 ? Number(((totalVolumePlank / v) * 100).toFixed(2)) : 0;

    const h = item.harga ? Number(item.harga) : 0;
    const kode = item.kodeLog || `L-${item.idLog}`;

    return {
      idKavling: item.idKavling,
      id_kavling: item.idKavling,
      kodeKavling: item.kavling?.kodeKavling ?? null,
      kode_kavling: item.kavling?.kodeKavling ?? null,

      idLog: item.idLog,
      id_log: kode,
      kodeLog: kode,
      idPembelian: item.idPembelian,
      asalSortimen: item.asalSortimen,
      sortimen: item.asalSortimen,
      panjang: p,
      diameter: d,
      dimensiLog: item.dimensiLog,
      volumeLog: v,
      totalVolumePlank,
      rendemen,
      volume: v,
      statusLog: item.statusLog,
      stage: item.statusLog,
      suplier:
        item.suplier ||
        item.transaksiPembelian?.supplier?.namaSupplier ||
        '-',
      harga: h,
      tanggalMasuk: item.tanggalMasuk,
      tanggal_masuk: item.tanggalMasuk
        ? new Date(item.tanggalMasuk).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0],
    };
  }

  async findAll(sortimen?: string, stage?: string) {
    const where: any = {
      deletedAt: null,
    };

    if (sortimen && sortimen !== 'All Sortimen') {
      where.asalSortimen = sortimen;
    }

    if (stage && stage !== 'All Stage') {
      where.statusLog = stage;
    }

    const logs = await this.prisma.stokLog.findMany({
      where,
      include: {
        kavling: true,
        transaksiPembelian: {
          include: { supplier: true },
        },
        planks: {
          where: {
            deletedAt: null,
          },
          select: {
            volumePlank: true,
          },
        },
      },
      orderBy: { idLog: 'desc' },
    });

    return logs.map((log) => this.mapLog(log));
  }

  async findOne(id: number) {
    const log = await this.prisma.stokLog.findFirst({
      where: {
        idLog: id,
        deletedAt: null,
      },
      include: {
        kavling: true,
        transaksiPembelian: {
          include: { supplier: true },
        },
        planks: {
          where: {
            deletedAt: null,
          },
          select: {
            volumePlank: true,
          },
        },
      },
    });

    if (!log) {
      throw new NotFoundException(`Log #${id} tidak ditemukan`);
    }

    return this.mapLog(log);
  }

  async create(dto: CreateLogDto) {
    // Log fisik punya panjang+diameter; log batch (kavling kubikasi) hanya punya volume.
    // Simpan null — jangan 0 — supaya tidak memicu validasi sawmill (@IsPositive).
    const pRaw = dto.panjang != null ? Number(dto.panjang) : NaN;
    const dRaw = dto.diameter != null ? Number(dto.diameter) : NaN;
    const p = Number.isFinite(pRaw) && pRaw > 0 ? pRaw : null;
    const d = Number.isFinite(dRaw) && dRaw > 0 ? dRaw : null;

    let vol = dto.volumeLog != null ? Number(dto.volumeLog) : undefined;
    if (vol !== undefined && (!Number.isFinite(vol) || vol <= 0)) {
      vol = undefined;
    }
    if (vol === undefined && p != null && d != null) {
      const rM = d / 200;
      const lM = p / 100;
      vol = Number((Math.PI * Math.pow(rM, 2) * lM).toFixed(3));
    }
    if (vol === undefined) {
      throw new BadRequestException(
        'Isi volume kubikasi, atau isi panjang dan diameter log.',
      );
    }

    const dimensiLog =
      p != null && d != null ? `${p} x ${d}` : `Kubikasi ${vol.toFixed(3)} m3`;

    const sortimen = dto.asalSortimen || 'Sortimen A';
    const status = dto.statusLog || dto.stage || 'Log';
    const tanggal = dto.tanggalMasuk ? new Date(dto.tanggalMasuk) : new Date();
    const tahun = new Date().getFullYear();
    const kodeKavlingInput = dto.kodeKavling?.trim();
    let suplier: string | null = dto.suplier?.trim() || null;

    if (kodeKavlingInput && status !== 'Log') {
      throw new BadRequestException(
        'Log baru ke Kavling harus memiliki status Log',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      let idKavling: number;

      if (kodeKavlingInput) {
        // Gunakan Kavling yang sudah ada.
        const kavling = await tx.kavling.findFirst({
          where: {
            kodeKavling: kodeKavlingInput,
            deletedAt: null,
          },
        });

        if (!kavling) {
          throw new NotFoundException(
            `Kavling ${kodeKavlingInput} tidak ditemukan`,
          );
        }

        // Periksa seluruh Log aktif dalam Kavling.
        const existingLogs = await tx.stokLog.findMany({
          where: {
            idKavling: kavling.idKavling,
            deletedAt: null,
          },
          select: {
            asalSortimen: true,
            statusLog: true,
            idPembelian: true,
            suplier: true,
          },
        });

        if (existingLogs.some((log) => log.idPembelian !== null)) {
          throw new BadRequestException(
            'Kavling dari transaksi pembelian tidak dapat ditambahkan Log manual',
          );
        }

        if (existingLogs.some((log) => log.statusLog !== 'Log')) {
          throw new BadRequestException(
            'Kavling sudah masuk proses produksi dan tidak dapat ditambahkan Log',
          );
        }

        if (existingLogs.some((log) => log.asalSortimen !== sortimen)) {
          throw new BadRequestException(
            'Sortimen Log baru harus sama dengan sortimen dalam Kavling',
          );
        }

        if (!suplier) {
          suplier = existingLogs.find((log) => log.suplier)?.suplier ?? null;
        }

        idKavling = kavling.idKavling;
      } else {
        // Jika tidak memilih Kavling, buat Kavling baru.
        const kavling = await tx.kavling.create({
          data: {
            kodeKavling: `TEMP-${randomUUID()}`,
          },
        });

        const kodeKavling = `KAV-${tahun}-${String(kavling.idKavling).padStart(
          3,
          '0',
        )}`;

        const updatedKavling = await tx.kavling.update({
          where: { idKavling: kavling.idKavling },
          data: { kodeKavling },
        });

        idKavling = updatedKavling.idKavling;
      }

      // Buat Log dengan relasi ke Kavling yang dipilih.
      const created = await tx.stokLog.create({
        data: {
          idKavling,
          kodeLog: undefined,
          asalSortimen: sortimen,
          panjang: p,
          diameter: d,
          dimensiLog,
          volumeLog: vol,
          statusLog: status,
          suplier,
          harga: dto.harga ? Number(dto.harga) : 0,
          tanggalMasuk: tanggal,
        },
      });

      // Kode Log tetap dibuat otomatis.
      const formattedKode = `L-${tahun}-${created.idLog}`;

      const updatedLog = await tx.stokLog.update({
        where: { idLog: created.idLog },
        data: { kodeLog: formattedKode },
        include: { kavling: true },
      });

      return this.mapLog(updatedLog);
    });
  }
  async update(id: number, dto: UpdateLogDto) {
    const existing = await this.prisma.stokLog.findFirst({
      where: {
        idLog: id,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw new NotFoundException(`Log #${id} tidak ditemukan`);
    }
    if (existing.idPembelian !== null) {
      throw new BadRequestException(
        'Log dari transaksi pembelian tidak dapat diubah',
      );
    }
    if (existing.statusLog !== 'Log') {
      throw new BadRequestException(
        'Hanya Log dengan status Log yang dapat diubah',
      );
    }
    const requestedStatus = dto.statusLog ?? dto.stage;
    if (
      requestedStatus !== undefined &&
      requestedStatus !== existing.statusLog
    ) {
      throw new BadRequestException(
        'Status Log hanya dapat diubah melalui proses produksi',
      );
    }

    const [prosesSawmill, plank, detailPenjualan] = await Promise.all([
      this.prisma.prosesSawmill.findFirst({
        where: { idLog: id, deletedAt: null },
      }),
      this.prisma.plank.findFirst({
        where: { idLogAsal: id, deletedAt: null },
      }),
      this.prisma.detailPenjualan.findFirst({
        where: { idLog: id },
      }),
    ]);

    if (prosesSawmill || plank || detailPenjualan) {
      throw new BadRequestException(
        'Log yang sudah digunakan dalam proses produksi atau penjualan tidak dapat diubah',
      );
    }
    const p =
      dto.panjang !== undefined
        ? Number(dto.panjang)
        : existing.panjang != null ? Number(existing.panjang) : null;
    const d =
      dto.diameter !== undefined
        ? Number(dto.diameter)
        : existing.diameter != null ? Number(existing.diameter) : null;

    let vol = dto.volumeLog;
    if (
      vol === undefined &&
      (dto.panjang !== undefined || dto.diameter !== undefined) &&
      p != null && d != null
    ) {
      const rM = d / 200;
      const lM = p / 100;
      vol = Number((Math.PI * Math.pow(rM, 2) * lM).toFixed(3));
    }

    const dimensiLog =
      p != null && d != null
        ? `${p} x ${d}`
        : vol !== undefined
          ? `Kubikasi ${Number(vol).toFixed(3)} m3`
          : existing.dimensiLog;

    const updated = await this.prisma.stokLog.update({
      where: { idLog: id },
      data: {
        ...(dto.kodeLog || dto.id_log
          ? { kodeLog: dto.kodeLog || dto.id_log }
          : {}),
        ...(dto.asalSortimen ? { asalSortimen: dto.asalSortimen } : {}),
        ...(dto.panjang !== undefined ? { panjang: p } : {}),
        ...(dto.diameter !== undefined ? { diameter: d } : {}),
        ...((dto.panjang !== undefined || dto.diameter !== undefined || vol !== undefined)
          ? { dimensiLog }
          : {}),
        ...(vol !== undefined ? { volumeLog: vol } : {}),
        ...(dto.statusLog || dto.stage
          ? { statusLog: dto.statusLog || dto.stage }
          : {}),
        ...(dto.suplier ? { suplier: dto.suplier } : {}),
        ...(dto.harga !== undefined ? { harga: Number(dto.harga) } : {}),
        ...(dto.tanggalMasuk
          ? { tanggalMasuk: new Date(dto.tanggalMasuk) }
          : {}),
      },
      include: {
        kavling: true,
      },
    });

    return this.mapLog(updated);
  }

  async remove(id: number) {
    const existing = await this.prisma.stokLog.findFirst({
      where: {
        idLog: id,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw new NotFoundException(`Log #${id} tidak ditemukan`);
    }

    if (existing.idPembelian !== null) {
      const prosesSawmill = await this.prisma.prosesSawmill.findFirst({
        where: {
          idLog: id,
          deletedAt: null,
        },
      });

      if (prosesSawmill) {
        throw new BadRequestException(
          'Log yang sudah masuk proses Sawmill tidak dapat diubah',
        );
      }
      throw new BadRequestException(
        'Log dari transaksi pembelian tidak dapat dihapus',
      );
    }

    const [prosesSawmill, plank, detailPenjualan] = await Promise.all([
      this.prisma.prosesSawmill.findFirst({
        where: { idLog: id, deletedAt: null },
      }),
      this.prisma.plank.findFirst({
        where: { idLogAsal: id, deletedAt: null },
      }),
      this.prisma.detailPenjualan.findFirst({
        where: { idLog: id },
      }),
    ]);

    if (prosesSawmill || plank || detailPenjualan) {
      throw new BadRequestException(
        'Log yang sudah digunakan dalam proses produksi atau penjualan tidak dapat dihapus',
      );
    }

    await this.prisma.stokLog.update({
      where: { idLog: id },
      data: { deletedAt: new Date() },
    });

    return {
      success: true,
      message: `Log #${id} berhasil dihapus`,
    };
  }
}
