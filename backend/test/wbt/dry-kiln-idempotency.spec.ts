import { ConflictException } from '@nestjs/common';
import { DryKilnService } from '../../src/dry-kiln/dry-kiln.service';

function serviceWith(tx: any) {
  const prisma: any = { $transaction: (fn: any) => fn(tx) };
  return new DryKilnService(prisma);
}

describe('WBT-DRY-002 idempotency kirim oven', () => {
  it('menolak 409 saat palet sudah di Dry Kiln', async () => {
    const svc = serviceWith({
      palet: {
        findFirst: jest.fn().mockResolvedValue({
          idPalet: 1,
          stage: 'in-drykiln',
          detailPalet: [],
        }),
      },
    });

    await expect(
      svc.create({ idPalet: 1, idPlanks: [10] } as any),
    ).rejects.toThrow(ConflictException);
  });

  it('menolak 409 saat praktek finish ulang batch yang hasilnya sudah ada', async () => {
    const svc = serviceWith({
      dryKiln: {
        findFirst: jest.fn().mockResolvedValue({
          idOven: 5,
          idPalet: 1,
          detailDryKiln: [],
          hasilDryKiln: [{ id: 99 }],
        }),
      },
    });

    await expect(
      svc.update(5, { stage: 'finish drykiln', kadarAir: 12 } as any),
    ).rejects.toThrow(ConflictException);
  });
});