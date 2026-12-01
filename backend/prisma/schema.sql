-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "StatusVerifikasi" AS ENUM ('PENDING', 'DISETUJUI', 'DITOLAK', 'DIBATALKAN');
CREATE TYPE "StatusPengajuanSupplier" AS ENUM ('MENUNGGU', 'DISETUJUI', 'DITOLAK', 'DIBATALKAN');
CREATE TYPE "JenisAksiSupplier" AS ENUM ('TAMBAH', 'UBAH', 'HAPUS');
CREATE TYPE "StatusKelayakanKayu" AS ENUM ('SIAP_JUAL', 'PENGERINGAN_ULANG', 'RUSAK');
CREATE TYPE "StatusPembelian" AS ENUM ('MENUNGGU', 'DISETUJUI', 'DITOLAK', 'DITERIMA', 'DIBATALKAN');
CREATE TYPE "StatusPenjualan" AS ENUM ('MENUNGGU', 'DISETUJUI', 'DITOLAK', 'DIBATALKAN');

-- CreateTable
CREATE TABLE IF NOT EXISTS "Role" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "User" (
    "id" SERIAL NOT NULL,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "roleId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Supplier" (
    "id_supplier" SERIAL NOT NULL,
    "nama_supplier" VARCHAR(100) NOT NULL,
    "alamat_supplier" VARCHAR(200) NOT NULL,
    "kontak_supplier" VARCHAR(15) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id_supplier")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "customer" (
    "id_customer" SERIAL NOT NULL,
    "nama_customer" VARCHAR(100) NOT NULL,
    "alamat_customer" VARCHAR(200) NOT NULL,
    "kontak_customer" VARCHAR(15) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "customer_pkey" PRIMARY KEY ("id_customer")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "kavling" (
    "id_kavling" SERIAL NOT NULL,
    "kode_kavling" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "kavling_pkey" PRIMARY KEY ("id_kavling")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "stok_log" (
    "id_log" SERIAL NOT NULL,
    "id_kavling" INTEGER NOT NULL,
    "kode_log" TEXT,
    "id_pembelian" INTEGER,
    "asal_sortimen" TEXT NOT NULL,
    "panjang" DOUBLE PRECISION NOT NULL,
    "diameter" DOUBLE PRECISION NOT NULL,
    "dimensi_log" TEXT NOT NULL,
    "volume_log" DOUBLE PRECISION NOT NULL,
    "suplier" TEXT NOT NULL,
    "harga" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "tanggal_masuk" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status_log" TEXT NOT NULL DEFAULT 'Log',
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "stok_log_pkey" PRIMARY KEY ("id_log")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "proses_sawmill" (
    "id_sawmill" SERIAL NOT NULL,
    "kode_sawmill" TEXT NOT NULL,
    "id_log" INTEGER NOT NULL,
    "tanggal_proses" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status_sawmill" TEXT NOT NULL DEFAULT 'Sawmill',
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "proses_sawmill_pkey" PRIMARY KEY ("id_sawmill")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "plank" (
    "id_plank" SERIAL NOT NULL,
    "kode_plank" TEXT NOT NULL,
    "id_sawmill" INTEGER NOT NULL,
    "id_log_asal" INTEGER NOT NULL,
    "grade_papan" TEXT NOT NULL,
    "dimensi_plank" TEXT NOT NULL,
    "tinggi" DOUBLE PRECISION NOT NULL,
    "lebar" DOUBLE PRECISION NOT NULL,
    "panjang" DOUBLE PRECISION NOT NULL,
    "volume_plank" DOUBLE PRECISION NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'Sawmill',
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "plank_pkey" PRIMARY KEY ("id_plank")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "palet" (
    "id_palet" SERIAL NOT NULL,
    "tanggal_sticking" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status_palet" TEXT NOT NULL DEFAULT 'Active',
    "sortimen" VARCHAR(50) NOT NULL,
    "grade" TEXT NOT NULL,
    "total_volume" DOUBLE PRECISION NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'Pra-Dry Kiln',
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "palet_pkey" PRIMARY KEY ("id_palet")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "detail_palet" (
    "id_detail_palet" SERIAL NOT NULL,
    "id_palet" INTEGER NOT NULL,
    "id_plank" INTEGER NOT NULL,
    CONSTRAINT "detail_palet_pkey" PRIMARY KEY ("id_detail_palet")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "dry_kiln" (
    "id_dry_kiln" SERIAL NOT NULL,
    "id_palet" INTEGER NOT NULL,
    "kode_oven" TEXT NOT NULL,
    "sortimen" TEXT NOT NULL,
    "grade" TEXT NOT NULL,
    "panjang" DOUBLE PRECISION NOT NULL,
    "lebar" DOUBLE PRECISION NOT NULL,
    "tinggi" DOUBLE PRECISION NOT NULL,
    "volume" DOUBLE PRECISION NOT NULL,
    "tanggal_masuk" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status_pengeringan" TEXT NOT NULL DEFAULT 'in-drykiln',
    "stage" TEXT NOT NULL DEFAULT 'in-drykiln',
    "kode_log" TEXT,
    "kode_plank" TEXT,
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "dry_kiln_pkey" PRIMARY KEY ("id_dry_kiln")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "transaksi_pembelian" (
    "id_pembelian" SERIAL NOT NULL,
    "id_supplier" INTEGER NOT NULL,
    "id_user" INTEGER NOT NULL,
    "tanggal_pembelian" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status_pembelian" "StatusPembelian" NOT NULL DEFAULT 'MENUNGGU',
    "total_harga" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "catatan" TEXT,
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "transaksi_pembelian_pkey" PRIMARY KEY ("id_pembelian")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "detail_pembelian" (
    "id_detail_pembelian" SERIAL NOT NULL,
    "id_pembelian" INTEGER NOT NULL,
    "asal_sortimen" TEXT NOT NULL,
    "panjang" DOUBLE PRECISION NOT NULL,
    "diameter" DOUBLE PRECISION NOT NULL,
    "kuantitas" INTEGER NOT NULL,
    "harga_satuan" DOUBLE PRECISION NOT NULL,
    "sub_total" DOUBLE PRECISION NOT NULL,
    CONSTRAINT "detail_pembelian_pkey" PRIMARY KEY ("id_detail_pembelian")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "approval" (
    "id_approval" SERIAL NOT NULL,
    "id_pembelian" INTEGER NOT NULL,
    "id_user_manager" INTEGER NOT NULL,
    "status_verifikasi" "StatusVerifikasi" NOT NULL DEFAULT 'PENDING',
    "keterangan_catatan" TEXT,
    "tanggal_verifikasi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "approval_pkey" PRIMARY KEY ("id_approval")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "transaksi_penjualan" (
    "id_penjualan" SERIAL NOT NULL,
    "id_customer" INTEGER NOT NULL,
    "id_user" INTEGER NOT NULL,
    "tanggal_jual" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status_penjualan" "StatusPenjualan" NOT NULL DEFAULT 'MENUNGGU',
    "total_harga" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "transaksi_penjualan_pkey" PRIMARY KEY ("id_penjualan")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "detail_penjualan" (
    "id_detail_penjualan" SERIAL NOT NULL,
    "id_penjualan" INTEGER NOT NULL,
    "referensi_barang" TEXT NOT NULL,
    "id_log" INTEGER,
    "id_plank" INTEGER,
    "kuantitas_terjual" INTEGER NOT NULL,
    "harga_satuan" DOUBLE PRECISION NOT NULL,
    "sub_total" DOUBLE PRECISION NOT NULL,
    CONSTRAINT "detail_penjualan_pkey" PRIMARY KEY ("id_detail_penjualan")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "pengajuan_perubahan_supplier" (
    "idPengajuan" SERIAL NOT NULL,
    "id_supplier" INTEGER,
    "id_pengaju" INTEGER NOT NULL,
    "id_pemeriksa" INTEGER,
    "jenis_aksi" "JenisAksiSupplier" NOT NULL,
    "nama_supplier" VARCHAR(100) NOT NULL,
    "alamat_supplier" VARCHAR(200) NOT NULL,
    "kontak_supplier" VARCHAR(15) NOT NULL,
    "status" "StatusPengajuanSupplier" NOT NULL DEFAULT 'MENUNGGU',
    "catatan" VARCHAR(100),
    "diajukan_pada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "diperiksa_pada" TIMESTAMP(3),
    CONSTRAINT "pengajuan_perubahan_supplier_pkey" PRIMARY KEY ("idPengajuan")
);
