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
      take: 300,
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

        return {
          idPlank: plank.idPlank,
          kodePlank: plank.kodePlank ?? `P-${plank.idPlank}`,
          kodeLog: plank.stokLog?.kodeLog ?? '-',
          grade: hasil?.gradeAkhir ?? plank.gradePapan,
          ketebalan: Number(plank.tinggi ?? 0),
          lebar: Number(plank.lebar ?? 0),
          panjang: Number(plank.panjang ?? 0),
          volume: Number(hasil?.volumeAkhir ?? plank.volumePlank),
          statusKelayakan: hasil?.statusKelayakan ?? null,
          siapJual:
            hasil?.statusKelayakan === 'SIAP_JUAL' ||
            plank.stage === 'in-drykiln' ||
            plank.stage === 'Pra-Dry Kiln',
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
    const reports = await this.findAll();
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
}
