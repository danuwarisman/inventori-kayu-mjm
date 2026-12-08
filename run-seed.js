const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("./backend/generated/prisma/client");
const connectionString = "postgresql://waristal_mjmuser:MjmSecure2026!#@localhost:5432/waristal_mjmdb?schema=public";
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Seeding locally...");
  const adminRole = await prisma.role.upsert({ where: { nama: "admin" }, update: {}, create: { nama: "admin" } });
  const managerRole = await prisma.role.upsert({ where: { nama: "manager" }, update: {}, create: { nama: "manager" } });

  await prisma.user.upsert({ where: { username: "admin" }, update: {}, create: { username: "admin", password: "$2b$10$abcdefghijklmnopqrstuv", nama: "Administrator MJM", roleId: adminRole.id } });
  await prisma.user.upsert({ where: { username: "manager" }, update: {}, create: { username: "manager", password: "$2b$10$abcdefghijklmnopqrstuv", nama: "Manager MJM", roleId: managerRole.id } });

  const supplier1 = await prisma.supplier.create({ data: { namaSupplier: "CV. Sumber Kayu Blitar", alamatSupplier: "Jl. Raya Blitar No. 45, Blitar", kontakSupplier: "081234567890" } });
  const customer1 = await prisma.customer.create({ data: { namaCustomer: "PT. Mebel Nusantara Indah", alamatCustomer: "Kawasan Industri Gresik Blok C-8", kontakCustomer: "082111222333" } });

  const pembelian1 = await prisma.transaksiPembelian.create({ data: { idSupplier: supplier1.idSupplier, idUser: 1, tanggalBeli: new Date("2026-01-02"), statusPembelian: "DITERIMA", detailPembelian: { create: [{ asalSortimen: "A3", panjang: 250, diameter: 35, dimensiLog: "250x35", jumlahDipesan: 10, volume: 8.5, hargaPerLog: 500000, hargaPerKubik: 600000 }] } } });

  const kavling1 = await prisma.kavling.upsert({ where: { kodeKavling: "BT11" }, update: {}, data: { kodeKavling: "BT11" } });
  const stokLog1 = await prisma.stokLog.create({ data: { idKavling: kavling1.idKavling, kodeLog: "BT11.01", idPembelian: pembelian1.idPembelian, asalSortimen: "A3", panjang: 250, diameter: 35, dimensiLog: "250x35", volumeLog: 0.850, statusLog: "in-sawmill", harga: 500000, tanggalMasuk: new Date("2026-01-03") } });

  const sawmill1 = await prisma.prosesSawmill.create({ data: { kodeSawmill: "SW-01", idLog: stokLog1.idLog, idUserInput: 1, tanggalProses: new Date("2026-01-04"), statusSawmill: "Selesai", planks: { create: [{ kodePlank: "PLK-01", idLogAsal: stokLog1.idLog, gradePapan: "Grade A", dimensiPlank: "250x15x3", tinggi: 3, lebar: 15, panjang: 250, volumePlank: 0.112, stage: "Dry Kiln" }] } } });
  const planks = await prisma.plank.findMany({ where: { idSawmill: sawmill1.idSawmill } });

  const palet1 = await prisma.palet.create({ data: { tanggalSticking: new Date("2026-01-05"), statusPalet: "Oven", sortimen: "A3", grade: "Grade A", totalVolume: 0.112, harga: 1200000, stage: "Dry-Kiln" } });
  await prisma.detailPalet.create({ data: { idPalet: palet1.idPalet, idPlank: planks[0].idPlank } });

  const dryKiln1 = await prisma.dryKiln.create({ data: { idPalet: palet1.idPalet, kodeOven: 'OVEN-01', sortimen: "A3", grade: "Grade A", panjang: 250, lebar: 15, tinggi: 3, volume: 0.112, tanggalMasuk: new Date("2026-01-05"), statusPengeringan: "in-drykiln", stage: "in-drykiln", kodePlank: planks[0].kodePlank } });
  await prisma.hasilDryKiln.create({ data: { idOven: dryKiln1.idOven, idPlank: planks[0].idPlank, gradeAkhir: "Grade A", volumeAkhir: 0.112, kadarAirAkhir: 12.5, statusKelayakan: "SIAP_JUAL" } });

  await prisma.transaksiPenjualan.create({ data: { idCustomer: customer1.idCustomer, idUserInput: 1, tanggalJual: new Date("2026-01-10"), statusPenjualan: "DISETUJUI", detailPenjualan: { create: [{ referensiBarang: "PLK-01", idPlank: planks[0].idPlank, kuantitasTerjual: 1, hargaSatuan: 1500000 }] } } });

  console.log("Local seeding finished successfully!");
}

main().catch(console.error).finally(() => prisma.$disconnect());
