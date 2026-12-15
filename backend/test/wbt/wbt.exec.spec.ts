import { BadRequestException, ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateLogDto } from '../../src/log/dto/create-log.dto';
import { CreateSupplierDto } from '../../src/supplier/dto/create-supplier.dto';
import { CreateDetailPembelianDto } from '../../src/pembelian/dto/create-detail-pembelian.dto';
import { CreatePlankDto } from '../../src/sawmill/dto/create-plank.dto';
import { LogService } from '../../src/log/log.service';
import { SalesService } from '../../src/sales/sales.service';

async function errorsOf(dto: any) {
  return validate(plainToInstance(Object.getPrototypeOf(dto).constructor, dto), { whitelist: true });
}

describe('WBT eksekusi - validator DTO', () => {
  it('WBT-MST-001: nama berupa spasi LOLOS validasi (harapan 400)', async () => {
    const dto = plainToInstance(CreateSupplierDto, {
      namaSupplier: '   ',
      alamatSupplier: 'Jl Test 1',
      kontakSupplier: '081234567890',
    });
    const errors = await validate(dto, { whitelist: true });
    // Bukti: tidak ada error -> payload whitespace lolos dan akan tersimpan.
    expect(errors).toHaveLength(0);
  });

  it('WBT-LOG-001..004: diameter di luar rentang sortimen LOLOS validasi', async () => {
    const cases: Array<[string, number]> = [
      ['A2', 19],
      ['A2', 30],
      ['A3', 29],
      ['A3', 40],
      ['A4', 39],
      ['A4', 50],
      ['A5', 49],
    ];
    for (const [sortimen, diameter] of cases) {
      const dto = plainToInstance(CreateLogDto, {
        asalSortimen: sortimen,
        panjang: 200,
        diameter,
      });
      const errors = await validate(dto, { whitelist: true });
      expect(errors).toHaveLength(0);
    }
  });

  it('WBT-PO-001: volume 0 dan harga negatif DITOLAK validator (400)', async () => {
    const badVol = plainToInstance(CreateDetailPembelianDto, {
      asalSortimen: 'A2',
      volume: 0,
      hargaPerKubik: 1000000,
    });
    expect((await validate(badVol)).length).toBeGreaterThan(0);

    const badPrice = plainToInstance(CreateDetailPembelianDto, {
      asalSortimen: 'A2',
      volume: 1,
      hargaPerKubik: -1,
    });
    expect((await validate(badPrice)).length).toBeGreaterThan(0);
  });

  it("WBT-SAW-005: grade 'X' DITOLAK enum, Grade A/B/C lolos", async () => {
    const bad = plainToInstance(CreatePlankDto, {
      gradePapan: 'X',
      tinggi: 1.5,
      lebar: 10,
      panjang: 100,
    });
    expect((await validate(bad, { whitelist: true })).length).toBeGreaterThan(0);

    for (const grade of ['Grade A', 'Grade B', 'Grade C']) {
      const dto = plainToInstance(CreatePlankDto, {
        gradePapan: grade,
        tinggi: 1.5,
        lebar: 10,
        panjang: 100,
      });
      expect(await validate(dto, { whitelist: true })).toHaveLength(0);
    }
  });
});

describe('WBT eksekusi - LogService', () => {
  const prisma: any = {
    stokLog: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };

  it('WBT-LOG-006: findAll memakai orderBy idLog desc', async () => {
    const svc = new LogService(prisma);
    await svc.findAll();
    expect(prisma.stokLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { idLog: 'desc' } }),
    );
  });

  it('WBT-LOG-007: update log berstatus Sawmill ditolak di backend', async () => {
    prisma.stokLog.findFirst.mockResolvedValue({
      idLog: 1,
      statusLog: 'Sawmill',
      idPembelian: null,
      panjang: 200,
      diameter: 30,
      volumeLog: 1,
    });
    const svc = new LogService(prisma);
    await expect(svc.update(1, { panjang: 210 } as any)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('WBT eksekusi - SalesService.create', () => {
  function makeCtx(plankStage: string, opts: { snapshot?: boolean } = {}) {
    const tx: any = {
      transaksiPenjualan: {
        create: jest.fn().mockResolvedValue({ idPenjualan: 100 }),
        findUnique: jest.fn().mockResolvedValue({ idPenjualan: 100 }),
      },
      plank: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      detailPenjualan: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
    };

    const reads: any[] = [];
    tx.plank.findUnique.mockImplementation(async () => {
      reads.push(1);
      const stage = plankStage;
      return {
        idPlank: 7,
        kodePlank: 'P-0007',
        stage,
        deletedAt: null,
        volumePlank: 1.2,
        gradePapan: 'Grade A',
        tinggi: 5,
        stokLog: { volumeLog: 2 },
      };
    });

    const prisma: any = {
      customer: { findUnique: jest.fn().mockResolvedValue({ idCustomer: 1, deletedAt: null }) },
      user: { findUnique: jest.fn().mockResolvedValue({ id: 1, deletedAt: null }) },
      $transaction: async (fn: any) => fn(tx),
    };

    const dto: any = {
      idCustomer: 1,
      idUser: 1,
      tanggalJual: '2026-12-15',
      detailPenjualan: [{ idPlank: 7, kuantitasTerjual: 1.2 }],
    };

    return { svc: new SalesService(prisma), tx, dto };
  }

  it('WBT-SLS-003: plank in-drykiln ditolak 400 dan tidak terjual', async () => {
    const { svc, tx, dto } = makeCtx('in-drykiln');
    const pending = svc.create(dto);

    await expect(pending).rejects.toThrow(BadRequestException);
    await expect(pending).rejects.toThrow(/belum siap jual/);
    // Rollback: tidak ada detail penjualan dan plank tidak ditandai Terjual.
    expect(tx.detailPenjualan.create).not.toHaveBeenCalled();
    expect(tx.plank.updateMany).not.toHaveBeenCalled();
  });

  it('WBT-SLS-004: dua transaksi paralel, yang kedua dapat 409', async () => {
    // Satu plank, dua transaksi bersamaan. Hanya satu updateMany yang cocok
    // (count 1); yang kedua dapat 0 dan ditolak 409.
    const { svc, tx, dto } = makeCtx('finish drykiln', { snapshot: true });
    let calls = 0;
    tx.plank.updateMany.mockImplementation(async () => {
      calls += 1;
      return { count: calls === 1 ? 1 : 0 };
    });

    const results = await Promise.allSettled([svc.create(dto), svc.create(dto)]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');

    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect((failed[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);
  });
});
