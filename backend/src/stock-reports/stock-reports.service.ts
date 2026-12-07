import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class StockReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const palets = await this.prisma.palet.findMany({
      where: { deletedAt: null },
      include: {
        detailPalet: {
          where: {
            deletedAt: null,
            plank: { deletedAt: null },
          },
          include: {
            plank: {
              include: {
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
          grade: hasil?.gradeAkhir ?? plank.gradePapan,
          ketebalan: Number(plank.tinggi ?? 0),
          lebar: Number(plank.lebar ?? 0),
          panjang: Number(plank.panjang ?? 0),
          volume: Number(hasil?.volumeAkhir ?? plank.volumePlank),
          statusKelayakan: hasil?.statusKelayakanKayu ?? null,
          siapJual: hasil?.statusKelayakanKayu === 'SIAP_JUAL',
        };
      });

      const siapJual = planks.filter((plank) => plank.siapJual);
      const totalVolumeSiapJual = siapJual.reduce(
        (total, plank) => total + plank.volume,
        0,
      );

      return {
        idPalet: palet.idPalet,
        tanggalSticking: palet.tanggalSticking,
        statusPalet: palet.statusPalet,
        sortimen: palet.sortimen,
        grade: palet.grade,
        stage: palet.stage,
        jumlahPlank: planks.length,
        jumlahSiapJual: siapJual.length,
        totalVolume: Number(palet.totalVolume),
        totalVolumeSiapJual: Number(totalVolumeSiapJual.toFixed(3)),
        dryKiln: palet.dryKilns[0] ?? null,
        detailPlank: planks,
      };
    });
  }

  async getSummary() {
    const reports = await this.findAll();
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

    return {
      totalPalet: reports.length,
      totalPlank,
      totalSiapJual,
      totalVolumeSiapJual: Number(totalVolumeSiapJual.toFixed(3)),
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
