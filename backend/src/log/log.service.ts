import { randomUUID } from 'node:crypto';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLogDto } from './dto/create-log.dto';
import { UpdateLogDto } from './dto/update-log.dto';

// Rentang diameter per sortimen berdasarkan data sample (BT11 Lorejo-Blitar):
// A2 27-28, A3 30-38, A4 41-45. A5 belum ada datanya, jadi belum divalidasi.
const SORTIMEN_DIAMETER_RANGE: Record<string, [number, number]> = {
  A2: [27, 28],
  A3: [30, 38],
  A4: [41, 45],
};

export function validateDiameterRange(
  sortimen: string,
  diameter?: number | null,
): void {
  if (diameter == null) return;
  const match = String(sortimen).toUpperCase().match(/A(\d)/);
  if (!match) return;
  const range = SORTIMEN_DIAMETER_RANGE[`A${match[1]}`];
  if (!range) return;
  if (diameter < range[0] || diameter > range[1]) {
    throw new BadRequestException(
      `Diameter ${diameter} tidak valid untuk sortimen ${sortimen}; rentang ${range[0]}-${range[1]}.`,
    );
  }
}

function calculateLogVolume(p: number, d: number): number {
  const pRound = Math.round(p / 10) * 10;
  const dRound = Math.round(d);
  const key = `${pRound}x${dRound}`;
  const DKB_TABLE: Record<string, number> = {
    "100x26": 0.061, "100x28": 0.07, "100x30": 0.07, "100x31": 0.08, "100x32": 0.08, "100x33": 0.09, "100x34": 0.09, "100x35": 0.1, "100x36": 0.1, "100x37": 0.11, "100x38": 0.12,
    "110x27": 0.072, "110x30": 0.08, "110x31": 0.09, "110x34": 0.1, "110x35": 0.11,
    "120x26": 0.072, "120x28": 0.083, "120x30": 0.09, "120x31": 0.09, "120x33": 0.11, "120x35": 0.12, "120x38": 0.14, "120x40": 0.15, "120x43": 0.18,
    "130x30": 0.1, "130x32": 0.11, "130x40": 0.17, "130x41": 0.17,
    "140x30": 0.1, "140x32": 0.12, "140x34": 0.13, "140x35": 0.14, "140x38": 0.16,
    "150x26": 0.09, "150x27": 0.096, "150x28": 0.103, "150x30": 0.11, "150x31": 0.12, "150x32": 0.13, "150x33": 0.13, "150x34": 0.14, "150x35": 0.15, "150x36": 0.16, "150x37": 0.17, "150x38": 0.17, "150x41": 0.2, "150x43": 0.22, "150x48": 0.27,
    "160x26": 0.096, "160x27": 0.103, "160x30": 0.12, "160x31": 0.13, "160x32": 0.13, "160x35": 0.16, "160x38": 0.19, "160x44": 0.24, "160x49": 0.3,
    "170x26": 0.102, "170x27": 0.109, "170x30": 0.13, "170x31": 0.13, "170x33": 0.15, "170x35": 0.17, "170x48": 0.31,
    "180x26": 0.108, "180x27": 0.115, "180x30": 0.13, "180x31": 0.14, "180x32": 0.15, "180x35": 0.18, "180x36": 0.19, "180x38": 0.21, "180x40": 0.23, "180x41": 0.24, "180x44": 0.28,
    "190x26": 0.113, "190x27": 0.122, "190x30": 0.14, "190x31": 0.16, "190x32": 0.16, "190x33": 0.17, "190x34": 0.18, "190x37": 0.21, "190x40": 0.24, "190x41": 0.26, "190x44": 0.29, "190x45": 0.3,
    "200x26": 0.12, "200x27": 0.128, "200x28": 0.137, "200x30": 0.15, "200x31": 0.16, "200x32": 0.17, "200x33": 0.18, "200x34": 0.19, "200x35": 0.2, "200x36": 0.21, "200x37": 0.22, "200x38": 0.23, "200x40": 0.26, "200x41": 0.27, "200x42": 0.28, "200x43": 0.29, "200x57": 0.5,
    "210x26": 0.127, "210x27": 0.137, "210x28": 0.146, "210x30": 0.16, "210x31": 0.17, "210x32": 0.18, "210x33": 0.19, "210x34": 0.2, "210x37": 0.23, "210x41": 0.28, "210x42": 0.3,
    "220x26": 0.135, "220x27": 0.145, "220x30": 0.17, "220x33": 0.2, "220x35": 0.22, "220x37": 0.24,
    "230x32": 0.2, "230x33": 0.21, "230x37": 0.26, "230x38": 0.27,
    "240x27": 0.161, "240x30": 0.18, "240x31": 0.19, "240x32": 0.2, "240x38": 0.28,
    "250x26": 0.158, "250x27": 0.17, "250x28": 0.181, "250x30": 0.19, "250x31": 0.2, "250x32": 0.21, "250x33": 0.23, "250x38": 0.29,
    "260x27": 0.176, "260x31": 0.21, "260x32": 0.22, "260x34": 0.25,
    "270x32": 0.23, "270x40": 0.35,
    "280x27": 0.19, "280x36": 0.3,
    "290x31": 0.24
  };
  if (DKB_TABLE[key] !== undefined) {
    return DKB_TABLE[key];
  }
  const silinder = (Math.PI / 4) * Math.pow(d / 100, 2) * (p / 100);
  return Number((silinder * 1.0596).toFixed(3));
}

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
      vol = calculateLogVolume(p, d);
    }
    if (vol === undefined) {
      throw new BadRequestException(
        'Isi volume kubikasi, atau isi panjang dan diameter log.',
      );
    }

    const dimensiLog =
      p != null && d != null ? `${p} x ${d}` : `Kubikasi ${vol.toFixed(3)} m3`;

    const sortimen = dto.asalSortimen || 'Sortimen A';
    validateDiameterRange(sortimen, d);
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

    validateDiameterRange(dto.asalSortimen || existing.asalSortimen, d);

    let vol = dto.volumeLog;
    if (
      vol === undefined &&
      (dto.panjang !== undefined || dto.diameter !== undefined) &&
      p != null && d != null
    ) {
      vol = calculateLogVolume(p, d);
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
