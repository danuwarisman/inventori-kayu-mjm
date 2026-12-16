import 'dotenv/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

interface SampleLog {
  kodeLog: string;
  asalSortimen: string;
  panjang: number;
  diameter: number;
  volumeLog: number;
  tanggalMasuk: string;
  statusLog: string;
}

interface SamplePlank {
  kodePlank: string;
  kodeLog: string;
  gradePapan: string;
  rawGrade: string;
  panjang: number;
  lebar: number;
  tinggi: number;
  volumePlank: number;
  golTebal: string | null;
  sortimen: string;
}

interface SampleBatch {
  kodeKavling: string;
  tanggal: string;
  asal: string;
  logs: SampleLog[];
  planks: SamplePlank[];
}

interface SamplePallet {
  kodePalet: string;
  tanggalSticking: string;
  rawGrade: string;
  grade: string;
  sortimen: string;
  ketebalanMin: number;
  ketebalanMax: number;
  lebarMin: number;
  lebarMax: number;
  panjangMin: number;
  panjangMax: number;
  totalVolume: number;
  plankKodes: string[];
}

interface SampleDataset {
  metadata: {
    source: string;
    supplier: {
      namaSupplier: string;
      alamatSupplier: string;
      kontakSupplier: string;
    };
    counts: Record<string, number>;
  };
  batches: SampleBatch[];
  pallets: SamplePallet[];
}

/** Resolve sample dataset whether running from source (ts-node) or compiled dist/. */
function resolveSampleDatasetPath(): string {
  const candidates = [
    path.resolve(__dirname, 'data', 'sample-factory.json'),
    path.resolve(process.cwd(), 'prisma', 'data', 'sample-factory.json'),
    path.resolve(
      process.cwd(),
      'backend',
      'prisma',
      'data',
      'sample-factory.json',
    ),
  ];

  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (!found) {
    throw new Error(
      `File sample-factory.json tidak ditemukan di: ${candidates.join(', ')}`,
    );
  }
  return found;
}

/** Map 64 factory pallets across Pra Dry-Kiln, active Oven, and Finish Dry-Kiln stages for full E2E coverage. */
function resolvePalletLifecycle(
  index: number,
  total: number,
): {
  paletStage: string;
  statusPalet: string;
  plankStage: string;
  dryKilnStage: 'pra-drykiln' | 'in-drykiln' | 'finish drykiln';
} {
  if (index >= Math.max(0, total - 6)) {
    return {
      paletStage: 'Pra-Dry Kiln',
      statusPalet: 'Active',
      plankStage: 'Pra-Dry Kiln',
      dryKilnStage: 'pra-drykiln',
    };
  }
  if (index >= Math.floor(total * 0.53)) {
    return {
      paletStage: 'Dry-Kiln',
      statusPalet: 'Oven',
      plankStage: 'Dry Kiln',
      dryKilnStage: 'in-drykiln',
    };
  }
  return {
    paletStage: 'Finish Dry-Kiln',
    statusPalet: 'Selesai',
    plankStage: 'Finish Inventory',
    dryKilnStage: 'finish drykiln',
  };
}

async function main() {
  const dryRunRequested = process.argv.includes('--dry-run');
  const resetRequested = process.argv.includes('--reset');
  const dataset = JSON.parse(
    fs.readFileSync(resolveSampleDatasetPath(), 'utf-8'),
  ) as SampleDataset;

  if (dryRunRequested) {
    const logCodes = new Set(
      dataset.batches.flatMap((b) => b.logs.map((l) => l.kodeLog)),
    );
    const sawnLogs = new Set(
      dataset.batches.flatMap((b) => b.planks.map((p) => p.kodeLog)),
    );
    const plankCodes = new Set(
      dataset.batches.flatMap((b) => b.planks.map((p) => p.kodePlank)),
    );
    const palletLinks = dataset.pallets.reduce(
      (sum, p) => sum + p.plankKodes.filter((k) => plankCodes.has(k)).length,
      0,
    );
    const unsawnLogs = Array.from(logCodes).filter((k) => !sawnLogs.has(k));

    console.log('Dry-run dataset sampel PT MJM valid:', {
      source: dataset.metadata.source,
      supplier: dataset.metadata.supplier.namaSupplier,
      batches: dataset.batches.length,
      kavlings: dataset.batches.map((b) => b.kodeKavling),
      logs: logCodes.size,
      unsawnLogs,
      sawmills: sawnLogs.size,
      planks: plankCodes.size,
      pallets: dataset.pallets.length,
      palletLinks,
    });
    return;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL belum diset di environment/.env. Seed dibatalkan.',
    );
  }

  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    const sampleKavlingCodes = Array.from(
      new Set(dataset.batches.map((b) => b.kodeKavling)),
    );
    const samplePrefixes = Array.from(
      new Set(sampleKavlingCodes.map((kode) => `${kode}.`)),
    );
    const existingSampleLogs = await prisma.stokLog.findMany({
      where: {
        OR: samplePrefixes.map((prefix) => ({
          kodeLog: { startsWith: prefix },
        })),
      },
      select: { idLog: true },
    });

    if (existingSampleLogs.length > 0 && !resetRequested) {
      console.log(
        `Data sampel PT MJM (${existingSampleLogs.length} log BT10–BT18) sudah ada di database. Jalankan dengan --reset bila ingin menimpa ulang.`,
      );
      return;
    }

    const plankStageByKode = new Map<string, string>();
    const palletLifecycleByKode = new Map<
      string,
      ReturnType<typeof resolvePalletLifecycle>
    >();

    dataset.pallets.forEach((pal, idx) => {
      const lifecycle = resolvePalletLifecycle(idx, dataset.pallets.length);
      palletLifecycleByKode.set(pal.kodePalet, lifecycle);
      for (const kodePlank of pal.plankKodes) {
        plankStageByKode.set(kodePlank, lifecycle.plankStage);
      }
    });

    const summary = await prisma.$transaction(
      async (tx) => {
        if (resetRequested && existingSampleLogs.length > 0) {
          const logIds = existingSampleLogs.map((l) => l.idLog);
          const samplePlanks = await tx.plank.findMany({
            where: { idLogAsal: { in: logIds } },
            select: { idPlank: true },
          });
          const plankIds = samplePlanks.map((p) => p.idPlank);

          const samplePalets = plankIds.length
            ? await tx.detailPalet.findMany({
                where: { idPlank: { in: plankIds } },
                select: { idPalet: true },
              })
            : [];
          const paletIds = Array.from(
            new Set(samplePalets.map((d) => d.idPalet)),
          );

          if (logIds.length > 0 || plankIds.length > 0) {
            await tx.detailPenjualan.deleteMany({
              where: {
                OR: [
                  ...(logIds.length > 0 ? [{ idLog: { in: logIds } }] : []),
                  ...(plankIds.length > 0
                    ? [{ idPlank: { in: plankIds } }]
                    : []),
                ],
              },
            });
          }

          if (plankIds.length > 0 || paletIds.length > 0) {
            if (plankIds.length > 0) {
              await tx.hasilDryKiln.deleteMany({
                where: { idPlank: { in: plankIds } },
              });
            }
            await tx.detailPalet.deleteMany({
              where: {
                OR: [
                  ...(plankIds.length > 0
                    ? [{ idPlank: { in: plankIds } }]
                    : []),
                  ...(paletIds.length > 0
                    ? [{ idPalet: { in: paletIds } }]
                    : []),
                ],
              },
            });
          }

          const sampleDryKilns = await tx.dryKiln.findMany({
            where: {
              OR: [
                ...samplePrefixes.map((prefix) => ({
                  kodeLog: { startsWith: prefix },
                })),
                ...(paletIds.length > 0
                  ? [{ idPalet: { in: paletIds } }]
                  : []),
              ],
            },
            select: { idOven: true },
          });
          const ovenIds = sampleDryKilns.map((d) => d.idOven);
          if (ovenIds.length > 0) {
            await tx.detailDryKiln.deleteMany({
              where: { idOven: { in: ovenIds } },
            });
            await tx.hasilDryKiln.deleteMany({
              where: { idOven: { in: ovenIds } },
            });
            await tx.dryKiln.deleteMany({
              where: { idOven: { in: ovenIds } },
            });
          }

          if (paletIds.length > 0) {
            await tx.palet.deleteMany({
              where: { idPalet: { in: paletIds } },
            });
          }
          if (plankIds.length > 0) {
            await tx.plank.deleteMany({
              where: { idPlank: { in: plankIds } },
            });
          }
          await tx.prosesSawmill.deleteMany({
            where: { idLog: { in: logIds } },
          });
          await tx.stokLog.deleteMany({
            where: { idLog: { in: logIds } },
          });
          await tx.kavling.deleteMany({
            where: {
              kodeKavling: { in: sampleKavlingCodes },
              stokLogs: { none: {} },
            },
          });
        }

        const existingKavlings = await tx.kavling.findMany({
          where: { kodeKavling: { in: sampleKavlingCodes } },
          select: { idKavling: true, kodeKavling: true, deletedAt: true },
        });
        const existingKavlingByKode = new Map(
          existingKavlings.map((k) => [k.kodeKavling, k]),
        );

        const missingKavlings = sampleKavlingCodes
          .filter((kode) => !existingKavlingByKode.has(kode))
          .map((kodeKavling) => ({ kodeKavling }));

        if (missingKavlings.length > 0) {
          await tx.kavling.createMany({ data: missingKavlings });
        }

        const restoredIds = existingKavlings
          .filter((k) => k.deletedAt !== null)
          .map((k) => k.idKavling);
        if (restoredIds.length > 0) {
          await tx.kavling.updateMany({
            where: { idKavling: { in: restoredIds } },
            data: { deletedAt: null },
          });
        }

        const kavlings = await tx.kavling.findMany({
          where: { kodeKavling: { in: sampleKavlingCodes } },
          select: { idKavling: true, kodeKavling: true },
        });
        const kavlingIdByKode = new Map(
          kavlings.map((k) => [k.kodeKavling, k.idKavling]),
        );

        const existingSupplier = await tx.supplier.findFirst({
          where: {
            namaSupplier: dataset.metadata.supplier.namaSupplier,
            deletedAt: null,
          },
        });
        const supplier =
          existingSupplier ??
          (await tx.supplier.create({
            data: dataset.metadata.supplier,
          }));

        const allLogPayloads = dataset.batches.flatMap((batch) => {
          const idKavling = kavlingIdByKode.get(batch.kodeKavling);
          if (!idKavling) {
            throw new Error(`Kavling ${batch.kodeKavling} gagal disiapkan.`);
          }
          return batch.logs.map((log) => ({
            idKavling,
            kodeLog: log.kodeLog,
            asalSortimen: log.asalSortimen,
            panjang: log.panjang,
            diameter: log.diameter,
            dimensiLog: `${log.panjang}x${log.diameter}`,
            volumeLog: log.volumeLog,
            statusLog: log.statusLog,
            suplier: supplier.namaSupplier,
            harga: 0,
            tanggalMasuk: new Date(log.tanggalMasuk),
          }));
        });

        await tx.stokLog.createMany({ data: allLogPayloads });

        const insertedLogs = await tx.stokLog.findMany({
          where: {
            kodeLog: { in: allLogPayloads.map((l) => l.kodeLog) },
            deletedAt: null,
          },
          select: { idLog: true, kodeLog: true },
        });
        const logIdByKode = new Map<string, number>();
        for (const row of insertedLogs) {
          if (row.kodeLog) logIdByKode.set(row.kodeLog, row.idLog);
        }

        const sawnLogMetaByKode = new Map<
          string,
          { idLog: number; tanggal: string }
        >();
        for (const batch of dataset.batches) {
          const sawnKodesInBatch = new Set(batch.planks.map((p) => p.kodeLog));
          for (const kodeLog of sawnKodesInBatch) {
            const idLog = logIdByKode.get(kodeLog);
            if (idLog) {
              sawnLogMetaByKode.set(kodeLog, { idLog, tanggal: batch.tanggal });
            }
          }
        }

        const sawmillPayloads = Array.from(sawnLogMetaByKode.entries()).map(
          ([kodeLog, meta]) => ({
            kodeSawmill: `SWM-${kodeLog}`,
            idLog: meta.idLog,
            tanggalProses: new Date(meta.tanggal),
            statusSawmill: 'finish Sawmill',
          }),
        );
        await tx.prosesSawmill.createMany({ data: sawmillPayloads });

        const insertedSawmills = await tx.prosesSawmill.findMany({
          where: {
            idLog: { in: sawmillPayloads.map((s) => s.idLog) },
            deletedAt: null,
          },
          select: { idSawmill: true, idLog: true },
        });
        const sawmillIdByLogId = new Map<number, number>();
        for (const row of insertedSawmills) {
          sawmillIdByLogId.set(row.idLog, row.idSawmill);
        }

        const allPlankPayloads: Array<{
          kodePlank: string;
          idSawmill: number;
          idLogAsal: number;
          gradePapan: string;
          dimensiPlank: string;
          tinggi: number;
          lebar: number;
          panjang: number;
          volumePlank: number;
          stage: string;
        }> = [];
        const plankSourceByKode = new Map<string, SamplePlank>();

        for (const batch of dataset.batches) {
          for (const plank of batch.planks) {
            const idLogAsal = logIdByKode.get(plank.kodeLog);
            if (!idLogAsal) continue;
            const idSawmill = sawmillIdByLogId.get(idLogAsal);
            if (!idSawmill) continue;

            plankSourceByKode.set(plank.kodePlank, plank);
            allPlankPayloads.push({
              kodePlank: plank.kodePlank,
              idSawmill,
              idLogAsal,
              gradePapan: plank.gradePapan,
              dimensiPlank: `${plank.panjang}x${plank.lebar}x${plank.tinggi}`,
              tinggi: plank.tinggi,
              lebar: plank.lebar,
              panjang: plank.panjang,
              volumePlank: plank.volumePlank,
              stage: plankStageByKode.get(plank.kodePlank) ?? 'Sawmill',
            });
          }
        }

        await tx.plank.createMany({ data: allPlankPayloads });

        const insertedPlanks = await tx.plank.findMany({
          where: {
            kodePlank: { in: allPlankPayloads.map((p) => p.kodePlank) },
            deletedAt: null,
          },
          select: { idPlank: true, kodePlank: true },
        });
        const plankIdByKode = new Map<string, number>();
        for (const row of insertedPlanks) {
          if (row.kodePlank) plankIdByKode.set(row.kodePlank, row.idPlank);
        }

        const detailPaletRows: Array<{ idPalet: number; idPlank: number }> = [];
        const dryKilnRows: Array<{
          idPalet: number;
          kodeOven: string;
          sortimen: string;
          grade: string;
          panjang: number;
          lebar: number;
          tinggi: number;
          volume: number;
          tanggalMasuk: Date;
          statusPengeringan: string;
          stage: string;
          kodeLog: string;
          kodePlank: string;
        }> = [];

        for (const pallet of dataset.pallets) {
          const lifecycle = palletLifecycleByKode.get(pallet.kodePalet)!;
          const createdPalet = await tx.palet.create({
            data: {
              tanggalSticking: new Date(pallet.tanggalSticking),
              statusPalet: lifecycle.statusPalet,
              sortimen: pallet.sortimen.slice(0, 50),
              grade: pallet.grade,
              totalVolume: pallet.totalVolume,
              stage: lifecycle.paletStage,
            },
          });

          for (const kodePlank of pallet.plankKodes) {
            const idPlank = plankIdByKode.get(kodePlank);
            const src = plankSourceByKode.get(kodePlank);
            if (!idPlank || !src) continue;

            detailPaletRows.push({
              idPalet: createdPalet.idPalet,
              idPlank,
            });
            dryKilnRows.push({
              idPalet: createdPalet.idPalet,
              kodeOven: pallet.kodePalet,
              sortimen: src.sortimen,
              grade: pallet.grade,
              panjang: src.panjang,
              lebar: src.lebar,
              tinggi: src.tinggi,
              volume: src.volumePlank,
              tanggalMasuk: new Date(pallet.tanggalSticking),
              statusPengeringan: lifecycle.dryKilnStage,
              stage: lifecycle.dryKilnStage,
              kodeLog: src.kodeLog,
              kodePlank: src.kodePlank,
            });
          }
        }

        if (detailPaletRows.length > 0) {
          await tx.detailPalet.createMany({ data: detailPaletRows });
        }
        if (dryKilnRows.length > 0) {
          await tx.dryKiln.createMany({ data: dryKilnRows });
        }

        return {
          supplier: supplier.namaSupplier,
          kavlings: kavlings.length,
          logs: allLogPayloads.length,
          sawmills: sawmillPayloads.length,
          planks: allPlankPayloads.length,
          palets: dataset.pallets.length,
          detailPalet: detailPaletRows.length,
          dryKilns: dryKilnRows.length,
        };
      },
      { maxWait: 10_000, timeout: 60_000 },
    );

    console.log('Seed data sampel PT MJM berhasil dijalankan:', summary);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Gagal menjalankan seed data sampel:', err);
  process.exit(1);
});
