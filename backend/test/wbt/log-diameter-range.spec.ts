import { BadRequestException } from '@nestjs/common';
import { LogService, validateDiameterRange } from '../../src/log/log.service';

describe('Validasi diameter per sortimen', () => {
  describe('validateDiameterRange', () => {
    it('A2: 19 dan 30 ditolak', () => {
      expect(() => validateDiameterRange('A2', 19)).toThrow(BadRequestException);
      expect(() => validateDiameterRange('A2', 30)).toThrow(BadRequestException);
    });

    it('A2: 20 dan 29 diterima', () => {
      expect(() => validateDiameterRange('A2', 20)).not.toThrow();
      expect(() => validateDiameterRange('A2', 29)).not.toThrow();
    });

    it('menormalisasi "Sortimen A2"', () => {
      expect(() => validateDiameterRange('Sortimen A2', 19)).toThrow(
        BadRequestException,
      );
      expect(() => validateDiameterRange('sortimen a2', 25)).not.toThrow();
    });

    it('A3 30-39, A4 40-49, A5 50-59', () => {
      expect(() => validateDiameterRange('A3', 25)).toThrow(BadRequestException);
      expect(() => validateDiameterRange('A3', 39)).not.toThrow();
      expect(() => validateDiameterRange('A4', 39)).toThrow(BadRequestException);
      expect(() => validateDiameterRange('A4', 49)).not.toThrow();
      expect(() => validateDiameterRange('A5', 49)).toThrow(BadRequestException);
      expect(() => validateDiameterRange('A5', 59)).not.toThrow();
    });

    it('sortimen tak dikenal dan log tanpa diameter tidak divalidasi', () => {
      expect(() => validateDiameterRange('Sortimen X', 5)).not.toThrow();
      expect(() => validateDiameterRange('A2', null)).not.toThrow();
      expect(() => validateDiameterRange('A2', undefined)).not.toThrow();
    });
  });

  describe('LogService.create', () => {
    it('A2 diameter 19 ditolak sebelum transaksi dibuka', async () => {
      const prisma: any = { $transaction: jest.fn() };
      const service = new LogService(prisma);

      await expect(
        service.create({
          asalSortimen: 'A2',
          panjang: 200,
          diameter: 19,
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('A2 diameter 25 lolos validasi dan masuk transaksi', async () => {
      const prisma: any = {
        $transaction: jest.fn(() => {
          throw new Error('ENTER_TX');
        }),
      };
      const service = new LogService(prisma);

      await expect(
        service.create({
          asalSortimen: 'A2',
          panjang: 200,
          diameter: 25,
        } as any),
      ).rejects.toThrow('ENTER_TX');
    });
  });
});
