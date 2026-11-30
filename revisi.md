# Daftar Revisi & Perbaikan Sistem Inventori Kayu — PT Margi Jati Makmur (MJM)

Dokumen ini disusun berdasarkan hasil **Evaluasi Rapat Progres & Revisi Klien (29 November 2026)** serta **audit langsung terhadap kode aktual** di repositori (`database`, `backend/`, dan `frontend/` pada commit `0d98081`).

---

## Ringkasan Kondisi Kritis Saat Ini (Hasil Audit Kode)

Sebelum masuk ke daftar revisi per layer, berikut temuan sinkronisasi paling krusial antara hasil rapat dengan kondisi kode saat ini:

1. **Kontrak Modul Pembelian Frontend vs Backend Sedang Bentrok (Error 400):**
   * Frontend (`PurchaseModal.tsx` & `frontend/lib/api.ts`) sudah diubah mengirim `volume` dan `hargaPerKubik`, sedangkan `backend/src/pembelian/dto/create-detail-pembelian.dto.ts` dan `pembelian.service.ts` masih mewajibkan `panjang`, `diameter`, `dimensiLog`, `jumlahDipesan`, `hargaPerLog`.
   * Fungsi **Cetak PO** (`handlePrintPO` di `frontend/app/pembelian/page.tsx`) masih membaca field lama (`panjang`, `diameter`, `jumlahDipesan`, `hargaPerLog`) sehingga hasil cetakan PO berisiko menampilkan angka `undefined` / `0`.
2. **Alur Pembelian Masih Memakai Approval Manager (Harusnya Langsung Diterima):**
   * Sesuai revisi klien di rapat (`03:31–03:52`), PO Pembelian tidak memerlukan tanda tangan/ACC Manager — cukup **langsung simpan -> status `Diterima`**. Backend (`pembelian.service.ts`) masih membuat PO berstatus `MENUNGGU`/`PENDING`.
3. **Modul Pra Dry-Kiln & Dry-Kiln Belum Tersambung Penuh ke API Palet:**
   * Backend sudah memiliki endpoint baru `/pra-dry-kiln/palet` (`backend/src/pra-dry-kiln/`), namun `frontend/app/pra-dry-kiln/page.tsx` masih memanggil `dryKilnApi.list({ stage: 'pra' })` dan `NewBatchModal` di Pra Dry-Kiln belum menyimpan palet ke backend.
4. **Modul Sales (`Penjualan`) Belum Ada di Backend:**
   * `schema.prisma` sudah memiliki tabel `transaksi_penjualan` dan `detail_penjualan`, tetapi folder `backend/src/sales/` belum dibuat sama sekali. Halaman `frontend/app/sales/page.tsx` masih memakai `localStorage` (`mjm_sales_records_v1`) dan belum ada fitur checklist pilih kayu/plank.
5. **Data Dummy Bercampur Kembali di Frontend:**
   * `frontend/lib/demo-data.ts` saat ini dipakai sebagai fallback otomatis di `dashboard`, `master-data`, `pembelian`, `customers`, `suppliers`, `stock-reports`, `pra-dry-kiln`, dan `dry-kiln` ketika API kosong/error, sehingga mengaburkan kondisi data riil dari PostgreSQL.

---

## 1. Perbaikan Database (`backend/prisma/schema.prisma` & Data `mjm_db`)

### 1.1. Skema Pembelian (`DetailPembelian` & `TransaksiPembelian`)
* **File:** `backend/prisma/schema.prisma` (`L109–126`, `L317–331`)
* **Revisi:**
  * Sesuaikan `DetailPembelian` dengan sistem input berbasis **kubikasi (`m³`)** dan **harga per m³**:
    * Tambahkan kolom `volume Decimal @db.Decimal(10, 3)` dan `hargaPerKubik Decimal @db.Decimal(15, 2)`.
    * Jadikan kolom lama (`panjang`, `diameter`, `dimensiLog`, `jumlahDipesan`, `hargaPerLog`) opsional/nullable atau hapus setelah migrasi data lama selesai agar tidak memblokir input PO baru.
  * Sesuaikan default status `TransaksiPembelian`: karena approval Manager ditiadakan di pembelian, transaksi pembelian baru langsung dapat berstatus `DITERIMA` (dan `StatusVerifikasi.DISETUJUI` atau disederhanakan).

### 1.2. Pemisahan Konsep Kavling (Batch Kedatangan) & Detail Log Batangan
* **File:** `backend/prisma/schema.prisma` (`L86–107`)
* **Revisi (Sesuai Rapat `16:43–19:30`):**
  * Saat ini tabel `stok_log` mencampur konsep "Batch/Kavling" dengan "Log individual" (di UI `master-data/page.tsx` harus mengakali dengan `panjang=1, diameter=1` saat mode `batch`).
  * Tambahkan tabel/model **`Kavling`** (atau tambahkan relasi `idKavling` & `kodeKavling` pada `StokLog`):
    * **Header `Kavling`:** `idKavling`, `kodeKavling` (`KAV-...`), `idPembelian` (nullable), `idSupplier`, `asalSortimen` (`A2` / `A3` / `A4`), `volumeTarget` / `totalVolume`, `tanggalMasuk`, `statusKavling`.
    * **Detail `StokLog`:** tiap batang log yang diinput staf lapangan berelasi ke `idKavling` dengan `panjang`, `diameter`, `volumeLog`, `statusLog`, serta perhitungan rendemen per kavling.

### 1.3. Aturan Dimensi & Grade pada Model `Palet` (`Pra-Dry Kiln` & `Dry-Kiln`)
* **File:** `backend/prisma/schema.prisma` (`L184–227`)
* **Revisi (Sesuai Rapat `19:45–20:30`):**
  * Tambahkan kolom rentang spesifikasi di model `Palet` agar validasi isi plank dapat ditegakkan di server:
    * `kodePalet` (opsional kode tampilan seperti `PAL-L-2026-XXXX`)
    * `ketebalanMin`, `ketebalanMax`, `panjangMin`, `panjangMax`, `lebarMin`, `lebarMax` (`Decimal @db.Decimal(10, 2)`)
    * Pastikan relasi `DryKiln.idPalet` menjadi acuan utama proses pengeringan (**pembakaran dilakukan per Palet**, bukan per satuan Plank terpisah).

### 1.4. Penyeragaman Satuan Dimensi & Pembersihan Database (*Dry Clean*)
* **Masalah:** Di modul `Sawmill` dan `DryKiln`, dimensi menggunakan **`cm`** (`/ 1.000.000`), sementara di `stock-reports/page.tsx` (`L257`) perhitungan volume memakai **`mm`** (`/ 1.000.000.000`). Tetapkan 1 standar satuan (disarankan **`cm`** konsisten dari Log -> Plank -> Palet -> Dry-Kiln -> Stock Reports -> Sales, atau `mm` di semua tempat).
* **Pembersihan Data (`Dry Clean`):**
  * Bersihkan seluruh record uji coba / dummy di `mjm_db` (`stok_log`, `proses_sawmill`, `plank`, `dry_kiln`, `transaksi_pembelian`, `Supplier`, `customer`) sebelum migrasi penuh data riil dari Sragen.
  * Bagikan akses URL koneksi database / Prisma schema terbaru ke tim developer (`Hary`, `Cikal`) sesuai action item rapat (`27:35`, `33:57`).

---

## 2. Perbaikan Backend (`backend/src/*`)

### 2.1. Modul Pembelian (`backend/src/pembelian/*`)
* **File:** `dto/create-detail-pembelian.dto.ts`, `dto/update-pembelian.dto.ts`, `pembelian.controller.ts`, `pembelian.service.ts`
* **Revisi:**
  1. Ubah `CreateDetailPembelianDto` agar menerima `{ asalSortimen: string, volume: number, hargaPerKubik: number }` (sinkron dengan `PurchaseModal.tsx` & `api.ts`).
  2. Hapus keharusan approval Manager pada pembelian:
     * Saat `POST /pembelian` dipanggil, transaksi langsung berstatus **`DITERIMA`** dan **otomatis membuat 1 record `Kavling` baru ("kavling kosongan")** di Data Log berisi `sortimen`, `volume`, `supplier`, `harga`, dan `tanggal` tanpa menunggu `POST /pembelian/:id/approval`.
  3. Perbarui `UpdatePembelianDto` & `pembelian.service.ts` (`update`) agar admin dapat mengubah supplier, tanggal, maupun item/harga sebelum kavling diproses ke Sawmill.

### 2.2. Modul Stok Log / Kavling (`backend/src/log/*`)
* **File:** `dto/create-log.dto.ts`, `dto/update-log.dto.ts`, `log.service.ts`, `log.controller.ts`
* **Revisi:**
  1. Tambahkan endpoint CRUD `Kavling` (atau dukungan filter `idKavling`) sehingga saat membuka **Detail Kavling**, backend mengembalikan daftar batang log + persentase **rendemen** (`totalVolumePlank / totalVolumeLog * 100`).
  2. **Validasi Sortimen vs Diameter (Rapat `18:19–19:07` + Data Sampel Pabrik):**
     * `A2`: diameter `20 – 29 cm`
     * `A3`: diameter `30 – 39 cm`
     * `A4`: diameter `40 – 49 cm`
     * `A5`: diameter `>= 50 cm` *(terbukti ada di data nyata `BT18`, `D = 57 cm`)*
     * Panjang bebas (`> 0 cm`).
  3. **Stock Lock:** Di `log.service.ts` `update()`, tambahkan validasi penolakan (`400 Bad Request`) jika log sudah masuk `ProsesSawmill` / `statusLog !== 'Log'` (saat ini baru `remove()` yang mengecek `prosesSawmill`, `update()` belum mengeceknya).

### 2.3. Modul Sawmill & Plank (`backend/src/sawmill/*`)
* **File:** `sawmill.controller.ts`, `sawmill.service.ts`, `dto/create-sawmill.dto.ts`, `dto/create-plank.dto.ts`, `dto/update-plank.dto.ts`
* **Revisi:**
  1. Ganti `@Body() dto: any` di `PATCH /sawmill/:id` (`sawmill.controller.ts` `L47`) dengan DTO class resmi (`UpdateSawmillDto`) agar tervalidasi oleh `ValidationPipe`.
  2. Auto-generate kode `ID Plank` / `ID Cutting` secara deterministik (`P-YYYY-{id}`) jika tidak dikirim client dan pastikan tidak ada duplikasi kode.
  3. Validasi dimensi minimum Plank (misal ketebalan minimum, lebar, panjang > 0) dan `gradePapan` (`Grade A`, `Grade B`, `Grade C`).
  4. **Stock Lock Plank:** Pertahankan dan uji lock agar Plank yang sudah masuk ke `DetailPalet`, `DryKiln`, atau `DetailPenjualan` tidak bisa diedit atau dihapus (`400 Bad Request`).

### 2.4. Modul Pra Dry-Kiln & Palet (`backend/src/pra-dry-kiln/*`)
* **File:** `dto/create-palet.dto.ts`, `dto/update-palet.dto.ts`, `pra-dry-kiln.controller.ts`, `pra-dry-kiln.service.ts`
* **Revisi (Sesuai Rapat `19:45–20:30`):**
  1. Tambahkan dukungan pembuatan **Batch Palet kosong terlebih dahulu** (input `kodePalet`, `grade`, `ketebalanMin/Max`, `panjangMin/Max`, `lebarMin/Max`) sebelum plank dimasukkan, lalu endpoint `POST /pra-dry-kiln/palet/:id/planks` untuk menambahkan plank ke dalam palet tersebut.
  2. Di `validatePlanks`, ubah aturan validasi palet agar **fokus ke kesamaan Grade + rentang ketebalan/panjang/lebar Palet**, serta **izinkan plank dari sortimen log campuran (`A2–A5`) dalam satu palet** — karena dari 64 palet nyata di `DATA PALLET PAPAN`, 100% (64/64) mencampur `A2/A3/A4/A5` sepanjang grade dan ketebalannya seragam. *(Saat ini `PraDryKilnService` `L69–73` masih melempar error bila `sortimens.length !== 1`)*.
  3. Kunci tombol/endpoint delete Palet & detail Plank setelah Palet dikirim ke proses `Dry-Kiln`.

### 2.5. Modul Dry-Kiln (`backend/src/dry-kiln/*`)
* **File:** `dry-kiln.controller.ts`, `dry-kiln.service.ts`, `dto/create-dry-kiln.dto.ts`
* **Revisi:**
  * Ubah alur masuk oven (`POST /dry-kiln`) agar menerima **`idPalet`** (memasukkan **1 Palet utuh** dari `Pra-Dry Kiln` ke oven, otomatis mengubah `stage` Palet & seluruh Plank di dalamnya menjadi `in-drykiln`, dan saat selesai menjadi `finish drykiln` / siap masuk ke `Stock Reports`).

### 2.6. Modul Sales / Penjualan & Stock Reports (`backend/src/sales/*` & `stock/*`) — **BARU**
* **File:** Buat modul baru `backend/src/sales/` dan `backend/src/stock/` (lalu daftarkan di `app.module.ts`)
* **Revisi (Sesuai Rapat `24:53–26:35`):**
  1. **`GET /stock` (atau `/stock-reports`):** Mengagregasi stok kayu olahan yang berstatus `finish drykiln` / siap jual (jumlah plank tersedia per grade & dimensi, sisa tersedia, status `Available` / `Low Stock` / `Out of Stock`).
  2. **`POST /sales` (Draft/Transaksi Penjualan + Checklist Kayu):**
     * Menerima `idCustomer`, `tanggalJual`, `totalHarga` (atau item order), dan **daftar ID Plank / Log spesifik (`idPlank[]` / `idLog[]`) yang di-checklist** oleh admin untuk diambil memenuhi pesanan.
     * Menjalankan `$transaction`: validasi bahwa semua kayu/plank yang di-checklist berstatus siap jual & belum terjual -> menandai plank/log tersebut berstatus `Terjual` (terkunci agar tidak bisa dipilih ulang di transaksi lain) -> memperbarui stok tersedia.
  3. **`GET /sales` & `GET /sales/:id`:** Mengembalikan transaksi penjualan lengkap dengan `customer` dan rincian kayu/plank yang diambil (beserta dimensinya untuk dicetak).

### 2.7. Modul User Management (`backend/src/users/*`) — Opsional/Finalisasi Serah Terima
* Saat ini `frontend/app/accounts/page.tsx` memanggil `/users` (`accountApi`), namun `backend/src/` belum memiliki `UsersModule`. Buat modul `users` (`GET`, `POST`, `PATCH /users/:id` untuk edit/reset password/nonaktifkan user, khusus role `MANAGER`) agar manajemen akun tidak jatuh ke `localStorage`.

---

## 3. Perbaikan Frontend (`frontend/*`)

### 3.1. Hapus Fallback Data Dummy Otomatis (`DEMO_*` & `INITIAL_*`) — **SELESAI (30 Nov 2026)**
* **File Terdampak:**
  * `frontend/lib/demo-data.ts` *(dihapus)*
  * `frontend/app/dashboard/page.tsx`, `manager-dashboard/page.tsx`, `master-data/page.tsx`, `pembelian/page.tsx`, `sawmill/page.tsx`, `pra-dry-kiln/page.tsx`, `dry-kiln/page.tsx`, `stock-reports/page.tsx`, `customers/page.tsx`, `suppliers/page.tsx`, `sales/page.tsx`, `accounts/page.tsx`
* **Revisi:**
  * Seluruh fallback `DEMO_*` dan state awal `INITIAL_*` sudah dihapus; database kosong menampilkan **empty state** jujur dan error API menampilkan `ErrorBanner` dengan tombol **Muat Ulang**.

### 3.2. Dashboard Operasional (`frontend/app/dashboard/page.tsx`) & Header — **SELESAI (30 Nov 2026)**
* **Revisi (Sesuai Rapat `22:00`, `23:19–24:15`):**
  1. Input **Harga Satuan** dihapus dari panel **Quick Entry** di dashboard.
  2. Kartu **Stock Health** dihapus; `Total Customers` mengambil data riil dari `customerApi.list()` dan `Active Kilns` mengambil batch/papan `in-drykiln` riil dari `dryKilnApi.list()`.
  3. Tabel **Recent Activity** disinkronkan dengan data produksi riil (`sawmillApi.list()` & `logApi.list()` terbaru beserta grade/status asli, tanpa `'Grade A'` hardcoded).
  4. Di `Header.tsx`, notifikasi *"PO Menunggu Approval Manager"* dihapus dan notifikasi pembelian diselaraskan ke status **`Diterima`**.

### 3.3. Data Log / Kavling (`frontend/app/master-data/page.tsx`)
* **Revisi (Sesuai Rapat `17:30–19:30`, `21:17–22:00`):**
  1. Pisahkan dengan jelas antara **Daftar Kavling** (tabel utama: `ID Kavling`, `Sortimen`, `Total Volume`, `Tanggal`, `Suplier`, `Detail`, `Action`) dengan **Input Log Batangan di dalam Kavling** (di modal `Detail Kavling`).
  2. Terapkan validasi diameter otomatis sesuai **Sortimen** saat input Log:
     * `A2`: diameter `20–29 cm`
     * `A3`: diameter `30–39 cm`
     * `A4`: diameter `40–49 cm`
     * `A5`: diameter `>= 50 cm`
     * Panjang bebas (`> 0`).
  3. Pastikan dropdown **Supplier** otomatis terisi dari `supplierApi.list()` *(fallback `DEMO_SUPPLIERS` sudah dihapus)*.
  4. **Proteksi Delete & Sortir Terbaru:** Pastikan tabel otomatis terurut dari data **terbaru** di paling atas, dan tombol **Delete** hilang / nonaktif otomatis saat Kavling/Log sudah masuk ke **Sawmill** (`stage !== 'Log'`).

### 3.4. Sawmill (`frontend/app/sawmill/page.tsx`)
* **Revisi (Sesuai Rapat `19:30–19:45` + Data Sampel Pabrik):**
  * Pastikan saat menginput hasil potong Plank (`Modal C`):
    * `ID Plank` otomatis dibuatkan saran ID yang unik per batch (pola pabrik: `{KodeKavling}.{NoLog}.{NoPapan}`, mis. `BT11.1.1`).
    * Dukung angka **desimal** pada ketebalan (`0.5 cm` increment seperti `1.5`, `2.5`, ..., `7.5 cm`), lebar (`8–40 cm`), dan panjang (`80–300 cm`), serta pilihan `Grade A / B / C` (golongan tebal `I / II / III` di pabrik).
    * Kunci/nonaktifkan tombol **Edit** dan **Hapus** pada Plank yang sudah dimasukkan ke Palet Pra Dry-Kiln atau Dry-Kiln.

### 3.5. Pra Dry-Kiln (`frontend/app/pra-dry-kiln/*`) & Dry-Kiln (`frontend/app/dry-kiln/*`)
* **Revisi (Sesuai Rapat `02:46–03:06`, `19:45–20:30`):**
  1. **Hubungkan Pra Dry-Kiln ke `/pra-dry-kiln/palet`:**
     * Ganti panggilan `dryKilnApi` di `pra-dry-kiln/page.tsx` dengan client API baru `paletApi` (`/pra-dry-kiln/palet`).
     * Hubungkan `NewBatchModal.tsx` (`pra-dry-kiln`) agar benar-benar mengirim payload ke backend (bukan sekadar menampilkan banner teks).
  2. **Filter & Validasi Plank di Detail Palet (`BatchModal.tsx` / `PlankTable.tsx`):**
     * Saat menambah Plank ke dalam Palet, tampilkan hanya Plank hasil Sawmill yang belum masuk palet lain **dan** memenuhi **Grade serta rentang ketebalan/panjang/lebar** milik Palet tersebut (misal Palet min tebal `5 cm`, maka hanya plank `>= 5 cm` yang bisa dipilih).
  3. **Dry-Kiln Per Palet (`dry-kiln/page.tsx`, `NewBatchModal.tsx`, `DryKilnTable.tsx`):**
     * `NewBatchModal` di Dry-Kiln memilih langsung daftar Palet aktif dari `/pra-dry-kiln/palet` dan mengirim **1 Palet utuh** ke oven (`POST /dry-kiln`), serta menonaktifkan aksi hapus setelah selesai pengeringan.

### 3.6. Pembelian (`frontend/app/pembelian/*`)
* **File:** `page.tsx`, `PurchaseStatCards.tsx`, `PurchaseTable.tsx`, `PurchaseModal.tsx`, `PurchaseDetailModal.tsx`
* **Revisi (Sesuai Rapat `03:31–03:52`, `22:45`, `24:19`, `30:20–31:40`):**
  1. **Alur Langsung `Diterima`:** Hapus sisa logika approval Manager (`handleApprove`, `handleReject` di `pembelian/page.tsx` `L275–330` & `riwayat approval`). Setiap PO baru langsung berstatus **`Diterima`** dan otomatis membentuk **Kavling** di Data Log.
  2. **Perbarui Kartu Ringkasan (`PurchaseStatCards.tsx`):**
     * Hilangkan kartu **"Pesanan Aktif"**.
     * Ubah label kartu ke-4 menjadi **"Diterima"** (`Pesanan diterima`).
     * Pertahankan kartu total transaksi, total biaya pembelian, dan boleh tambahkan info ringkas tambahan (misal pembelian bulan ini) sesuai evaluasi rapat.
  3. **Lengkapi & Aktifkan Edit Item Form (`PurchaseModal.tsx`):**
     * Izinkan edit rincian item (`asalSortimen`, `volume`, `hargaPerKubik`) pada mode Edit selama Kavling hasil pembelian belum masuk Sawmill.
  4. **Perbaiki Cetak PO (`handlePrintPO` di `pembelian/page.tsx` `L117–201`):**
     * Ganti kolom tabel cetak PO agar memakai **`Volume (m³)`**, **`Harga per m³`**, dan **`Subtotal (Rp)`** (memperbaiki bug field lama `panjang`, `diameter`, `jumlahDipesan`, `hargaPerLog` yang sekarang `undefined`).
     * **Hilangkan teks `"Diajukan oleh / Disetujui oleh Manager"`** pada header/meta maupun blok tanda tangan PO cetak (ganti cukup dengan pihak Admin Pembelian & Supplier sesuai permintaan PT).

### 3.7. Stock Reports (`frontend/app/stock-reports/page.tsx`)
* **Revisi:**
  * Sambungkan ke API backend (`/stock` / hasil `finish drykiln`) agar data tidak lagi berasal dari `INITIAL_STOCKS`.
  * Perbaiki satuan perhitungan volume agar konsisten dengan modul Sawmill & Dry-Kiln (`cm³ / 1.000.000 = m³`), bukan `/ 1.000.000.000`.

### 3.8. Sales & Cetak Order (`frontend/app/sales/*` & `frontend/lib/export.ts`)
* **Revisi (Sesuai Rapat `24:53–26:35`, `30:55–31:35`):**
  1. Sambungkan CRUD transaksi penjualan ke endpoint backend `/sales` (hentikan penyimpanan lokal di `localStorage`).
  2. **Sederhanakan `SalesStatCards.tsx`:** Hilangkan/rapikan kartu stat yang tidak dibutuhkan sesuai arahan evaluasi.
  3. **Redesign `SalesModal.tsx` (Pilih Customer, Spesifikasi Order, & Checklist Kayu):**
     * Dropdown **Customer** mengambil data riil dari `customerApi.list()`.
     * Input spesifikasi permintaan order (`Grade`, dimensi tebal/panjang/lebar, `Quantity`, `Harga Total`).
     * Tambahkan **Checklist Pilih Kayu / Plank** dari daftar stok siap jual (`Stock Reports`) yang cocok, untuk menandai batang/plank mana saja yang diambil memenuhi order tersebut.
  4. **Perbarui Cetakan Order / Invoice (`sales/page.tsx` `L174–237`):**
     * **Hilangkan kolom `Harga Satuan (Rp)`** pada cetakan order/invoice.
     * Tampilkan daftar kayu/plank spesifik yang diambil (kode + ukuran `T x L x P` + grade + volume) dan **langsung Total Harga** di bagian bawah.

---

## 4. Infrastruktur, Kompatibilitas, & Persiapan Serah Terima

1. **Hosting & Domain:**
   * Saat ini sistem sudah terpasang permanen di **`https://mjmtest.waristale.web.id`** (Cloudflare Named Tunnel `systemd` di server `100.90.129.102`, aktif 24 jam).
   * Untuk keputusan jangka panjang dengan pihak PT (karena pabrik di Sragen tidak punya tim IT dan ingin opsi lokal atau hosting murah): siapkan dokumen perbandingan plus-minus antara **hosting cloud berbayar (domain PT sendiri)** vs **instalasi Docker lokal di PC pabrik** beserta audit spesifikasi PC & browser di pabrik (mengingat PC pabrik kemungkinan memakai Windows/browser versi lama).
2. **Audit Kompatibilitas Browser PC Pabrik:**
   * Hindari fitur CSS/JS yang terlalu baru bila PC pabrik masih memakai browser versi lama (lakukan uji tampilan di Chrome/Edge versi standar saat QA 3 Desember).
3. **Kelengkapan Dokumen & Administrasi Serah Terima (4 Desember 2026):**
   * **Manual Book / User Guide** (`Riyan`, target final **1–2 Desember 2026**) — perlu diperbarui setelah alur Kavling, Pembelian tanpa Manager, Palet Pra Dry-Kiln, dan Checklist Sales selesai.
   * **Surat Peminjaman Ruang Sekretariat** (`Danu`, segera).
   * **Berita Acara Serah Terima (BAST)** + **Nomor Surat** + data **Pihak Pertama (Tim)** & **Pihak Kedua (PT MJM / Mas Husen)** (`Riyan`, sebelum **4 Desember**).
   * **Bukti Dokumentasi:** Capture/rekaman rapat progres + foto/video/screenshot saat penandatanganan BAST (tanda tangan digital diperbolehkan asalkan ada dokumentasi serah terimanya).

---

## 5. Rencana Kerja & Pembagian Tugas (30 Nov – 4 Des 2026)

| Tanggal | Fokus Pekerjaan | Penanggung Jawab | Target Selesai |
| :--- | :--- | :--- | :--- |
| **30 Nov – 1 Des** | • Perbaikan skema DB (`DetailPembelian`, `Kavling`, `Palet` min/max, `Sales`) & share URL DB<br>• Update Backend `Pembelian` (langsung `Diterima` + buat Kavling), `Log` (validasi sortimen `A2/A3/A4` + lock), `Sawmill`, `Pra-Dry Kiln`, & buat modul `Sales` + `Stock` | **Cikal** *(dibantu Danu/Hary bila perlu)* | 1–2 Des 2026 |
| **30 Nov – 2 Des** | • Bersihkan semua fallback `DEMO_*` & `INITIAL_*` di Frontend<br>• Perbarui UI `Data Log` (Kavling + Detail Log), `Sawmill`, `Pra Dry-Kiln` (`/pra-dry-kiln/palet`), `Dry-Kiln` (per Palet), `Stock Reports` (satuan & API)<br>• Perbaiki `Pembelian` (hapus ACC Manager, perbaiki `PurchaseStatCards`, perbaiki **Cetak PO** volume/tanpa TTD Manager)<br>• Perbaiki `Sales` (Checklist pilih kayu + **Cetak Order** tanpa harga satuan) & rapikan `Dashboard` | **Danu & Hary** | Maks. **2 Des 2026** *(siap sebelum Kamis)* |
| **1 – 2 Des** | • Finalisasi **Manual Book / Panduan Pengguna** sesuai UI & alur terbaru<br>• Siapkan **BAST**, nomor surat, & surat peminjaman sekre<br>• Jadwalkan presentasi online dengan Mas Husen (PT MJM)<br>• *Handover* tim dev: semua fitur + *dry clean* DB sudah ter-deploy di server live untuk diuji QC | **Riyan & Danu** *(handover dari tim dev)* | **2 Des 2026** |
| **3 Des 2026** | • **Pengujian Fungsional & Penjaminan Mutu (QA/QC)** menyeluruh di server live (`https://mjmtest.waristale.web.id`) + cek kompatibilitas browser + isi checklist test case & catat temuan bug *(tim dev standby untuk hotfix cepat)* | **Riyan (QC)** *(dev standby hotfix)* | **3 Des 2026** |
| **4 Des 2026** | • **Presentasi Online & Serah Terima Tahap Akhir** ke PT Margi Jati Makmur (Mas Husen) + dokumentasi foto/video/capture BAST | **Semua Tim** | **4 Des 2026** |

> **Catatan Koordinasi QC (Riyan sebagai QC Tunggal):** Karena pengujian pada 3 Desember dijalankan sendiri oleh Riyan (selain penyusunan Manual Book & BAST pada 1–2 Des), tim developer (`Cikal`, `Danu`, `Hary`) wajib melakukan *self-test* dan *dry clean* database sebelum menyerahkan build ke server live pada **2 Des malam**, serta menyiapkan daftar alur uji di bawah ini agar Riyan tidak perlu menebak skenario dari nol.

### Checklist Test Case Dasar QC (3 Des 2026 — PIC: Riyan)

1. **Data Master & Keaslian Data:** Pastikan saat DB kosong tidak muncul data dummy (`DEMO_*`), dropdown `Supplier` & `Customer` di semua form mengambil data asli.
2. **Pembelian (`PO`):** Buat PO dengan `Volume (m³)` & `Harga/m³` -> langsung berstatus **`Diterima`** tanpa ACC Manager -> **Cetak PO** menampilkan volume/harga per m³ (tanpa blok TTD Manager) -> otomatis muncul 1 **Kavling** baru di Data Log.
3. **Data Log / Kavling & Validasi:** Buka Detail Kavling, input Log `A2` diameter `< 20` / `>= 30` (harus ditolak), `A3` (`30–39 cm`), `A4` (`40–49 cm`), `A5` (`>= 50 cm`) -> pastikan rendemen terhitung & tombol Delete/Edit terkunci setelah masuk Sawmill.
4. **Sawmill & Pra Dry-Kiln (`Palet`):** Potong Log menjadi beberapa Plank (`Grade A/B/C`) -> buat Palet Pra Dry-Kiln dengan batas min/max dimensi & Grade -> uji masukkan Plank yang dimensinya di bawah minimum / beda Grade (harus ditolak) -> Plank yang cocok masuk Palet dan terkunci dari edit/hapus di Sawmill.
5. **Dry-Kiln & Stock Reports:** Masukkan **1 Palet utuh** dari Pra Dry-Kiln ke oven Dry-Kiln -> selesaikan proses -> cek apakah stok bertambah di **Stock Reports** dengan hitungan volume yang konsisten (`m³`).
6. **Sales & Cetak Order:** Buat order Sales dengan memilih Customer asli + checklist beberapa Plank dari stok siap jual -> **Cetak Order** tanpa kolom `Harga Satuan (Rp)` -> verifikasi Plank yang sudah terjual terkunci (tidak muncul/tidak bisa dipilih ulang di order baru).

---

## 6. Acuan Data Sampel Riil Pabrik (`Data sample` — Januari 2026)

Berdasarkan 10 file Excel resmi dari PT MJM (`Salinan 01..09 MUTASI LOG KAMPUNG BLITAR - PAPAN (BT10..BT18)` dan `Salinan 01. DATA PALLET PAPAN JANUARI 2026`), berikut pola data nyata yang wajib diakomodasi sistem dan dipakai sebagai dataset *seed*/uji coba QA:

1. **Skala & Hirarki Kode Nyata:**
   * **9 Kavling / Lot `DKB` (`BT10`–`BT18`):** total **410 batang log** (~`7.113–7.699 m³` dan `40–50` log per kavling; kode log `BT11.1`, `BT18.3`).
   * **Sawmill (`HASIL PAPAN`):** total **2.731 papan (`plank`)** (rendemen aktual ~`43%–48%`; kode papan `{Kavling}.{NoLog}.{NoPapan}` mis. `BT11.1.1`, `BT15.1.2`).
   * **Palet KD (`DATA PALLET PAPAN`, `RUANG KD CHAMBER-2`):** **2.715 papan** (`29.1943 m³`) dikelompokkan ke **64 palet** bernama `{Grade}{Nomor}` (`B1..B30`, `C1..C25`, dst.).
2. **Penyesuaian Aturan Teknis dari Data Nyata:**
   * **Sortimen mencakup `A5`:** Data nyata `BT18` memiliki sortimen `A2` (`26–28 cm`), `A3` (`30–38 cm`), `A4` (`40–49 cm`), dan **`A5` (`D = 57 cm`)**.
   * **Ketebalan Desimal (`0.5 cm`) & Satuan `cm`:** Ketebalan papan di pabrik meliputi `1.5, 2.0, 2.5, ..., 7.5 cm` (lebar `8–40 cm`, panjang `80–300 cm`) dengan rumus volume `ROUND(P * L * T / 1000000, 4)` (`4` desimal, sehingga di Prisma sebaiknya gunakan `Decimal(10, 4)` untuk volume papan atau jaga presisi agar ukuran kecil seperti `0.0049 m³` tidak hilang).
   * **Palet Homogen Grade & Tebal (Campur Sortimen Log):** Dari `64` palet nyata di `DATA PALLET PAPAN`, seluruh palet (`64/64`) memisahkan papan berdasarkan **1 Grade yang sama** (`B` atau `C`, mendukung `A`) dan rentang ketebalan sempit (~`0.5 cm`, mis. `2.5–2.5 cm` atau `3.5–4.0 cm`), **namun mencampur asal sortimen log (`A2`–`A5`)**. Karena itu aturan `sortimens.length !== 1` di `PraDryKilnService.validatePlanks` perlu dicabut agar data pabrik valid.
3. **Pemanfaatan Data Sampel di Repositori:**
   * Jangan kembalikan ke `frontend/lib/demo-data.ts` (karena frontend harus bebas dummy fallback).
   * Dataset telah diekstrak ke `backend/prisma/data/sample-factory.json` beserta script seed idempoten `backend/prisma/seed-sample.ts` (`npm run seed:sample --prefix backend`, gunakan `--reset` untuk menimpa ulang), sehingga PostgreSQL siap diisi data nyata PT MJM untuk pengembangan lanjutan & QA `Riyan` tanggal 3 Desember 2026 *(perlu disesuaikan setelah migrasi tabel `Kavling` dan kolom min/max `Palet`)*.
