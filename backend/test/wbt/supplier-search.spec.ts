import { SupplierService } from '../../src/supplier/supplier.service';
import { SupplierController } from '../../src/supplier/supplier.controller';

describe('GET /supplier?keyword=', () => {
  const findMany = jest.fn();
  const prisma: any = { supplier: { findMany } };
  const service = new SupplierService(prisma);
  const controller = new SupplierController(service);

  beforeEach(() => findMany.mockReset());

  it('tanpa keyword: ambil semua tanpa filter', async () => {
    findMany.mockResolvedValue([]);
    await service.findAll();
    expect(findMany).toHaveBeenCalledWith({ orderBy: { idSupplier: 'asc' } });
  });

  it('keyword hanya spasi: dianggap tanpa keyword', async () => {
    findMany.mockResolvedValue([]);
    await service.findAll('   ');
    expect(findMany).toHaveBeenCalledWith({ orderBy: { idSupplier: 'asc' } });
  });

  it('keyword teks: OR 3 kolom, contains case-insensitive, tanpa pencarian id', async () => {
    findMany.mockResolvedValue([]);
    await service.findAll('  Sido  ');
    const arg = findMany.mock.calls[0][0];
    expect(arg.where.OR).toHaveLength(3);
    expect(arg.where.OR.every((o: any) => 'idSupplier' in o)).toBe(false);
    expect(
      arg.where.OR.every(
        (o: any) =>
          o.namaSupplier?.contains === 'Sido' ||
          o.alamatSupplier?.contains === 'Sido' ||
          o.kontakSupplier?.contains === 'Sido',
      ),
    ).toBe(true);
    expect(
      arg.where.OR.every(
        (o: any) =>
          o.namaSupplier?.mode === 'insensitive' ||
          o.alamatSupplier?.mode === 'insensitive' ||
          o.kontakSupplier?.mode === 'insensitive',
      ),
    ).toBe(true);
    expect(arg.orderBy).toEqual({ idSupplier: 'asc' });
  });

  it('keyword angka: tetap bisa dicari berdasarkan id_supplier', async () => {
    findMany.mockResolvedValue([]);
    await service.findAll('12');
    const arg = findMany.mock.calls[0][0];
    expect(arg.where.OR).toHaveLength(4);
    expect(arg.where.OR[3]).toEqual({ idSupplier: 12 });
  });

  it('input SQL injection tetap jadi string literal, bukan OR/ID', async () => {
    findMany.mockResolvedValue([]);
    await service.findAll("x' OR '1'='1");
    const arg = findMany.mock.calls[0][0];
    expect(arg.where.OR).toHaveLength(3);
    expect(arg.where.OR.every((o: any) => !('idSupplier' in o))).toBe(true);
    expect(JSON.stringify(arg.where)).toContain("x' OR '1'='1");
  });

  it('controller: keyword > 100 karakter -> 400, service tidak dipanggil', () => {
    const spy = jest.spyOn(service, 'findAll');
    expect(() => controller.findAll('a'.repeat(101))).toThrow();
    expect(spy).not.toHaveBeenCalled();
  });

  it('controller: keyword valid diteruskan sudah trim', () => {
    const spy = jest.spyOn(service, 'findAll').mockResolvedValue([] as any);
    controller.findAll('  abc  ');
    expect(spy).toHaveBeenCalledWith('abc');
  });
});
