import { BadRequestException } from '@nestjs/common';
import { SalesService } from '../../src/sales/sales.service';

function setup(plankStage: string) {
  const tx: any = {
    transaksiPenjualan: {
      create: jest.fn().mockResolvedValue({ idPenjualan: 100 }),
      findUnique: jest.fn().mockResolvedValue({ idPenjualan: 100 }),
    },
    plank: {
      findUnique: jest.fn().mockResolvedValue({
        idPlank: 10,
        kodePlank: 'P-10',
        stage: plankStage,
        volumePlank: 1,
        deletedAt: null,
        stokLog: { volumeLog: 2 },
      }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    detailPenjualan: {
      create: jest.fn().mockResolvedValue({}),
      findFirst: jest.fn().mockResolvedValue(null),
    },
  };

  const prisma: any = {
    customer: { findUnique: jest.fn().mockResolvedValue({ idCustomer: 1, deletedAt: null }) },
    user: { findUnique: jest.fn().mockResolvedValue({ id: 2, deletedAt: null }) },
    $transaction: (fn: any) => fn(tx),
  };

  const service = new SalesService(prisma);
  const dto: any = {
    idCustomer: 1,
    idUser: 2,
    tanggalJual: '2026-12-16',
    detailPenjualan: [{ idPlank: 10, referensiBarang: 'P-10' }],
  };

  return { service, dto, tx };
}

describe('WBT-SALES-003 guard plank belum siap jual', () => {
  it.each(['in-drykiln', 'Pra-Dry Kiln', 'Sawmill'])(
    'menolak 400 untuk plank stage %s',
    async (stage) => {
      const { service, dto, tx } = setup(stage);
      const pending = service.create(dto);

      await expect(pending).rejects.toThrow(BadRequestException);
      await expect(pending).rejects.toThrow(/belum siap jual/);
      expect(tx.detailPenjualan.create).not.toHaveBeenCalled();
      expect(tx.plank.updateMany).not.toHaveBeenCalled();
    },
  );

  it('menolak plank finish drykiln yang sudah terjual', async () => {
    const { service, dto, tx } = setup('finish drykiln');
    tx.plank.findUnique.mockResolvedValueOnce({
      idPlank: 10,
      kodePlank: 'P-10',
      stage: 'terjual',
      volumePlank: 1,
      deletedAt: null,
      stokLog: { volumeLog: 2 },
    });

    await expect(service.create(dto)).rejects.toThrow(/sudah terjual/);
  });

  it('menerima plank finish drykiln', async () => {
    const { service, dto, tx } = setup('finish drykiln');

    await expect(service.create(dto)).resolves.toBeTruthy();
    expect(tx.detailPenjualan.create).toHaveBeenCalledTimes(1);
    expect(tx.plank.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ idPlank: 10, stage: 'finish drykiln' }),
        data: { stage: 'Terjual' },
      }),
    );
  });
});