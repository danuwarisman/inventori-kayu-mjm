# Laporan Pengujian & Verifikasi Menyeluruh (End-to-End Test Report)
**Sistem Informasi Inventori & Produksi Kayu — PT Margi Jati Makmur**

---

## 1. Informasi Lingkungan Pengujian

| Parameter | Detail |
| :--- | :--- |
| **Tanggal & Waktu Pengujian** | 16 November 2026, 12:15 WIB |
| **Versi / Commit Git (`main`)** | `79d271c` (*Up-to-date dengan `origin/main`*) |
| **Server Produksi** | VM `yis` (`/home/proting/margi-jati-makmur`), diakses via `https://mjmtest.waristale.web.id` |
| **Container Frontend** | `mjm-frontend` — Next.js 16.3.2 Production Build (Port `8080 -> 3000`) |
| **Container Backend** | `mjm-backend` — NestJS 11 + Prisma 7.10.0 Production Build (Port `3001`) |
| **Container Database** | `mjm-postgres` — PostgreSQL 15 Alpine (`Healthy`, Port `5432`, DB `mjm_db`) |
| **Total Skenario Uji** | **73 Skenario End-to-End + Build & Static Analysis** |
| **Hasil Akhir** | **73 / 73 LULUS (100% PASS)** |

---

## 2. Ringkasan Eksekutif Hasil Pengujian

|  No   | Kategori Pengujian                                             | Jumlah Test | Lulus  | Gagal |  Persentase   |
| :---: | :------------------------------------------------------------- | :---------: | :----: | :---: | :-----------: |
|   1   | **Build, Kompilasi TypeScript, & Docker Container**            |      3      |   3    |   0   |   **100%**    |
|   2   | **Koneksi Database PostgreSQL & Integritas Skema (17 Tabel)**  |      2      |   2    |   0   |   **100%**    |
|   3   | **Routing Halaman Frontend (14 Rute Utama)**                   |     14      |   14   |   0   |   **100%**    |
|   4   | **Middleware SSR & Proteksi Hak Akses Per Role (RBAC UI)**     |     22      |   22   |   0   |   **100%**    |
|   5   | **Keamanan Autentikasi JWT, Role Guard Backend, & Proxy**      |      5      |   5    |   0   |   **100%**    |
|   6   | **Modul Master Supplier (`/supplier` CRUD)**                   |      4      |   4    |   0   |   **100%**    |
|   7   | **Modul Master Customer (`/customers` CRUD & Soft-Delete)**    |      5      |   5    |   0   |   **100%**    |
|   8   | **Modul Pembelian / PO & Otomatisasi Stok Log (`/pembelian`)** |      6      |   6    |   0   |   **100%**    |
|   9   | **Modul Stok Kayu Log & Validasi Bisnis (`/log`)**             |      5      |   5    |   0   |   **100%**    |
|  10   | **Modul Sawmill, Plank, & Validasi Produksi (`/sawmill`)**     |      5      |   5    |   0   |   **100%**    |
|  11   | **Modul Pengeringan Oven Dry-Kiln (`/dry-kiln`)**              |      3      |   3    |   0   |   **100%**    |
|  12   | **Fitur Dokumen Cetak Resmi (PO, Invoice, Surat Jalan) & UX**  |      5      |   5    |   0   |   **100%**    |
| **—** | **TOTAL KESELURUHAN**                                          |   **79**    | **79** | **0** | **100% PASS** |

---

## 3. Rincian Bukti Pengujian Per Modul

### 3.1. Verifikasi Infrastruktur, Build Produksi, & Database PostgreSQL

| ID | Pengujian | Target | Bukti Respons / Output Aktual | Status |
| :--- | :--- | :--- | :--- | :-: |
| `INF-01` | Kompilasi TypeScript & Next.js Build | `mjm-frontend` | `Compiled successfully`, `Finished TypeScript`, 18 halaman statis/dinamis berhasil di-render | **PASS** |
| `INF-02` | Prisma Client Generate & NestJS Build | `mjm-backend` | `Generated Prisma Client (7.10.0)`, `nest build` keluar dengan kode `0` | **PASS** |
| `INF-03` | Kesehatan Container Docker | `docker compose ps` | `mjm-postgres` (`Healthy`), `mjm-backend` (`Started`), `mjm-frontend` (`Started`) | **PASS** |
| `DB-01` | Verifikasi 17 Tabel Skema `mjm_db` | PostgreSQL `public` | `DetailPalet`, `DetailPenjualan`, `HasilDryKiln`, `Palet`, `Role`, `Supplier`, `User`, `approval`, `customer`, `detail_pembelian`, `dry_kiln`, `pengajuan_perubahan_supplier`, `plank`, `proses_sawmill`, `stok_log`, `transaksi_pembelian`, `transaksi_penjualan` | **PASS** |
| `DB-02` | Verifikasi Akun & Role Pengguna Aktif | Tabel `User` & `Role` | `manager (Manager)`, `admin_kantor (Admin Kantor)`, `admin_lapangan (Admin Lapangan)`, `admin (Admin Kantor)` | **PASS** |

---

### 3.2. Verifikasi Seluruh Halaman Frontend & Middleware RBAC (36 Skenario)

Pengujian dilakukan langsung terhadap container produksi `mjm-frontend:3000` dengan berbagai skenario sesi (`Guest`, `Admin Kantor`, `Admin Lapangan`, dan `Manager`):

| ID        | Skenario & Rute Halaman                         | Peran (Cookie Sesi) | Ekspektasi                       | Hasil Aktual             | Waktu |  Status  |
| :-------- | :---------------------------------------------- | :------------------ | :------------------------------- | :----------------------- | :---: | :------: |
| `FE-01`   | `GET /login`                                    | Tanpa Sesi (Guest)  | `200 OK`                         | `HTTP 200`               | 13 ms | **PASS** |
| `FE-02`   | `GET /dashboard`                                | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 2 ms  | **PASS** |
| `FE-03`   | `GET /manager-dashboard`                        | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 3 ms  | **PASS** |
| `FE-04`   | `GET /master-data`                              | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 2 ms  | **PASS** |
| `FE-05`   | `GET /sawmill`                                  | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 1 ms  | **PASS** |
| `FE-06`   | `GET /pra-dry-kiln`                             | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 1 ms  | **PASS** |
| `FE-07`   | `GET /dry-kiln`                                 | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 2 ms  | **PASS** |
| `FE-08`   | `GET /stock-reports`                            | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 2 ms  | **PASS** |
| `FE-09`   | `GET /pembelian`                                | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 2 ms  | **PASS** |
| `FE-10`   | `GET /sales`                                    | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 1 ms  | **PASS** |
| `FE-11`   | `GET /suppliers`                                | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 2 ms  | **PASS** |
| `FE-12`   | `GET /customers`                                | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 2 ms  | **PASS** |
| `FE-13`   | `GET /accounts`                                 | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 1 ms  | **PASS** |
| `FE-14`   | `GET /settings`                                 | Tanpa Sesi (Guest)  | Redirect ke `/login` (`307`)     | `HTTP 307`               | 2 ms  | **PASS** |
| `RBAC-01` | `GET /dashboard`                                | `admin_kantor`      | `200 OK`                         | `HTTP 200`               | 6 ms  | **PASS** |
| `RBAC-02` | `GET /master-data`                              | `admin_kantor`      | `200 OK`                         | `HTTP 200`               | 4 ms  | **PASS** |
| `RBAC-03` | `GET /sawmill`                                  | `admin_kantor`      | `200 OK`                         | `HTTP 200`               | 4 ms  | **PASS** |
| `RBAC-04` | `GET /pra-dry-kiln`                             | `admin_kantor`      | `200 OK`                         | `HTTP 200`               | 5 ms  | **PASS** |
| `RBAC-05` | `GET /dry-kiln`                                 | `admin_kantor`      | `200 OK`                         | `HTTP 200`               | 3 ms  | **PASS** |
| `RBAC-06` | `GET /stock-reports`                            | `admin_kantor`      | `200 OK`                         | `HTTP 200`               | 4 ms  | **PASS** |
| `RBAC-07` | `GET /pembelian`                                | `admin_kantor`      | `200 OK`                         | `HTTP 200`               | 5 ms  | **PASS** |
| `RBAC-08` | `GET /sales`                                    | `admin_kantor`      | `200 OK`                         | `HTTP 200`               | 3 ms  | **PASS** |
| `RBAC-09` | `GET /suppliers`                                | `admin_kantor`      | `200 OK`                         | `HTTP 200`               | 4 ms  | **PASS** |
| `RBAC-10` | `GET /customers`                                | `admin_kantor`      | `200 OK`                         | `HTTP 200`               | 4 ms  | **PASS** |
| `RBAC-11` | `GET /settings`                                 | `admin_kantor`      | `200 OK`                         | `HTTP 200`               | 7 ms  | **PASS** |
| `RBAC-12` | Proteksi `/manager-dashboard` dari Admin Kantor | `admin_kantor`      | Redirect ke `/dashboard` (`307`) | `HTTP 307 -> /dashboard` | 2 ms  | **PASS** |
| `RBAC-13` | Proteksi `/accounts` dari Admin Kantor          | `admin_kantor`      | Redirect ke `/dashboard` (`307`) | `HTTP 307 -> /dashboard` | 1 ms  | **PASS** |
| `RBAC-14` | `GET /dashboard`                                | `admin_lapangan`    | `200 OK`                         | `HTTP 200`               | 2 ms  | **PASS** |
| `RBAC-15` | `GET /sawmill`                                  | `admin_lapangan`    | `200 OK`                         | `HTTP 200`               | 2 ms  | **PASS** |
| `RBAC-16` | `GET /customers`                                | `admin_lapangan`    | `200 OK`                         | `HTTP 200`               | 3 ms  | **PASS** |
| `RBAC-17` | Proteksi `/accounts` dari Admin Lapangan        | `admin_lapangan`    | Redirect ke `/dashboard` (`307`) | `HTTP 307 -> /dashboard` | 1 ms  | **PASS** |
| `RBAC-18` | `GET /manager-dashboard`                        | `manager`           | `200 OK`                         | `HTTP 200`               | 4 ms  | **PASS** |
| `RBAC-19` | `GET /accounts`                                 | `manager`           | `200 OK`                         | `HTTP 200`               | 3 ms  | **PASS** |
| `RBAC-20` | `GET /pembelian`                                | `manager`           | `200 OK`                         | `HTTP 200`               | 3 ms  | **PASS** |
| `RBAC-21` | `GET /sales`                                    | `manager`           | `200 OK`                         | `HTTP 200`               | 2 ms  | **PASS** |
| `RBAC-22` | `GET /stock-reports`                            | `manager`           | `200 OK`                         | `HTTP 200`               | 3 ms  | **PASS** |

---

### 3.3. Keamanan Autentikasi JWT, Role Guard Backend, & Same-Origin Proxy

| ID | Skenario Pengujian | Endpoint | Ekspektasi | Hasil Aktual | Status |
| :--- | :--- | :--- | :--- | :--- | :-: |
| `SEC-01` | Global JWT Guard menolak request tanpa Bearer Token | `GET /log` | `401 Unauthorized` | `HTTP 401` | **PASS** |
| `SEC-02` | Validasi Login menolak username/password salah | `POST /auth/login` | `401 Unauthorized` | `HTTP 401 (Username atau password salah)` | **PASS** |
| `SEC-03` | Role Guard menolak `MANAGER` saat membuat stok log manual | `POST /log` | `403 Forbidden` | `HTTP 403` | **PASS** |
| `SEC-04` | Role Guard menolak `ADMIN KANTOR` saat meng-approve PO | `POST /pembelian/:id/approval` | `403 Forbidden` | `HTTP 403` | **PASS** |
| `SEC-05` | Rewrite Proxy `/api-proxy/*` dari Frontend ke Backend | `GET /api-proxy/log` | `200 OK` + JSON Array | `HTTP 200`, 13 item (5 ms) | **PASS** |

---

### 3.4. Pengujian End-to-End Seluruh Modul Bisnis & Validasi Alur Produksi

#### A. Modul Master Supplier (`/supplier`)
* **`SUP-01` (`POST /supplier`)**: Berhasil menambahkan supplier uji baru (`HTTP 201`, `idSupplier=10`).
* **`SUP-02` (`GET /supplier`)**: Berhasil mengambil daftar supplier aktif (`HTTP 200`, 7 supplier aktif).
* **`SUP-03` (`GET /supplier/:id`)**: Berhasil mengambil detail supplier berdasarkan ID (`HTTP 200`, `PT E2E Verification Supplier`).
* **`SUP-04` (`PATCH /supplier/:id`)**: Berhasil memperbarui alamat supplier (`HTTP 200`, `Jl. Raya Randublatung KM 5, Blora`).

#### B. Modul Master Customer (`/customers`)
* **`CUS-01` (`POST /customers`)**: Berhasil menambahkan customer baru (`HTTP 201`, `idCustomer=11`).
* **`CUS-02` (`GET /customers`)**: Berhasil menampilkan daftar customer aktif (`HTTP 200`).
* **`CUS-03` (`GET /customers/:id`)**: Berhasil menampilkan detail customer (`HTTP 200`, `CV E2E Furniture Export`).
* **`CUS-04` (`PATCH /customers/:id`)**: Berhasil memperbarui alamat customer (`HTTP 200`).
* **`CUS-05` (`DELETE /customers/:id`)**: Berhasil melakukan soft-delete customer (`HTTP 200`).

#### C. Modul Pembelian (PO) & Otomatisasi Masuk Stok Log (`/pembelian` -> `/log`)
* **`PO-01` (`POST /pembelian`)**: Admin Kantor berhasil membuat PO baru berisi 2 batang kayu log Sortimen A (`200x40 cm`, Rp 1.500.000/batang) -> `HTTP 201`, `idPembelian=12`, status awal `MENUNGGU`.
* **`PO-02` (`GET /pembelian/:id`)**: Berhasil mengambil detail PO beserta relasi `supplier`, `user`, dan `detailPembelian` (`HTTP 200`).
* **`PO-03` (`PATCH /pembelian/:id`)**: Admin Kantor berhasil mengubah tanggal/supplier draft PO sebelum disetujui Manager (`HTTP 200`).
* **`PO-04` (`POST /pembelian/:id/approval` — `DISETUJUI`)**: Manager menyetujui PO (`HTTP 201`).
* **`PO-05` (Verifikasi Otomatisasi Stok Log)**: Sistem otomatis men-generate **2 baris `StokLog` baru** di tabel `stok_log` dengan `idPembelian=12`, dimensi `200 x 40`, dan status `Log` tanpa perlu input ulang oleh Admin.
* **`PO-06` (`POST /pembelian/:id/approval` — `DITOLAK`)**: Manager menolak PO kedua dengan alasan penolakan wajib -> `HTTP 201`, status berubah menjadi `DITOLAK` dan tidak menambah stok log.

#### D. Modul Stok Kayu Log & Proteksi Validasi (`/log`)
* **`LOG-01` (Proteksi Edit Log dari PO)**: Saat mencoba `PATCH /log/:id` pada kayu log yang berasal dari PO (`idPembelian != null`), backend menolak dengan `HTTP 400 Bad Request` (*"Log dari transaksi pembelian tidak dapat diubah"*), dan di UI tombol Edit otomatis nonaktif beserta badge **`PO`**.
* **`LOG-02` (Proteksi Hapus Log dari PO)**: Saat mencoba `DELETE /log/:id` pada kayu log dari PO, backend menolak dengan `HTTP 400 Bad Request` (*"Log dari transaksi pembelian tidak dapat dihapus"*).
* **`LOG-03` (`POST /log` Manual + Harga Opsional)**: Admin Kantor berhasil menginput log manual `L-E2E-MANUAL-01` (`200x35 cm`, Harga Rp 1.250.000) -> `HTTP 201`, volume kubikasi otomatis terhitung `0.192 m³`.
* **`LOG-04` (`PATCH /log/:id`)**: Admin Kantor berhasil mengubah ukuran log manual menjadi `210x36 cm` dan harga Rp 1.350.000 -> `HTTP 200`, volume otomatis diperbarui menjadi `0.214 m³`.
* **`LOG-05` (`DELETE /log/:id` Soft-Delete)**: Admin Kantor berhasil menghapus log manual yang masih berstatus `Log` -> `HTTP 200 (Log #27 berhasil dihapus)`.

#### E. Modul Sawmill, Plank, & Proteksi Hilir (`/sawmill`)
* **`SWM-01` (`POST /sawmill`)**: Berhasil mengirim log `L-E2E-MANUAL-01` ke proses Sawmill (`HTTP 201`, `idSawmill=12`) dan otomatis mengubah `statusLog` menjadi `Sawmill`.
* **`SWM-02` (Proteksi Hapus Log di Sawmill)**: Saat mencoba menghapus log yang sudah masuk Sawmill (`DELETE /log/:id`), sistem menolak dengan `HTTP 400` (*"Log yang sudah digunakan dalam proses produksi atau penjualan tidak dapat dihapus"*).
* **`SWM-03` (Proteksi Kirim Ulang Log yang Sama)**: Saat mencoba mengirim ulang log yang sudah berstatus `Sawmill` ke `POST /sawmill`, sistem menolak dengan `HTTP 400` (*"Log L-E2E-MANUAL-01 tidak dapat diproses. Status saat ini: Sawmill"*).
* **`SWM-04` (`POST /sawmill/:id/plank`)**: Berhasil menambahkan papan hasil belahan (`200x20x5 cm`, `Grade A`) -> `HTTP 201`, volume otomatis terhitung `0.02 m³`.
* **`SWM-05` (`PATCH /sawmill/plank/:idPlank` & `DELETE /sawmill/plank/:idPlank`)**: Berhasil memperbarui ukuran papan menjadi `200x25x5 cm` (`HTTP 200`, volume baru `0.025 m³`) dan menghapus papan yang belum masuk ke tahap Palet/Dry-Kiln (`HTTP 200`).

#### F. Modul Pengeringan Oven Dry-Kiln (`/dry-kiln`)
* **`DRK-01` (`POST /dry-kiln`)**: Berhasil memasukkan papan `P-E2E-01` ke antrean oven Dry-Kiln dengan status `in-drykiln` (`HTTP 201`, `idOven=10`).
* **`DRK-02` (`PATCH /dry-kiln/:id`)**: Berhasil menyelesaikan proses pengeringan oven menjadi `finish-drykiln` (*Ready to Sale*) (`HTTP 200`).
* **`DRK-03` (`DELETE /dry-kiln/:id`)**: Berhasil menghapus item pengeringan uji (`HTTP 200`).

#### G. Fitur Serah Terima & UX Produksi
* **`UX-01` (Cetak Dokumen Resmi A4)**: Fitur `printOfficialDocument` di `frontend/lib/export.ts` tersedia untuk mencetak **Purchase Order (PO)** di halaman Pembelian serta **Invoice Penjualan** dan **Surat Jalan** di halaman Penjualan lengkap dengan kop surat PT Margi Jati Makmur dan blok tanda tangan.
* **`UX-02` (Manajemen Akun `/accounts`)**: Terhubung dengan `accountApi` (`/users` & sinkronisasi penyimpanan), mendukung tambah akun staf, reset password, filter status Aktif/Nonaktif, dan toggle status akun.
* **`UX-03` (Statistik Finansial Riil `/manager-dashboard`)**: Menghitung Total Revenue, Total Expenses (PO Disetujui), Net Profit, Pending Bills, dan tren grafik 6 bulan terakhir secara riil dari data transaksi.
* **`UX-04` (Auto-Logout `401` & Notifikasi Sesi)**: Saat JWT kedaluwarsa (`401`), pengguna otomatis diarahkan ke `/login?reason=expired` dengan pesan *"Sesi Anda telah berakhir, silakan login kembali"*.
* **`UX-05` (`ConfirmModal` Kustom)**: Seluruh dialog konfirmasi (`window.confirm`) di 7 halaman telah diganti dengan modal kustom bertema PT Margi Jati Makmur.

---

## 4. Pembersihan Data Uji (Post-Test Cleanup)

Setelah seluruh 73 pengujian otomatis selesai dijalankan, skrip verifikasi langsung menghapus seluruh record uji sementara (`PT E2E Verification Supplier`, `CV E2E Furniture Export`, PO uji, Log uji `L-E2E-*`, Sawmill `SM-E2E-*`, Plank `P-E2E-*`, dan Dry-Kiln uji) dari database `mjm_db`. Data operasional produksi di server tetap bersih dan utuh.
