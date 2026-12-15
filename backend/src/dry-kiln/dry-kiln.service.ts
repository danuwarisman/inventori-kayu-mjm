import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StatusKelayakanKayu } from '../../generated/prisma/enums';
import { CreateDryKilnDto } from './dto/create-dry-kiln.dto';
import { UpdateDryKilnDto } from './dto/update-dry-kiln.dto';

@Injectable()
export class DryKilnService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly includePalet = {
    palet: true,
    detailDryKiln: {
      where: {
        deletedAt: null,
        plank: {
          deletedAt: null,
        },
      },
      include: {
        plank: {
          include: {
            stokLog: true,
          },
        },
      },
    },
  };

    private mapDryKiln(item: any) {
    const palet = item.palet;

    const planks = (item.detailDryKiln ?? [])
      .filter((detail: any) => detail.plank)
      .map((detail: any) => detail.plank);

    const firstPlank = planks[0];

    const totalVolumePlank = planks.reduce(
      (total: number, plank: any) => total + Number(plank.volumePlank ?? 0),
      0,
    );
    const finalVolume = totalVolumePlank > 0 ? totalVolumePlank : Number(item.volume ?? 0);

    const getRange = (values: number[]) => {
      const valid = values.filter((v) => Number.isFinite(v) && v > 0);
      if (valid.length === 0) return '-';

      const min = Math.min(...valid);
      const max = Math.max(...valid);

      return min === max ? `${min} cm` : `${min} cm - ${max} cm`;
    };

    const date = item.tanggalMasuk
      ? new Date(item.tanggalMasuk).toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0];

    return {
      idOven: item.idOven,
      idPalet: item.idPalet,
      id_palet: palet ? `PAL-${palet.idPalet}` : `PAL-${item.idPalet}`,
      id_backend: item.idOven,
      id_log: firstPlank?.stokLog?.kodeLog ?? item.kodeLog ?? '-',
      id_plank: firstPlank?.kodePlank ?? item.kodePlank ?? '-',
      kodeOven: item.kodeOven,
      sortimen: palet?.sortimen ?? item.sortimen ?? '-',

      panjang: Number(firstPlank?.panjang ?? item.panjang ?? 0),
      lebar: Number(firstPlank?.lebar ?? item.lebar ?? 0),
      tinggi: Number(firstPlank?.tinggi ?? item.tinggi ?? 0),

      panjangRange: getRange(
        planks.length ? planks.map((plank: any) => Number(plank.panjang ?? 0)) : [Number(item.panjang ?? 0)],
      ),
      lebarRange: getRange(
        planks.length ? planks.map((plank: any) => Number(plank.lebar ?? 0)) : [Number(item.lebar ?? 0)],
      ),

      volume: Number(finalVolume.toFixed(3)),
      grade: palet?.grade ?? item.grade ?? 'Grade A',
      stage: item.stage ?? item.statusPengeringan ?? 'in-drykiln',
      statusPengeringan:
        item.statusPengeringan ?? item.stage ?? 'in-drykiln',
      date,
      tanggalMasuk: item.tanggalMasuk,
      tanggalKeluar: item.tanggalKeluar,
      jumlahPlank: planks.length,

      planks: planks.map((plank: any) => ({
        idPlank: plank.idPlank,
        kodePlank: plank.kodePlank,
        kodeLog: plank.stokLog?.kodeLog ?? '-',
        idLog: plank.idLogAsal ?? null,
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
      include: this.includePalet,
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
          `Palet #${dto.idPalet} tidak ditemukan atau sudah dihapus`,
        );
      }

      if (palet.stage !== 'Pra-Dry Kiln') {
        throw new ConflictException(
          'Palet sudah berada di Dry Kiln atau tahap lain; kirim ulang tidak diperbolehkan',
        );
      }

      if (!dto.idPlanks || dto.idPlanks.length === 0) {
        throw new BadRequestException(
          'Pilih minimal satu Plank untuk diproses',
        );
      }

      const uniquePlankIds = [...new Set(dto.idPlanks)];

      if (uniquePlankIds.length !== dto.idPlanks.length) {
        throw new BadRequestException(
          'Terdapat ID Plank yang dipilih lebih dari satu kali',
        );
      }

      const activeDetails = palet.detailPalet.filter(
        (detail) => detail.plank && !detail.plank.deletedAt,
      );

      if (activeDetails.length === 0) {
        throw new BadRequestException('Palet tidak memiliki Plank aktif');
      }

      const selectedDetails = activeDetails.filter((detail) =>
        uniquePlankIds.includes(detail.idPlank),
      );

      if (selectedDetails.length !== uniquePlankIds.length) {
        throw new BadRequestException(
          'Terdapat Plank yang bukan bagian dari Palet ini atau sudah tidak aktif',
        );
      }

      const invalidPlank = selectedDetails.find(
        (detail) => detail.plank.stage !== 'Pra-Dry Kiln',
      );

      if (invalidPlank) {
        throw new BadRequestException(
          `Plank ID ${invalidPlank.idPlank} tidak tersedia untuk diproses`,
        );
      }

      const existingDetails = await tx.detailDryKiln.findMany({
        where: {
          idPlank: { in: uniquePlankIds },
          deletedAt: null,
          dryKiln: {
            deletedAt: null,
          },
        },
      });

      if (existingDetails.length > 0) {
        throw new ConflictException(
          'Terdapat Plank yang sudah masuk ke batch Dry Kiln lain',
        );
      }

      const selectedPlanks = selectedDetails.map(
        (detail) => detail.plank,
      );

      const totalVolume = selectedPlanks.reduce(
        (total, plank) => total + Number(plank.volumePlank ?? 0),
        0,
      );

      const entryDate = dto.date ? new Date(dto.date) : new Date();

      if (Number.isNaN(entryDate.getTime())) {
        throw new BadRequestException(
          'Tanggal masuk Dry Kiln tidak valid',
        );
      }

      const created = await tx.dryKiln.create({
        data: {
          idPalet: palet.idPalet,
          sortimen: palet.sortimen,
          grade: palet.grade,
          volume: Number(totalVolume.toFixed(3)),
          tanggalMasuk: entryDate,
          statusPengeringan: 'in-drykiln',
          stage: 'in-drykiln',
        },
      });

      await tx.detailDryKiln.createMany({
        data: uniquePlankIds.map((idPlank) => ({
          idOven: created.idOven,
          idPlank,
        })),
      });

      await tx.plank.updateMany({
        where: {
          idPlank: { in: uniquePlankIds },
          deletedAt: null,
        },
        data: {
          stage: 'in-drykiln',
        },
      });

      const selectedIdSet = new Set(uniquePlankIds);

      const remainingPlanks = activeDetails.filter(
        (detail) =>
          detail.plank.stage === 'Pra-Dry Kiln' &&
          !selectedIdSet.has(detail.idPlank),
      );

      await tx.palet.update({
        where: { idPalet: palet.idPalet },
        data:
          remainingPlanks.length > 0
            ? {
                stage: 'Pra-Dry Kiln',
                statusPalet: 'Aktif',
              }
            : {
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

  /**
   * Tanggal kalender WIB (UTC+7) sebagai Date UTC tengah malam.
   * Container berjalan di UTC, sedangkan tanggal bisnis dicatat dalam WIB —
   * tanpa penyesuaian ini "hari ini" bisa terbaca sebagai kemarin.
   */
  private wibDateOnly(value: Date): Date {
    const wib = new Date(value.getTime() + 7 * 60 * 60 * 1000);
    return new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()));
  }

  async update(id: number, dto: UpdateDryKilnDto) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.dryKiln.findFirst({
        where: { idOven: id, deletedAt: null },
        include: {
          detailDryKiln: {
            where: { deletedAt: null, plank: { deletedAt: null } },
            select: { idPlank: true },
          },
          hasilDryKiln: {
            where: { deletedAt: null },
            select: { idHasilOven: true },
          },
        },
      });

      if (!existing) {
        throw new NotFoundException(`Dry Kiln entry #${id} tidak ditemukan`);
      }

      if (dto.stage === 'finish drykiln' && existing.hasilDryKiln.length > 0) {
        throw new ConflictException(
          'Hasil oven sudah tercatat untuk batch ini; kirim ulang tidak diperbolehkan',
        );
      }

      const data: {
        tanggalMasuk?: Date;
        tanggalKeluar?: Date | null;
        stage?: string;
        statusPengeringan?: string;
      } = {};

      if (dto.date) {
        const masuk = new Date(dto.date);
        if (Number.isNaN(masuk.getTime())) {
          throw new BadRequestException('Tanggal masuk Dry Kiln tidak valid');
        }
        data.tanggalMasuk = masuk;
      }

      if (dto.tanggalKeluar !== undefined) {
        if (dto.tanggalKeluar === null) {
          data.tanggalKeluar = null;
        } else {
          const keluar = new Date(dto.tanggalKeluar);
          if (Number.isNaN(keluar.getTime())) {
            throw new BadRequestException('Tanggal keluar Dry Kiln tidak valid');
          }
          data.tanggalKeluar = keluar;
        }
      }

      if (dto.stage) {
        data.stage = dto.stage;
        data.statusPengeringan = dto.stage;

        if (dto.stage === 'finish drykiln') {
          if (data.tanggalKeluar === undefined && !existing.tanggalKeluar) {
            data.tanggalKeluar = this.wibDateOnly(new Date());
          }
        } else if (data.tanggalKeluar === undefined) {
          data.tanggalKeluar = null;
        }
      }

      const masukEfektif = data.tanggalMasuk ?? existing.tanggalMasuk ?? null;
      const keluarEfektif =
        data.tanggalKeluar !== undefined ? data.tanggalKeluar : existing.tanggalKeluar ?? null;

      // Bandingkan per tanggal kalender: kolom @db.Date tersimpan sebagai UTC
      // tengah malam, sedangkan `new Date()` memakai zona waktu server.
      if (
        masukEfektif &&
        keluarEfektif &&
        this.wibDateOnly(keluarEfektif) < this.wibDateOnly(masukEfektif)
      ) {
        throw new BadRequestException(
          'Tanggal keluar tidak boleh lebih awal dari tanggal masuk oven',
        );
      }

      if (dto.stage === 'finish drykiln' && dto.kadarAir === undefined) {
        throw new BadRequestException(
          'Kadar air akhir (%) wajib diisi saat menandai selesai pengeringan.',
        );
      }

      await tx.dryKiln.update({
        where: { idOven: id },
        data,
      });

      // Samakan stage plank dengan stage batch agar alur berikutnya konsisten.
      if (dto.stage) {
        const plankIds = existing.detailDryKiln.map((detail) => detail.idPlank);

        if (plankIds.length > 0) {
          await tx.plank.updateMany({
            where: { idPlank: { in: plankIds }, deletedAt: null },
            data: { stage: dto.stage },
          });
        }

        // Palet WAJIB ikut disinkronkan: Stock Reports menentukan siap-jual dari
        // Palet.stage. Tanpa ini palet tetap 'in-drykiln' sehingga semua plank
        // yang sudah finish dianggap masih diproses dan tidak pernah muncul
        // sebagai stok siap jual (BBT-DRY-004 / STOCK-003 / SALES-001).
        if (existing.idPalet) {
          const selesai = dto.stage === 'finish drykiln';

          await tx.palet.update({
            where: { idPalet: existing.idPalet },
            data: {
              stage: selesai ? 'Finish Dry-Kiln' : dto.stage,
              statusPalet: selesai ? 'Selesai' : 'Dalam Dry Kiln',
            },
          });
        }

        // Catat hasil oven (kadar air + kelayakan) per plank. Tanpa baris ini
        // statusKelayakan selalu null dan grade/volume akhir tidak pernah ada.
        await tx.hasilDryKiln.updateMany({
          where: { idOven: id, deletedAt: null },
          data: { deletedAt: new Date() },
        });

        if (dto.stage === 'finish drykiln' && plankIds.length > 0) {
          const planks = await tx.plank.findMany({
            where: { idPlank: { in: plankIds }, deletedAt: null },
            select: { idPlank: true, gradePapan: true, volumePlank: true },
          });

          if (planks.length > 0) {
            await tx.hasilDryKiln.createMany({
              data: planks.map((plank) => ({
                idOven: id,
                idPlank: plank.idPlank,
                gradeAkhir: plank.gradePapan,
                volumeAkhir: plank.volumePlank,
                kadarAirAkhir: dto.kadarAir as number,
                statusKelayakan:
                  (dto.statusKelayakan as StatusKelayakanKayu | undefined) ??
                  StatusKelayakanKayu.SIAP_JUAL,
              })),
            });
          }
        }
      }

      // Baca ulang setelah sinkronisasi plank agar respons mencerminkan data final.
      const updated = await tx.dryKiln.findUnique({
        where: { idOven: id },
        include: this.includePalet,
      });

      if (!updated) {
        throw new NotFoundException(`Dry Kiln entry #${id} tidak ditemukan`);
      }

      return this.mapDryKiln(updated);
    });
  }

    async remove(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.dryKiln.findFirst({
        where: {
          idOven: id,
          deletedAt: null,
        },
        include: {
          detailDryKiln: {
            where: { deletedAt: null },
            select: { idPlank: true },
          },
          palet: {
            include: {
              detailPalet: {
                where: { deletedAt: null },
                include: {
                  plank: {
                    select: {
                      idPlank: true,
                      stage: true,
                      deletedAt: true,
                    },
                  },
                },
              },
            },
          },
          hasilDryKiln: {
            where: { deletedAt: null },
          },
        },
      });

      if (!existing) {
        throw new NotFoundException(
          `Dry Kiln entry #${id} tidak ditemukan`,
        );
      }

      if (existing.hasilDryKiln.length > 0) {
        throw new BadRequestException(
          'Dry Kiln tidak dapat dihapus karena sudah memiliki hasil pengeringan',
        );
      }

      const now = new Date();
      const plankIds = existing.detailDryKiln.map(
        (detail) => detail.idPlank,
      );

      // Soft delete batch Dry Kiln.
      await tx.dryKiln.update({
        where: { idOven: id },
        data: { deletedAt: now },
      });

      // Soft delete detail Plank yang tercatat pada batch ini.
      await tx.detailDryKiln.updateMany({
        where: {
          idOven: id,
          deletedAt: null,
        },
        data: { deletedAt: now },
      });

      if (existing.idPalet !== null && plankIds.length > 0) {
        // Cari Plank yang masih digunakan oleh batch Dry Kiln aktif lain.
        const activeDetails = await tx.detailDryKiln.findMany({
          where: {
            idPlank: { in: plankIds },
            deletedAt: null,
            dryKiln: {
              deletedAt: null,
            },
          },
          select: {
            idPlank: true,
          },
        });

        const plankIdsInOtherBatches = new Set(
          activeDetails.map((detail) => detail.idPlank),
        );

        // Kembalikan hanya Plank yang tidak terhubung ke batch aktif lain.
        const plankIdsToRestore: number[] = plankIds.filter(
          (plankId) => !plankIdsInOtherBatches.has(plankId),
        ) as number[];

        if (plankIdsToRestore.length > 0) {
          await tx.plank.updateMany({
            where: {
              idPlank: { in: plankIdsToRestore },
              deletedAt: null,
            },
            data: { stage: 'Pra-Dry Kiln' },
          });
        }
      }

      if (existing.idPalet !== null) {
        // Ambil ulang kondisi Plank setelah proses pengembalian.
        const updatedPalet = await tx.palet.findFirst({
          where: {
            idPalet: existing.idPalet,
            deletedAt: null,
          },
          include: {
            detailPalet: {
              where: { deletedAt: null },
              include: {
                plank: {
                  select: {
                    stage: true,
                    deletedAt: true,
                  },
                },
              },
            },
          },
        });

        const hasAvailablePlank =
          updatedPalet?.detailPalet.some(
            (detail) =>
              detail.plank &&
              !detail.plank.deletedAt &&
              detail.plank.stage === 'Pra-Dry Kiln',
          ) ?? false;

        const otherActiveBatch = await tx.dryKiln.findFirst({
          where: {
            idPalet: existing.idPalet,
            idOven: { not: id },
            deletedAt: null,
          },
          select: { idOven: true },
        });

        await tx.palet.update({
          where: { idPalet: existing.idPalet },
          data: hasAvailablePlank
            ? {
                stage: 'Pra-Dry Kiln',
                statusPalet: 'Aktif',
              }
            : otherActiveBatch
              ? {
                  stage: 'in-drykiln',
                  statusPalet: 'Dalam Dry Kiln',
                }
              : {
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
