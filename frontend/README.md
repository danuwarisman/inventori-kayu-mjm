# Frontend — Sistem Inventori Kayu MJM

Aplikasi web frontend untuk operasional inventori kayu PT. Margi Jati Makmur (MJM). Berbasis Next.js (App Router) dan terhubung ke backend NestJS melalui REST API.

## Ringkasan Teknis

| Komponen | Keterangan |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI | React 19, TypeScript (strict) |
| Styling | Tailwind CSS v4 |
| Ikon | `lucide-react` |
| HTTP client | `fetch` terpusat di `lib/api.ts` |
| State | React hooks (`useState`/`useEffect`/`useMemo`) |
| Auth | JWT bearer token + cookie role untuk guard |

## Struktur Folder

```text
frontend/
├─ app/                      # Route App Router (1 folder = 1 halaman)
│  ├─ login/
│  ├─ dashboard/
│  ├─ master-data/
│  ├─ sawmill/
│  ├─ pra-dry-kiln/
│  ├─ dry-kiln/
│  ├─ stock-reports/
│  ├─ pembelian/
│  ├─ sales/
│  ├─ suppliers/
│  ├─ customers/
│  ├─ accounts/
│  ├─ manager-dashboard/
│  └─ settings/
├─ components/               # Komponen per domain + komponen umum
│  ├─ AppShell.tsx, Sidebar.tsx, Header.tsx
│  ├─ ErrorBanner.tsx, FormError.tsx, Pagination.tsx
│  └─ <domain>/*.tsx
├─ lib/
│  ├─ api.ts                 # Klien API & mapping response/DTO
│  ├─ session.ts             # Token/profil/role session
│  ├─ permissions.ts         # Matriks izin aksi per role
│  ├─ validation.ts          # Validasi form
│  ├─ export.ts              # Export PDF/CSV/Excel
│  ├─ dates.ts               # Utilitas tanggal
│  └─ use*.ts                # Hooks sesi/inaktivitas
├─ types/                    # Tipe domain (log, sawmill, pra-dry-kiln, dll.)
├─ middleware.ts             # Guard rute berbasis cookie role
└─ next.config.ts
```

## Menjalankan Secara Lokal

Prasyarat: Node.js 20+ dan backend berjalan.

```bash
cd frontend
npm install
npm run dev
```

Buka `http://localhost:3000`.

Build/cek kualitas:

```bash
npx tsc --noEmit
npm run lint
npm run build
npm run start
```

## Konfigurasi Environment

Buat `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_INACTIVITY_TIMEOUT_MS=3600000
```

| Variabel | Default | Fungsi |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | Base URL backend |
| `NEXT_PUBLIC_INACTIVITY_TIMEOUT_MS` | `3600000` | Batas inaktif sebelum logout otomatis |

Variabel `NEXT_PUBLIC_*` terekspos ke browser — jangan taruh secret.

## Arsitektur Aplikasi

### Alur data
1. Halaman memanggil fungsi domain di `lib/api.ts` (mis. `logApi`, `sawmillApi`, `praDryKilnApi`, `dryKilnApi`, `salesApi`).
2. `api.ts` menambah header `Authorization: Bearer <token>` dari session.
3. Response backend dinormalisasi ke tipe frontend (`types/*`) agar komponen tidak bergantung bentuk mentah API.
4. Error ditampilkan lewat `ErrorBanner`/`FormError` dengan pesan yang dinormalisasi (`getApiErrorMessage`).

### Autentikasi & sesi
- Token JWT disimpan di `localStorage` (`mjm_access_token`); profil user di `mjm_session_user`; role di cookie `mjm_session`.
- `middleware.ts` membaca cookie role untuk guard rute.
- Respons `401` membersihkan sesi dan mengarahkan ke `/login`.
- Logout/inaktivitas ditangani oleh hook sesi (`useInactivityLogout`).

### Role & izin
- Role: `admin` (operasional) dan `manager` (pengawasan/approval/akun).
- Hak aksi per modul didefinisikan di `lib/permissions.ts` dan dipakai komponen untuk menampilkan/menyembunyikan aksi.

## Modul Halaman (Status)

| Rute | Fungsi | Catatan integrasi |
|---|---|---|
| `/login` | Autentikasi | JWT via `authApi` |
| `/dashboard` | Ringkasan operasional | metrik live + quick log entry |
| `/master-data` | Log/kavling | CRUD log, kirim ke sawmill |
| `/sawmill` | Produksi sawmill | batch + plank, relasi ke log |
| `/pra-dry-kiln` | Palet pra-dry-kiln | buat palet, tambah plank, kirim ke oven |
| `/dry-kiln` | Oven pengeringan | edit/hapus batch, stage `in-drykiln`/`finish drykiln` |
| `/stock-reports` | Laporan stok | data & perhitungan volume |
| `/pembelian` | Purchase order | alur pembelian/approval sesuai role |
| `/sales` | Penjualan | transaksi, dokumen cetak; randemen diproses di backend (tidak ditampilkan di form) |
| `/suppliers` | Supplier | CRUD |
| `/customers` | Customer | CRUD |
| `/accounts` | Akun pengguna | manajemen akun (manager) |
| `/settings` | Pengaturan | profil/sesi |

## Perilaku UI Penting (Pra-Dry-Kiln / Dry-Kiln)

- **Tambah plank ke palet** (`/pra-dry-kiln`): hanya untuk palet berstatus `Pra-Dry Kiln` yang belum punya batch Dry Kiln aktif (`inDryKiln` false). Kandidat plank dibatasi ke stage `Sawmill`, belum terpakai palet lain (`!isUsed`), dan cocok grade/tebal palet; jika tidak ada kandidat, UI menampilkan pesan yang jelas.
- **Plank terpakai** ditandai di pilihan (badge/disabled) berdasarkan `isUsed`/`assignedPalet` dari API sawmill.
- **Dry Kiln** (`/dry-kiln`): aksi Edit memperbarui tanggal masuk/keluar dan stage; hapus digunakan untuk koreksi (keluar dari oven). Tanggal keluar tidak boleh lebih awal dari tanggal masuk.
- Aksi sensitif (hapus/kunci proses) dijaga di UI dan tetap divalidasi di backend.

## Konvensi Pengembangan

- Komponen interaktif memakai `'use client'`.
- Jangan `fetch` langsung di halaman; tambahkan/gunakan fungsi di `lib/api.ts` + tipe di `types/`.
- Validasi form lewat `lib/validation.ts`; tampilkan error lewat `ErrorBanner`/`FormError`.
- Ekspor laporan pakai utilitas `lib/export.ts`.
- Pertahankan aksesibilitas dasar (label input, tombol dengan teks/`title`, fokus).

## Menambah Halaman/Fitur Baru

1. Buat route di `app/<nama>/page.tsx` (+ komponen domain di `components/<nama>/`).
2. Definisikan tipe di `types/` dan fungsi API di `lib/api.ts`.
3. Daftarkan akses rute di `ROLE_ACCESS` (`lib/session.ts`) dan item menu di `components/Sidebar.tsx` bila perlu.
4. Tambahkan izin aksi di `lib/permissions.ts` jika ada aksi create/update/delete.

## Quality Check

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Pastikan build lulus sebelum commit/deploy. Catatan: warning lockfile root (`next.config.ts` / multiple lockfiles) dapat muncul bila ada lockfile lain di level atas workspace; tidak memblokir build.
