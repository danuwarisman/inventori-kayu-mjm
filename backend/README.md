# Backend — Sistem Inventori Kayu MJM

Backend REST API untuk Sistem Informasi Inventori Kayu PT. Margi Jati Makmur (MJM). Layanan ini menangani autentikasi, master data log, produksi (sawmill → pra-dry-kiln → dry-kiln), pembelian, penjualan, stok, dan data pendukung (supplier/customer).

## Ringkasan Teknis

| Komponen | Keterangan |
|---|---|
| Framework | NestJS 11 (TypeScript) |
| ORM | Prisma 7 (`@prisma/adapter-pg`) |
| Database | PostgreSQL |
| Auth | JWT (`@nestjs/jwt`, bearer token) |
| Validasi | `class-validator` + `ValidationPipe` (`whitelist`, `transform`) |
| Port default | `3001` (env `PORT`) |
| Prefix API | `/` (tanpa prefix global) |

## Struktur Modul

```text
backend/src/
├─ app.module.ts            # Root module + guard global (JWT, Roles)
├─ main.ts                  # Bootstrap, CORS, ValidationPipe
├─ prisma/                  # PrismaService/PrismaModule
├─ auth/                    # Login JWT, guard, dekorator role/public
├─ log/                     # Master data log/kavling
├─ sawmill/                 # Batch sawmill + hasil plank
├─ pra-dry-kiln/            # Palet pra-dry-kiln
├─ dry-kiln/                # Batch oven dry kiln
├─ pembelian/               # Purchase order / transaksi pembelian
├─ sales/                   # Penjualan
├─ stock-reports/           # Laporan stok
├─ supplier/                # Data supplier
└─ customer/                # Data customer
```

Skema database: `backend/prisma/schema.prisma`. Migrasi: `backend/prisma/migrations/`.

## Menjalankan Secara Lokal

Prasyarat: Node.js 20+, PostgreSQL aktif.

```bash
cd backend
npm install
```

Siapkan environment (`.env`, lihat `.env.example` di root repo):

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DB?schema=public"
JWT_SECRET="ganti-dengan-secret-yang-kuat"
JWT_EXPIRES_IN="7d"
PORT=3001
```

Migrasi & generate Prisma client:

```bash
npx prisma generate
npx prisma migrate deploy
```

(Opsional) seed data:

```bash
npx prisma db seed
```

Jalankan:

```bash
npm run start:dev   # development (watch)
npm run build       # compile ke dist/
npm run start:prod  # production (node dist/main)
```

API lokal: `http://localhost:3001`.

## Autentikasi & Otorisasi

- Login: `POST /auth/login` dengan body kredensial, mengembalikan access token JWT.
- Endpoint (kecuali yang ditandai public) dilindungi guard global JWT + Roles.
- Header untuk endpoint terproteksi:

```http
Authorization: Bearer <token>
```

- Role utama: `ADMIN` dan `MANAGER` (penegakan per-endpoint mengikuti `@Roles(...)` / guard pada controller).

## Endpoint Utama

| Modul | Base path | Method | Keterangan |
|---|---|---|---|
| Auth | `/auth/login` | POST | Login, terbitkan JWT |
| Log | `/log` | GET/POST | Daftar & buat log |
| Log | `/log/:id` | GET/PATCH/DELETE | Detail, ubah, hapus log |
| Sawmill | `/sawmill` | GET/POST | Daftar & buat batch sawmill |
| Sawmill | `/sawmill/planks` | GET | Daftar plank (termasuk info palet pemakaian) |
| Sawmill | `/sawmill/:id` | GET/PATCH/DELETE | Detail/ubah/hapus batch |
| Sawmill | `/sawmill/:id/plank` | POST | Tambah plank ke batch |
| Sawmill | `/sawmill/plank/:idPlank` | PATCH/DELETE | Ubah/hapus plank |
| Pra Dry Kiln | `/pra-dry-kiln/palet` | GET/POST | Daftar & buat palet |
| Pra Dry Kiln | `/pra-dry-kiln/palet/:id` | GET/PATCH/DELETE | Detail/ubah/hapus palet |
| Dry Kiln | `/dry-kiln` | GET/POST | Daftar & buat batch oven |
| Dry Kiln | `/dry-kiln/:id` | GET/PATCH/DELETE | Detail/ubah/hapus batch oven |
| Pembelian | `/pembelian` | GET/POST | Daftar & buat pembelian |
| Pembelian | `/pembelian/:id` | GET/PATCH/DELETE | Detail/ubah/hapus pembelian |
| Sales | `/sales` | GET/POST | Daftar & buat penjualan |
| Sales | `/sales/:id` | GET/DELETE | Detail/hapus penjualan |
| Stock Reports | `/stock-reports` | GET | Laporan stok |
| Supplier | `/supplier` | GET/POST/... | CRUD supplier |
| Customer | `/customer` | GET/POST/... | CRUD customer |

> Rincian DTO/field mengikuti `dto/*.ts` pada masing-masing modul.

## Aturan Bisnis Penting

### Alur produksi
`Log (kavling) → Sawmill (plank) → Pra-Dry-Kiln (palet) → Dry-Kiln (oven) → stok/penjualan`.

### Sawmill / Plank
- Pembuatan plank menghitung volume dari dimensi (konversi cm ke m³ sesuai logika service).
- Endpoint daftar plank (`GET /sawmill/planks`) menyertakan indikator pemakaian palet (`isUsed`/palet tujuan) sehingga frontend dapat mencegah plank dipilih ganda.

### Pra-Dry-Kiln (Palet)
- Satu palet berisi plank dengan grade/ketebalan yang konsisten (divalidasi di service).
- Plank yang sudah terdaftar di palet aktif tidak boleh dipakai ulang.
- Palet yang sudah memiliki batch Dry Kiln aktif terkunci (tidak boleh ditambah/diubah plank). Respons daftar palet menyertakan flag `inDryKiln` untuk kebutuhan UI.
- Perhitungan `totalVolume` palet dijaga sinkron dengan isi detail palet.

### Dry-Kiln
- Pembuatan batch mengikat palet ke oven (status/stage `in-drykiln` / `finish drykiln`).
- Update batch (`PATCH /dry-kiln/:id`) mendukung perubahan tanggal masuk, tanggal keluar, dan stage:
  - validasi format tanggal,
  - `tanggalKeluar` tidak boleh lebih awal dari `tanggalMasuk`,
  - saat `finish drykiln` tanpa tanggal keluar, default memakai tanggal hari ini (WIB/UTC+7),
  - perubahan stage disinkronkan ke stage plank terkait dalam transaksi,
  - respons dibaca ulang setelah update agar status yang dikembalikan sudah final.
- Penghapusan batch mengembalikan/menyesuaikan status terkait sesuai aturan service.

### Log / Pembelian
- Log dapat memiliki relasi ke supplier (termasuk lewat transaksi pembelian); nama supplier di-resolve aman (`suplier` log atau supplier pembelian).
- Pembuatan log dalam kavling memvalidasi konsistensi sortimen/status sesuai aturan kavling.

### Penjualan & Harga
- Perhitungan harga/randemen dilakukan di backend (`sales`/`stock-reports` service). Frontend tidak menampilkan/menentukan randemen.

## Validasi & Penanganan Error

- DTO divalidasi oleh `ValidationPipe` global (`whitelist: true`, `transform: true`).
- Error dibalikkan sebagai HTTP exception NestJS (400 validasi/bisnis, 401/403 auth, 404 not found).

## Skrip NPM

```bash
npm run start:dev    # dev + watch
npm run build        # build produksi
npm run start:prod   # jalankan dist/main
npm run lint         # eslint
npm run test         # unit test (jest)
npm run test:e2e     # e2e
```

## Catatan Deploy

- Pastikan `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `PORT` ter-set di environment server.
- Jalankan `prisma migrate deploy` saat rilis skema.
- `UV_THREADPOOL_SIZE` diset di entry (`main.ts`/`app.js`) untuk membatasi pemakaian thread pada environment dengan keterbatasan proses.
- Untuk reverse proxy (Nginx/cPanel/Passenger), teruskan header `Authorization` dan gunakan body size limit yang cukup untuk payload API.
