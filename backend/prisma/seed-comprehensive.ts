import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, StatusPembelian, StatusKelayakanKayu, StatusPenjualan, JenisAksiSupplier, StatusPengajuanSupplier } from '../generated/prisma/client.js';

const connectionString = process.env.DATABASE_URL || 'postgresql://waristal_jendral_mieayam:MjmSecure2026!#@localhost:5432/waristal_mjmdb?schema=public';
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Memulai seeding data komprehensif ke database PostgreSQL...');

  // 1. Roles
  const adminRole = await prisma.role.upsert({
    where: { nama: 'admin' },
    update: {},
    create: { nama: 'admin' },
  });
  const managerRole = await prisma.role.upsert({
    where: { nama: 'manager' },
    update: {},
    create: { nama: 'manager' },
  });

  // 2. Users
  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      password: bcrypt.hashSync('password123', 10),
      nama: 'Administrator MJM',
      roleId: adminRole.id,
    },
  });

  const managerUser = await prisma.user.upsert({
    where: { username: 'manager' },
    update: {},
    create: {
      username: 'manager',
      password: bcrypt.hashSync('password123', 10),
      nama: 'Manager MJM',
      roleId: managerRole.id,
    },
  });

  // 3. Suppliers
  const supplier1 = await prisma.supplier.create({
    data: {
      namaSupplier: 'CV. Sumber Kayu Blitar',
      alamatSupplier: 'Jl. Raya Blitar No. 45, Blitar',
      kontakSupplier: '081234567890',
    },
  });

  // 4. Customers
  const customer1 = await prisma.customer.create({
    data: {
      namaCustomer: 'PT. Mebel Nusantara Indah',
      alamatCustomer: 'Kawasan Industri Gresik Blok C-8',
      kontakCustomer: '082111222333',
    },
  });

  // 5. Transaksi Pembelian & Detail Pembelian
  const pembelian1 = await prisma.transaksiPembelian.create({
    data: {
      idSupplier: supplier1.idSupplier,
      idUser: adminUser.id,
      tanggalBeli: new Date('2026-01-02'),
      statusPembelian: StatusPembelian.DITERIMA,
      detailPembelian: {
        create: [
          {
            asalSortimen: 'A3',
            panjang: 250,
            diameter: 35,
            dimensiLog: '250x35',
            jumlahDipesan: 10,
            hargaPerLog: 500000,
          },
        ],
      },
    },
  });

  // 6. Kavling & Stok Log
  const kavling1 = await prisma.kavling.create({
    data: { kodeKavling: 'BT11' },
  });

  const stokLog1 = await prisma.stokLog.create({
    data: {
      idKavling: kavling1.idKavling,
      kodeLog: 'BT11.01',
      idPembelian: pembelian1.idPembelian,
      asalSortimen: 'A3',
      panjang: 250,
      diameter: 35,
      dimensiLog: '250x35',
      volumeLog: 0.850,
      statusLog: 'in-sawmill',
      harga: 500000,
      tanggalMasuk: new Date('2026-01-03'),
    },
  });

  // 7. Proses Sawmill & Plank
  const sawmill1 = await prisma.prosesSawmill.create({
    data: {
      kodeSawmill: 'SW-01',
      idLog: stokLog1.idLog,
      idUserInput: adminUser.id,
      tanggalProses: new Date('2026-01-04'),
      statusSawmill: 'Selesai',
      planks: {
        create: [
          {
            kodePlank: 'PLK-01',
            idLogAsal: stokLog1.idLog,
            gradePapan: 'Grade A',
            dimensiPlank: '250x15x3',
            tinggi: 3,
            lebar: 15,
            panjang: 250,
            volumePlank: 0.112,
            stage: 'Dry Kiln',
          },
        ],
      },
    },
  });

  const planks = await prisma.plank.findMany({ where: { idSawmill: sawmill1.idSawmill } });

  // 8. Palet & Detail Palet & Dry Kiln
  const palet1 = await prisma.palet.create({
    data: {
      tanggalSticking: new Date('2026-01-05'),
      statusPalet: 'Oven',
      sortimen: 'A3',
      grade: 'Grade A',
      totalVolume: 0.112,
      stage: 'Dry-Kiln',
    },
  });

  await prisma.detailPalet.create({
    data: {
      idPalet: palet1.idPalet,
      idPlank: planks[0].idPlank,
    },
  });

  const dryKiln1 = await prisma.dryKiln.create({
    data: {
      idPalet: palet1.idPalet,
      kodeOven: 'OVEN-01',
      sortimen: 'A3',
      grade: 'Grade A',
      panjang: 250,
      lebar: 15,
      tinggi: 3,
      volume: 0.112,
      tanggalMasuk: new Date('2026-01-05'),
      statusPengeringan: 'in-drykiln',
      stage: 'in-drykiln',
    },
  });

  // 9. Hasil Dry Kiln & Transaksi Penjualan
  await prisma.hasilDryKiln.create({
    data: {
      idOven: dryKiln1.idOven,
      idPlank: planks[0].idPlank,
      gradeAkhir: 'Grade A',
      volumeAkhir: 0.112,
      kadarAirAkhir: 12.5,
      statusKelayakan: StatusKelayakanKayu.SIAP_JUAL,
    },
  });

  await prisma.transaksiPenjualan.create({
    data: {
      idCustomer: customer1.idCustomer,
      idUserInput: adminUser.id,
      tanggalJual: new Date('2026-01-10'),
      statusPenjualan: StatusPenjualan.DISETUJUI,
      detailPenjualan: {
        create: [
          {
            referensiBarang: 'PLK-01',
            idPlank: planks[0].idPlank,
            kuantitasTerjual: 1,
            hargaSatuan: 1500000,
          },
        ],
      },
    },
  });

  // 10. Pengajuan Perubahan Supplier
  await prisma.pengajuanPerubahanSupplier.create({
    data: {
      idSupplier: supplier1.idSupplier,
      idPengaju: adminUser.id,
      idPemeriksa: managerUser.id,
      jenisAksi: JenisAksiSupplier.UBAH,
      namaSupplier: supplier1.namaSupplier,
      alamatSupplier: supplier1.alamatSupplier,
      kontakSupplier: supplier1.kontakSupplier,
      status: StatusPengajuanSupplier.DISETUJUI,
      catatan: 'Disetujui oleh manager',
    },
  });

  console.log('Seeding komprehensif berhasil diselesaikan tanpa tabel kosong!');
}

main()
  .catch((e) => {
    console.error('Error saat seeding komprehensif:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
