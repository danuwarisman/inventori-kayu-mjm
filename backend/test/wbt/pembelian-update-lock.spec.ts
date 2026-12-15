import { ConflictException } from '@nestjs/common';
import { PembelianService } from '../../src/pembelian/pembelian.service';
import { StatusPembelian } from '../../generated/prisma/enums';

describe('PATCH /pembelian/:id — kunci PO', () => {
  const update = jest.fn();
  const plankCount = jest.fn();
  const logFindMany = jest.fn();
  const stokLogUpdateMany = jest.fn();
  const detailDeleteMany = jest.fn();

  const tx: any = {
    stokLog: { findMany: logFindMany, updateMany: stokLogUpdateMany },
    plank: { count: plankCount },
    detailPembelian: { deleteMany: detailDeleteMany, create: jest.fn() },
    transaksiPembelian: { update },
  };
  const prisma: any = { $transaction: jest.fn((cb: any) => cb(tx)) };

  const makeService = (status: StatusPembelian) => {
    const service = new PembelianService(prisma);
    jest.spyOn(service, 'findOne').mockResolvedValue({ statusPembelian: status } as any);
    return service;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    logFindMany.mockResolvedValue([]);
    plankCount.mockResolvedValue(0);
    update.mockResolvedValue({ idPembelian: 1 });
  });

  it('status DITOLAK -> 409 dan tidak masuk transaksi', async () => {
    const service = makeService(StatusPembelian.DITOLAK);
    await expect(service.update(1, {})).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('status DIBATALKAN -> 409', async () => {
    const service = makeService(StatusPembelian.DIBATALKAN);
    await expect(service.update(1, {})).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('DITERIMA tanpa plank -> boleh diedit', async () => {
    const service = makeService(StatusPembelian.DITERIMA);
    await expect(service.update(1, { tanggalBeli: '2026-12-15' })).resolves.toBeDefined();
    expect(update).toHaveBeenCalled();
  });

  it('log sudah diproses ke Sawmill -> 409 terkunci', async () => {
    logFindMany.mockResolvedValue([{ idLog: 7 }]);
    plankCount.mockResolvedValue(2);
    const service = makeService(StatusPembelian.DITERIMA);
    await expect(service.update(1, {})).rejects.toBeInstanceOf(ConflictException);
    expect(update).not.toHaveBeenCalled();
  });
});
