import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class StockReportsService {
  constructor(private readonly prisma: PrismaService) {}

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
    const palets = await this.prisma.palet.findMany({
      where: { deletedAt: null },
      // ponytail: tanpa `take` — batas 300 sebelumnya memotong laporan stok
      // secara diam-diam (volume & nilai jadi salah) begitu palet > 300.
      // Kalau nanti palet menembus ribuan, tambahkan paginasi eksplisit +
      // index pada deletedAt/idPalet, bukan batas tersembunyi.
      include: {
        detailPalet: {
          where: {
            deletedAt: null,
            plank: { deletedAt: null },
          },
          include: {
            plank: {
              include: {
                stokLog: true,
                hasilDryKiln: {
                  where: { deletedAt: null },
                  orderBy: { idHasilOven: 'desc' } as any,
                },
              },
            },
          },
        },
        dryKilns: {
          where: { deletedAt: null },
          orderBy: { idOven: 'desc' },
          take: 1,
        },
      },
      orderBy: { idPalet: 'desc' },
    });

    return palets.map((palet) => {
      const planks = palet.detailPalet.map((detail) => {
        const plank = detail.plank;
        const hasil = plank.hasilDryKiln[0] ?? null;

        const stage = String(plank.stage ?? '').toLowerCase();
        const palletStage = String(palet.stage ?? '').toLowerCase();
        const inProcess = ['pra-dry kiln', 'pra-drykiln', 'in-drykiln', 'dry kiln', 'dry-kiln'].includes(stage);
        // Palet yang masih di tahap proses (belum finish) tidak boleh menghasilkan plank siap jual,
        // meski ada plank yang stage-nya sudah finish karena data lama.
        const palletInProcess =
          ['pra-dry kiln', 'pra-drykiln', 'in-drykiln', 'dry kiln', 'dry-kiln'].includes(palletStage) &&
          !palletStage.startsWith('finish');
        const finishedStage = ['finish drykiln', 'finish dry-kiln', 'finish inventory', 'siap jual'].includes(stage);
        const statusKelayakan = hasil?.statusKelayakan ?? null;
        // Kalau hasil oven sudah dicatat, kelayakan itulah yang menentukan
        // (RUSAK / PENGERINGAN_ULANG tidak boleh masuk stok siap jual).
        // Tanpa hasil, jatuh kembali ke stage plank seperti sebelumnya.
        const siapJual =
          !inProcess &&
          !palletInProcess &&
          stage !== 'terjual' &&
          (statusKelayakan
            ? statusKelayakan === 'SIAP_JUAL'
            : finishedStage);

        return {
          idPlank: plank.idPlank,
          kodePlank: plank.kodePlank ?? `P-${plank.idPlank}`,
          idLogAsal: plank.idLogAsal ?? plank.stokLog?.idLog ?? null,
          kodeLog: plank.stokLog?.kodeLog ?? '-',
          sortimen: plank.stokLog?.asalSortimen ?? palet.sortimen ?? '-',
          grade: hasil?.gradeAkhir ?? plank.gradePapan,
          ketebalan: Number(plank.tinggi ?? 0),
          lebar: Number(plank.lebar ?? 0),
          panjang: Number(plank.panjang ?? 0),
          volume: Number(hasil?.volumeAkhir ?? plank.volumePlank),
          statusKelayakan,
          stage: plank.stage ?? null,
          siapJual,
        };
      });

      const siapJual = planks.filter((plank) => plank.siapJual);
      const totalVolumeSiapJual = siapJual.reduce(
        (total, plank) => total + plank.volume,
        0,
      );

      // Calculate Volume Log for Randomant (Rendemen)
      const uniqueLogs = Array.from(
        new Set(palet.detailPalet.map((d) => d.plank?.stokLog).filter(Boolean)),
      );
      const totalVolumeLog = uniqueLogs.reduce(
        (sum, log) => sum + Number(log?.volumeLog ?? 0),
        0,
      );

      const randomant =
        totalVolumeLog > 0
          ? Number(((totalVolumeSiapJual / totalVolumeLog) * 100).toFixed(2))
          : 45.0;

      const grade = palet.grade || 'Grade A';
      const thickness = planks[0]?.ketebalan || 2.5;
      const paletHarga = (palet as any).harga;
      const hargaSatuan =
        paletHarga !== null && paletHarga !== undefined
          ? Number(paletHarga)
          : this.calculateAutoPrice(grade, thickness, randomant);

      const totalHarga = Number((totalVolumeSiapJual * hargaSatuan).toFixed(2));

      return {
        idPalet: palet.idPalet,
        tanggalSticking: palet.tanggalSticking,
        statusPalet: palet.statusPalet,
        sortimen: palet.sortimen,
        grade,
        stage: palet.stage,
        jumlahPlank: planks.length,
        jumlahSiapJual: siapJual.length,
        totalVolume: Number(palet.totalVolume),
        totalVolumeSiapJual: Number(totalVolumeSiapJual.toFixed(3)),
        totalVolumeLog: Number(totalVolumeLog.toFixed(3)),
        randomant,
        hargaSatuan,
        totalHarga,
        dryKiln: palet.dryKilns[0] ?? null,
        detailPlank: planks,
      };
    });
  }

  async updatePrice(idPalet: number, harga: number) {
    const palet = await this.prisma.palet.findFirst({
      where: { idPalet, deletedAt: null },
    });

    if (!palet) {
      throw new NotFoundException(`Palet #${idPalet} tidak ditemukan`);
    }

    const updated = await this.prisma.palet.update({
      where: { idPalet },
      data: { harga } as any,
    });

    return {
      success: true,
      message: `Harga palet #${idPalet} berhasil diperbarui`,
      harga: Number((updated as any).harga),
    };
  }

  async getSummary() {
    const [reports, logAgg, praDryKilnAgg] = await Promise.all([
      this.findAll(),
      this.prisma.stokLog.aggregate({
        where: { deletedAt: null },
        _count: { _all: true },
        _sum: { volumeLog: true },
      }),
      this.prisma.plank.aggregate({
        where: { deletedAt: null, stage: 'Pra-Dry Kiln' },
        _count: { _all: true },
        _sum: { volumePlank: true },
      }),
    ]);
    const totalPalet = reports.length;
    const totalPlank = reports.reduce(
      (total, palet) => total + palet.jumlahPlank,
      0,
    );
    const totalSiapJual = reports.reduce(
      (total, palet) => total + palet.jumlahSiapJual,
      0,
    );
    const totalVolumeSiapJual = reports.reduce(
      (total, palet) => total + palet.totalVolumeSiapJual,
      0,
    );
    const totalNilaiStok = reports.reduce(
      (total, palet) => total + palet.totalHarga,
      0,
    );

    return {
      totalPalet,
      totalPlank,
      totalSiapJual,
      totalVolumeSiapJual: Number(totalVolumeSiapJual.toFixed(3)),
      totalNilaiStok: Number(totalNilaiStok.toFixed(2)),
      subtotalLog: {
        jumlah: logAgg._count._all,
        volume: Number(Number(logAgg._sum.volumeLog ?? 0).toFixed(3)),
      },
      subtotalPraDryKiln: {
        jumlah: praDryKilnAgg._count._all,
        volume: Number(Number(praDryKilnAgg._sum.volumePlank ?? 0).toFixed(3)),
      },
      byGrade: ['Grade A', 'Grade B', 'Grade C'].map((grade) => ({
        grade,
        jumlahPlank: reports.reduce(
          (total, palet) =>
            total +
            palet.detailPlank.filter(
              (plank) => plank.grade === grade && plank.siapJual,
            ).length,
          0,
        ),
      })),
    };
  }

  /**
   * Daftar plank siap jual untuk modul Sales.
   * Siap jual = bukan in-process (Pra-Dry Kiln / in-drykiln / Dry Kiln), bukan terjual,
   * dan (status kelayakan SIAP_JUAL atau stage sudah finish).
   */
  async listAvailablePlanks(filters?: {
    stage?: string;
    grade?: string;
    sortimen?: string;
  }) {
    const reports = await this.findAll();
    const sold = await this.prisma.detailPenjualan.findMany({
      where: {
        deletedAt: null,
        idPlank: { not: null },
        transaksiPenjualan: { deletedAt: null },
      },
      select: { idPlank: true },
    });
    const soldIds = new Set(sold.map((d) => d.idPlank).filter((v): v is number => v != null));

    let planks = reports.flatMap((palet) =>
      (palet.detailPlank || [])
        .filter((p: any) => p.siapJual && !soldIds.has(p.idPlank))
        .map((p: any) => ({
          idPlank: p.idPlank,
          kodePlank: p.kodePlank,
          idLogAsal: p.idLogAsal,
          kodeLog: p.kodeLog,
          sortimen: p.sortimen ?? palet.sortimen ?? '-',
          grade: p.grade,
          stage: p.stage ?? 'finish drykiln',
          panjang: p.panjang,
          lebar: p.lebar,
          tinggi: p.ketebalan,
          volume: p.volume,
          status: 'Available' as const,
        })),
    );

    if (filters?.grade) {
      planks = planks.filter((p) => String(p.grade).toLowerCase() === String(filters.grade).toLowerCase());
    }
    if (filters?.sortimen) {
      planks = planks.filter((p) => String(p.sortimen).toLowerCase() === String(filters.sortimen).toLowerCase());
    }
    // stage=ready-to-sale diperlakukan sama dengan default (siap jual)
    if (filters?.stage && !['ready-to-sale', 'ready', 'available'].includes(String(filters.stage).toLowerCase())) {
      planks = planks.filter((p) => String(p.stage).toLowerCase() === String(filters.stage).toLowerCase());
    }

    return planks;
  }
}
