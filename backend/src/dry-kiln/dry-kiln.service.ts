import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDryKilnDto } from './dto/create-dry-kiln.dto';
import { UpdateDryKilnDto } from './dto/update-dry-kiln.dto';

@Injectable()
export class DryKilnService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly includePalet = {
    palet: {
      include: {
        detailPalet: {
          where: { deletedAt: null },
          include: {
            plank: {
              include: {
                stokLog: true,
              },
            },
          },
        },
      },
    },
  };

  private mapDryKiln(item: any) {
    const palet = item.palet;
    const details = palet?.detailPalet ?? [];
    const planks = details
      .filter((detail: any) => detail.plank && !detail.plank.deletedAt)
      .map((detail: any) => detail.plank);

    const firstPlank = planks[0];
    const date = item.tanggalMasuk
      ? new Date(item.tanggalMasuk).toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0];

    return {
      idOven: item.idOven,
      idPalet: item.idPalet,
      id_palet: palet ? `PAL-${palet.idPalet}` : `PAL-${item.idPalet}`,
      id_backend: item.idOven,
      id_log: firstPlank?.stokLog?.kodeLog ?? '-',
      id_plank: firstPlank?.kodePlank ?? `PAL-${item.idPalet}`,
      kodeOven: item.kodeOven,
      sortimen: palet?.sortimen ?? item.sortimen ?? '-',
      panjang: firstPlank?.panjang ? Number(firstPlank.panjang) : 0,
      lebar: firstPlank?.lebar ? Number(firstPlank.lebar) : 0,
      tinggi: firstPlank?.tinggi ? Number(firstPlank.tinggi) : 0,
      volume: Number(palet?.totalVolume ?? item.volume ?? 0),
      grade: palet?.grade ?? item.grade ?? 'Grade A',
      stage: item.stage ?? item.statusPengeringan ?? 'in-drykiln',
      statusPengeringan: item.statusPengeringan ?? item.stage ?? 'in-drykiln',
      date,
      tanggalMasuk: item.tanggalMasuk,
      tanggalKeluar: item.tanggalKeluar,
      jumlahPlank:
        palet?._count?.detailPalet !== undefined
          ? palet._count.detailPalet
          : planks.length,
      planks: planks.map((plank: any) => ({
        idPlank: plank.idPlank,
        kodePlank: plank.kodePlank,
        kodeLog: plank.stokLog?.kodeLog ?? '-',
        idLog: plank.idLog ?? null,
        grade: plank.gradePapan,
        panjang: Number(plank.panjang ?? 0),
        lebar: Number(plank.lebar ?? 0),
        tinggi: Number(plank.tinggi ?? 0),
        volume: Number(plank.volumePlank ?? 0),
        stage: plank.stage,
      })),
    };
  }

  async findAll(sortimen?: string, stage?: string, date?: string) {
    const where: any = {
      deletedAt: null,
      palet: {
        deletedAt: null,
      },
    };

    if (sortimen && sortimen !== 'All Sortimen') {
      where.sortimen = sortimen;
    }

    if (stage === 'pra') {
      where.stage = { in: ['pra-drykiln', 'finish pra-drykiln'] };
    } else if (stage === 'oven') {
      where.stage = { in: ['in-drykiln', 'finish drykiln'] };
    } else if (stage) {
      where.stage = stage;
    }

    const items = await this.prisma.dryKiln.findMany({
      where,
      include: {
        palet: {
          select: {
            idPalet: true,
            sortimen: true,
            totalVolume: true,
            grade: true,
            _count: {
              select: {
                detailPalet: { where: { deletedAt: null } },
              },
            },
          },
        },
      },
      orderBy: { idOven: 'desc' },
    });

    const mapped = items.map((item) => this.mapDryKiln(item));

    if (date) {
      return mapped.filter((item) => item.date === date);
    }

    return mapped;
  }

  async findOne(id: number) {
    const item = await this.prisma.dryKiln.findFirst({
      where: { idOven: id, deletedAt: null },
      include: this.includePalet,
    });

    if (!item) {
      throw new NotFoundException(`Dry Kiln entry #${id} tidak ditemukan`);
    }

    return this.mapDryKiln(item);
  }

  async create(dto: CreateDryKilnDto) {
    return this.prisma.$transaction(async (tx) => {
      const palet = await tx.palet.findFirst({
        where: {
          idPalet: dto.idPalet,
          deletedAt: null,
        },
        include: {
          detailPalet: {
            where: { deletedAt: null },
            include: {
              plank: true,
            },
          },
          dryKilns: {
            where: { deletedAt: null },
          },
        },
      });

      if (!palet) {
        throw new NotFoundException(
          `Palet #${dto.idPalet} tidak ditemukan atau sudah dihapus`,
        );
      }

      if (palet.stage !== 'Pra-Dry Kiln') {
        throw new BadRequestException(
          'Palet tidak berada pada tahap Pra Dry Kiln',
        );
      }

      if (palet.dryKilns.length > 0) {
        throw new BadRequestException(
          'Palet ini sudah pernah dimasukkan ke Dry Kiln',
        );
      }

      const activeDetails = palet.detailPalet.filter(
        (detail) => detail.plank && !detail.plank.deletedAt,
      );

      if (activeDetails.length === 0) {
        throw new BadRequestException('Palet tidak memiliki Plank aktif');
      }

      const plankIds = activeDetails.map((detail) => detail.idPlank);

      const invalidPlank = activeDetails.find(
        (detail) => detail.plank.stage !== 'Pra-Dry Kiln',
      );

      if (invalidPlank) {
        throw new BadRequestException(
          'Semua Plank dalam Palet harus berada pada tahap Pra-Dry Kiln',
        );
      }

      const entryDate = dto.date ? new Date(dto.date) : new Date();

      if (Number.isNaN(entryDate.getTime())) {
        throw new BadRequestException('Tanggal masuk Dry Kiln tidak valid');
      }

      const created = await tx.dryKiln.create({
        data: {
          idPalet: palet.idPalet,
          sortimen: palet.sortimen,
          grade: palet.grade,
          volume: palet.totalVolume,
          tanggalMasuk: entryDate,
          statusPengeringan: 'in-drykiln',
          stage: 'in-drykiln',
        },
      });

      await tx.plank.updateMany({
        where: {
          idPlank: { in: plankIds },
          deletedAt: null,
        },
        data: {
          stage: 'in-drykiln',
        },
      });

      await tx.palet.update({
        where: { idPalet: palet.idPalet },
        data: {
          stage: 'in-drykiln',
          statusPalet: 'Dalam Dry Kiln',
        },
      });

      const result = await tx.dryKiln.findUnique({
        where: { idOven: created.idOven },
        include: this.includePalet,
      });

      return this.mapDryKiln(result);
    });
  }

  async update(id: number, dto: UpdateDryKilnDto) {
    const existing = await this.prisma.dryKiln.findFirst({
      where: { idOven: id, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException(`Dry Kiln entry #${id} tidak ditemukan`);
    }

    const updated = await this.prisma.dryKiln.update({
      where: { idOven: id },
      data: {
        ...(dto.date ? { tanggalMasuk: new Date(dto.date) } : {}),
      },
      include: this.includePalet,
    });

    return this.mapDryKiln(updated);
  }

  async remove(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.dryKiln.findFirst({
        where: { idOven: id, deletedAt: null },
        include: {
          palet: {
            include: {
              detailPalet: {
                where: { deletedAt: null },
              },
            },
          },
          hasilDryKiln: {
            where: { deletedAt: null },
          },
        },
      });

      if (!existing) {
        throw new NotFoundException(`Dry Kiln entry #${id} tidak ditemukan`);
      }

      if (existing.hasilDryKiln.length > 0) {
        throw new BadRequestException(
          'Dry Kiln tidak dapat dihapus karena sudah memiliki hasil pengeringan',
        );
      }

      await tx.dryKiln.update({
        where: { idOven: id },
        data: { deletedAt: new Date() },
      });

      if (existing.idPalet !== null) {
        const plankIds =
          existing.palet?.detailPalet.map((detail) => detail.idPlank) ?? [];

        if (plankIds.length > 0) {
          await tx.plank.updateMany({
            where: {
              idPlank: { in: plankIds },
              deletedAt: null,
            },
            data: { stage: 'Pra-Dry Kiln' },
          });
        }

        await tx.palet.update({
          where: { idPalet: existing.idPalet },
          data: {
            stage: 'Pra-Dry Kiln',
            statusPalet: 'Aktif',
          },
        });
      }

      return {
        success: true,
        message: `Dry Kiln #${id} berhasil dihapus`,
      };
    });
  }
}
