# Dokumentasi Frontend — PT. Margi Jati Makmur (MJM)

Dokumentasi ini merinci arsitektur, struktur folder, kontrak API, manajemen sesi, serta panduan teknis pengembangan pada aplikasi **frontend** inventori kayu PT. Margi Jati Makmur.

- **Cakupan:** Folder `frontend/`
- **Backend:** NestJS di folder `backend/`
- **Terakhir diperbarui:** 4 Desember 2026
- **Status Sinkronisasi Terakhir:** 
  - **Revisi 3.8:** Modul `/sales` (Penjualan) terhubung penuh ke backend (`salesApi`), penyederhanaan kartu metrik, serta perbaikan format invoice/surat jalan tanpa harga satuan.
  - **Revisi 3.7:** Koreksi perhitungan volume `/stock-reports` menggunakan standar cm³ / 1.000.000 = m³ serta integrasi `stockApi.list()`.
  - **Revisi 3.6:** Penyesuaian modul `/pembelian` (PO langsung berstatus DITERIMA dan otomatis membuat Kavling di Data Log tanpa approval manajer).
  - **Revisi 3.5:** Modul `/pra-dry-kiln` dan `/dry-kiln` terhubung penuh ke backend API `/pra-dry-kiln/palet` dan `/dry-kiln`.
- **RBAC:** Dikelola melalui `lib/permissions.ts` dengan dua peran resmi (`admin` dan `manager`).
- **Error Handling:** Terpusat di `lib/validation.ts`, `FormError`, dan `ErrorBanner`.

> Catatan: Istilah **“live”** berarti data dibaca dan ditulis langsung ke backend NestJS dan PostgreSQL. **“Lokal”** berarti data beroperasi di state React halaman tersebut.

---

## Daftar Isi

1. [Ringkasan Teknis](#1-ringkasan-teknis)
2. [Prasyarat Sistem](#2-prasyarat-sistem)
3. [Menjalankan Aplikasi](#3-menjalankan-aplikasi)
4. [Environment Variable](#4-environment-variable)
5. [Struktur Folder](#5-struktur-folder)
6. [Arsitektur & Alur Data](#6-arsitektur--alur-data)
7. [Autentikasi, Sesi, dan RBAC](#7-autentikasi-sesi-dan-rbac)
8. [API Client dan Kontrak Endpoint](#8-api-client-dan-kontrak-endpoint)
9. [Status Implementasi Halaman](#9-status-implementasi-halaman)
10. [Komponen Pendukung](#10-komponen-pendukung)
11. [Tipe Data dan Mapping](#11-tipe-data-dan-mapping)
12. [Konvensi Penulisan Kode](#12-konvensi-penulisan-kode)
13. [Quality Check & Build](#13-quality-check--build)
14. [Batasan dan Catatan Teknis (TODO)](#14-batasan-dan-catatan-teknis-todo)
15. [Panduan Troubleshooting](#15-panduan-troubleshooting)
16. [Riwayat Perubahan](#16-riwayat-perubahan)
17. [Referensi File Penting](#17-referensi-file-penting)
18. [Panduan Developer Baru](#18-panduan-developer-baru)

---

## 1. Ringkasan Teknis

Frontend dibangun menggunakan **Next.js App Router** versi 16 dengan React 19. Komunikasi ke backend menggunakan REST API dengan arsitektur *same-origin proxy* via Next.js rewrites.

| Komponen | Spesifikasi / Keterangan |
|---|---|
| Framework | Next.js `16.3.2` (App Router) |
| Pustaka UI | React `19.2.8` |
| Bahasa | TypeScript (`strict: true`) |
| Styling | Tailwind CSS v4 |
| Ikon | `lucide-react` |
| HTTP Client | Browser `fetch` bawaan via `lib/api.ts` |
| Autentikasi | JWT Bearer Token + cookie role untuk guard |
| Manajemen State | React `useState` / `useSyncExternalStore` (tanpa Redux/Zustand) |
| Package Manager | npm |

---

## 2. Prasyarat Sistem

### Lingkungan Pengembangan
- Node.js versi 20 LTS atau lebih baru.
- npm.

### Ketergantungan Backend
Frontend memerlukan layanan backend NestJS yang berjalan (standar di `http://localhost:3001` atau melalui proxy lokal port 3000):
- PostgreSQL aktif dengan migrasi dan data awal (*seed*) yang lengkap.
- Variabel lingkungan `JWT_SECRET` terkonfigurasi di sisi backend.
- Konfigurasi CORS pada backend mengizinkan permintaan dari origin frontend.

Jika koneksi backend terputus, halaman login akan menampilkan pesan gangguan jaringan, sementara halaman operasional akan menampilkan banner error atau data kosong.

---

## 3. Menjalankan Aplikasi

```bash
cd frontend
npm install
npm run dev
```

Aplikasi dapat diakses melalui `http://localhost:3000`.

### Perintah Skrip (`package.json`)
- `npm run dev`: Menjalankan server pengembangan (development server).
- `npm run build`: Melakukan kompilasi produksi (*production build*).
- `npm run start`: Menjalankan server produksi dari hasil build.
- `npm run lint`: Menjalankan ESLint.

---

## 4. Environment Variable

Buat berkas `frontend/.env.local` dengan parameter berikut:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_INACTIVITY_TIMEOUT_MS=3600000
```

| Variabel | Wajib | Default | Keterangan |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Tidak | `http://localhost:3001` | Alamat dasar API backend |
| `NEXT_PUBLIC_INACTIVITY_TIMEOUT_MS` | Tidak | `3600000` (60 menit) | Durasi inaktif sebelum otomatis keluar sesi |

*Catatan:* Variabel dengan awalan `NEXT_PUBLIC_` akan diekspos ke sisi klien (browser). Jangan menyimpan informasi rahasia (*secret keys*) di variabel publik.

---

## 5. Struktur Folder

```text
frontend/
├─ app/
│  ├─ layout.tsx                 # Root layout & pembungkus AppShell
│  ├─ page.tsx                   # Pengarah utama ke /login
│  ├─ globals.css                # Konfigurasi Tailwind CSS
│  ├─ login/page.tsx             # Autentikasi dan login
│  ├─ dashboard/page.tsx         # Dashboard operasional admin
│  ├─ manager-dashboard/page.tsx # Dashboard eksekutif manager
│  ├─ master-data/page.tsx       # Manajemen data Log dan Kavling
│  ├─ sawmill/page.tsx           # Manajemen produksi Sawmill dan Plank
│  ├─ pra-dry-kiln/page.tsx      # Manajemen palet Pra Dry Kiln
│  ├─ dry-kiln/page.tsx          # Manajemen ruang pengeringan Oven
│  ├─ stock-reports/page.tsx     # Laporan persediaan kayu
│  ├─ suppliers/page.tsx         # Manajemen data Supplier
│  ├─ pembelian/page.tsx         # Transaksi Pembelian Bahan Baku (PO)
│  ├─ sales/page.tsx             # Transaksi Penjualan Kayu
│  ├─ customers/page.tsx         # Manajemen data Pelanggan
│  ├─ accounts/page.tsx          # Manajemen Akun Pengguna
│  └─ settings/page.tsx          # Pengaturan profil dan sistem
│
├─ components/
│  ├─ AppShell.tsx               # Kerangka utama aplikasi & route guard
│  ├─ Sidebar.tsx                # Menu navigasi samping
│  ├─ Header.tsx                 # Header atas aplikasi
│  ├─ ErrorBanner.tsx            # Komponen penanganan error halaman
│  ├─ FormError.tsx              # Komponen pesan error formulir
│  ├─ Pagination.tsx             # Kontrol navigasi halaman tabel
│  └─ [domain]/                  # Komponen modular per fitur (pembelian, sales, dll)
│
├─ lib/
│  ├─ api.ts                     # Klien API terpusat & seluruh endpoint
│  ├─ dates.ts                   # Utilitas manipulasi tanggal format Indonesia
│  ├─ export.ts                  # Fungsi ekspor data (PDF cetak, CSV, Excel)
│  ├─ permissions.ts             # Matriks izin hak akses per peran
│  ├─ session.ts                 # Manajemen sesi, token, dan normalisasi role
│  ├─ validation.ts              # Aturan validasi input formulir
│  ├─ useInactivityLogout.ts     # Hook pemantau waktu inaktif
│  └─ useSessionUser.ts          # Hook reaktif pembaca sesi
│
├─ types/                        # Definisi tipe TypeScript per domain
├─ middleware.ts                 # Pengaman rute berdasarkan cookie peran
└─ next.config.ts                # Konfigurasi Next.js
```

---

## 6. Arsitektur & Alur Data

### 6.1 Alur Autentikasi dan Permintaan API
1. Pengguna memasukkan kredensial pada halaman `/login`.
2. Permintaan dikirim melalui `authApi.login()` ke backend (`POST /auth/login`).
3. Jika berhasil, token akses JWT disimpan ke `localStorage`, profil pengguna disimpan di `localStorage`, dan peran pengguna disimpan ke cookie `mjm_session`.
4. Setiap permintaan berikutnya ke API menyertakan header `Authorization: Bearer <token>` secara otomatis melalui `lib/api.ts`.
5. Apabila backend mengembalikan respons `401 Unauthorized`, sesi dibersihkan secara otomatis dan pengguna diarahkan kembali ke halaman login.

---

## 7. Autentikasi, Sesi, dan RBAC

### 7.1 Peran Pengguna (Role)
Aplikasi mendukung dua peran resmi:
- **`admin`**: Mengelola operasional harian, pencatatan log, sawmill, pra dry kiln, dry kiln, supplier, pembelian, dan pelanggan.
- **`manager`**: Memiliki akses baca penuh (*read-only*) terhadap data operasional, persetujuan transaksi penjualan, pengelolaan akun, dan laporan keuangan.

### 7.2 Penyimpanan Sesi
- `mjm_access_token` (`localStorage`): Menyimpan JWT untuk keperluan autentikasi API.
- `mjm_session_user` (`localStorage`): Menyimpan informasi ringkas profil pengguna.
- `mjm_session` (Cookie): Menyimpan peran pengguna untuk dibaca oleh middleware router.

---

## 8. API Client dan Kontrak Endpoint

Seluruh interaksi HTTP terpusat di dalam `lib/api.ts`. Setiap modul (seperti `supplierApi`, `customerApi`, `purchaseApi`, `logApi`, `sawmillApi`, `dryKilnApi`, `praDryKilnApi`, `salesApi`, dan `accountApi`) menangani serialisasi data, pemetaan DTO (*Data Transfer Object*), serta penanganan galat (*error handling*).

---

## 9. Status Implementasi Halaman

| Rute Halaman | Nama Modul | Status Data | Keterangan |
|---|---|---|---|
| `/login` | Masuk Sesi | Live Penuh | Autentikasi JWT ke backend |
| `/dashboard` | Dashboard Admin | Live Penuh | Metrik operasional dan input cepat log |
| `/manager-dashboard` | Dashboard Manager | Kalkulasi Aktif | Ringkasan finansial dan persetujuan |
| `/master-data` | Data Log / Kavling | Live Penuh | Pengelompokan log per kavling dan validasi diameter |
| `/sawmill` | Data Sawmill | Live Penuh | Proses pemotongan kayu dan manajemen papan |
| `/pra-dry-kiln` | Pra Dry Kiln | Live Penuh | Pengelompokan palet dan filter dimensi papan |
| `/dry-kiln` | Dry Kiln | Live Penuh | Peng Ovenan kayu terhubung ke palet pra-dry-kiln |
| `/stock-reports` | Laporan Stok | Live / UI | Integrasi `stockApi` dengan perhitungan volume m³ |
| `/suppliers` | Supplier | Live Penuh | CRUD data pemasok bahan baku |
| `/pembelian` | Pembelian (PO) | Live Penuh | Pengadaan material log dan pencatatan otomatis kavling |
| `/sales` | Penjualan | Live Penuh | Transaksi penjualan, persetujuan, dan pencetakan dokumen |
| `/customers` | Pelanggan | Live Penuh | CRUD data pelanggan |
| `/accounts` | Manajemen Akun | UI Lokal | Pengelolaan pengguna oleh manager |
| `/settings` | Pengaturan | Live / UI | Pengaturan profil, manajemen data, dan keluar sesi |

---

## 10. Konvensi Penulisan Kode

- Gunakan TypeScript secara disiplin; hindari tipe `any` kecuali pada pemetaan transisional yang dibatasi.
- Tuliskan komponen interaktif yang menggunakan *hooks* atau browser API dengan arahan `'use client'` di baris pertama.
- Manfaatkan fungsi validasi dari `lib/validation.ts` untuk memastikan konsistensi pesan galat pada formulir.
- Gunakan utilitas `exportToPdf` atau `export` yang tersedia di `lib/export.ts` untuk fitur unduh laporan.

---

## 11. Quality Check & Build

Sebelum melakukan *commit* atau pengiriman kode ke repositori, jalankan pemeriksaan berikut:

```bash
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

---

## 12. Panduan Developer Baru

1. **Struktur Endpoint:** Hindari memanggil `fetch` mentah di dalam komponen halaman. Gunakan fungsi klien yang sudah disediakan di `lib/api.ts`.
2. **Penambahan Halaman:** 
   - Buat direktori dan berkas di `app/<nama-halaman>/page.tsx`.
   - Daftarkan aturan akses rute di `ROLE_ACCESS` pada `lib/session.ts`.
   - Tambahkan item menu navigasi pada `components/Sidebar.tsx`.
3. **Pengujian Lokal:** Pastikan layanan backend NestJS dan database PostgreSQL berjalan dengan baik sebelum menguji fitur tulis data (*create/update/delete*).
