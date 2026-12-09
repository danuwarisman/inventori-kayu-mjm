# Sistem Informasi Inventori Kayu — PT. Margi Jati Makmur (MJM)

Aplikasi web inventori dan manajemen produksi kayu PT. Margi Jati Makmur. Mencakup alur end-to-end: penerimaan log, sawmill, pra-dry-kiln, dry-kiln, pembelian, penjualan, stok, hingga manajemen supplier/customer.

## Stack

| Layer | Teknologi |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 |
| Backend | NestJS 11, TypeScript, Prisma 7 |
| Database | PostgreSQL |
| Auth | JWT (bearer) + role guard |

## Struktur Repository

```text
.
├─ frontend/          # Aplikasi web (Next.js)
├─ backend/           # REST API (NestJS + Prisma)
├─ README.md          # Ringkasan proyek (dokumen ini)
├─ GUIDE.md           # Panduan penggunaan (alur operasional)
└─ CHANGELOG.md       # Riwayat perubahan
```

Dokumentasi detail:
- Frontend: [`frontend/README.md`](./frontend/README.md)
- Backend: [`backend/README.md`](./backend/README.md)
- Panduan pengguna: [`GUIDE.md`](./GUIDE.md)

## Alur Produksi

```text
Log (Master Data) -> Sawmill (Plank) -> Pra-Dry-Kiln (Palet) -> Dry-Kiln (Oven) -> Stok / Penjualan
```

Aturan kunci:
- Plank yang sudah masuk palet tidak bisa dipilih ulang.
- Palet yang sudah masuk batch Dry Kiln terkunci (tidak bisa ditambah plank).
- Perubahan stage Dry Kiln disinkronkan ke stage plank; tanggal keluar tidak boleh sebelum tanggal masuk.
- Perhitungan harga/randemen penjualan diproses di backend.

## Role

| Role | Akses utama |
|---|---|
| `admin` | Operasional: log, sawmill, pra-dry-kiln, dry-kiln, supplier/customer, pembelian, sales, stok |
| `manager` | Pengawasan: approval/monitoring, dashboard manajerial, manajemen akun (sesuai permission) |

## Menjalankan Lokal

Prasyarat: Node.js 20+, PostgreSQL.

### 1) Backend

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

Backend: `http://localhost:3001` (butuh `DATABASE_URL`, `JWT_SECRET` di `.env`).

### 2) Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend: `http://localhost:3000` (set `NEXT_PUBLIC_API_URL` di `frontend/.env.local` bila perlu).

## Build / Quality Check

```bash
# backend
cd backend && npm run build

# frontend
cd frontend && npx tsc --noEmit && npm run build
```

## Catatan Keamanan & Operasional

- Jangan commit `.env`/credential; gunakan `.env.example` sebagai referensi.
- Endpoint dilindungi JWT + role guard; validasi input dilakukan di backend.
- Artefak deploy lokal (archive/skrip helper) diabaikan lewat `.gitignore`.

## Tim (Kelompok Kaciw — Proyek Tingkat II & III)

- Haryanto Wifakul Azmi (103122400037) — UI/UX Designer & System Analyst
- Riyan Hidayat Taufik (103122400050) — Dokumentasi & System Analyst
- Cikal Chrestella Cora (103122400051) — Backend Developer
- Danu Warisman (103122400041) — Frontend Developer
- Jovanov Alvin Bertram (103122400045) — UI/UX Designer
