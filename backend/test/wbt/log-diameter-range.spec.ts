import { BadRequestException } from '@nestjs/common';
import { LogService, validateDiameterRange } from '../../src/log/log.service';

describe('Validasi diameter per sortimen', () => {
  describe('validateDiameterRange', () => {
    it('A2: 26 dan 29 ditolak, 27 dan 28 diterima', () => {
      expect(() => validateDiameterRange('A2', 26)).toThrow(BadRequestException);
      expect(() => validateDiameterRange('A2', 29)).toThrow(BadRequestException);
      expect(() => validateDiameterRange('A2', 27)).not.toThrow();
      expect(() => validateDiameterRange('A2', 28)).not.toThrow();
    });

    it('menormalisasi "Sortimen A2"', () => {
      expect(() => validateDiameterRange('Sortimen A2', 26)).toThrow(
        BadRequestException,
      );
      expect(() => validateDiameterRange('sortimen a2', 28)).not.toThrow();
    });

    it('A3 30-38 dan A4 41-45', () => {
      expect(() => validateDiameterRange('A3', 29)).toThrow(BadRequestException);
      expect(() => validateDiameterRange('A3', 38)).not.toThrow();
      expect(() => validateDiameterRange('A4', 40)).toThrow(BadRequestException);
      expect(() => validateDiameterRange('A4', 45)).not.toThrow();
    });

    it('A5 tidak divalidasi (belum ada datanya)', () => {
      expect(() => validateDiameterRange('A5', 20)).not.toThrow();
      expect(() => validateDiameterRange('A5', 80)).not.toThrow();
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
          diameter: 28,
        } as any),
      ).rejects.toThrow('ENTER_TX');
    });
  });
});
