export type SalesStatus = 'Pending' | 'Approved' | 'Rejected';

export interface SalesItem {
  id_transaksi: string;
  tanggal: string;
  nama_customer: string;
  kuantitas: number;      // pcs
  harga_satuan: number;   // IDR
  total_harga: number;    // IDR
  status: SalesStatus;
  catatan_approval?: string;
  // New: detail planks for invoice printing
  detailPlanks?: SalesPlankDetail[];
}

export interface SalesFormData {
  id_transaksi: string;
  nama_customer: string;
  kuantitas: number | '';
  harga_satuan: number | '';
  tanggal: string;
  status: SalesStatus;
}

/** Detail plank untuk invoice & checklist pemilihan kayu. */
export interface SalesPlankDetail {
  idPlank: number;
  kodePlank: string;
  idLogAsal: number;
  kodeLog: string;
  sortimen: string;
  grade: string;
  thickness: number; // cm
  width: number;     // cm
  length: number;    // cm
  volume: number;    // m³
  quantity: number;  // pcs taken for this order
  pricePerPiece: number; // IDR
}

/* ------------------------------------------------------------------ */
/* Kontrak backend (model `TransaksiPenjualan`, camelCase)             */
/* ------------------------------------------------------------------ */

/** Enum `StatusVerifikasi` di schema.prisma. */
export type BackendStatusVerifikasi =
  | 'PENDING'
  | 'DISETUJUI'
  | 'DITOLAK'
  | 'DIBATALKAN';

/** Enum `StatusPenjualan` di schema.prisma. */
export type BackendStatusPenjualan =
  | 'MENUNGGU'
  | 'DISETUJUI'
  | 'DITOLAK'
  | 'DIBATALKAN';

/** Satu baris detail penjualan (model `DetailPenjualan`). */
export interface SalesDetail {
  idDetail: number;
  idPenjualan: number;
  referensiBarang: string;
  idLog?: number | null;
  idPlank?: number | null;
  kuantitasTerjual: number;
  hargaSatuan: number;
  /* Spesifikasi plank (opsional; dikirim backend bila join ke tabel Plank). */
  kodePlank?: string | null;
  kodeLog?: string | null;
  sortimen?: string | null;
  grade?: string | null;
  tinggi?: number | null;   // cm
  lebar?: number | null;    // cm
  panjang?: number | null;  // cm
  volume?: number | null;   // m³
}

/** Body detail pada CreateSalesDto. */
export interface SalesDetailPayload {
  referensiBarang: string;
  idLog?: number;
  idPlank?: number;
  kuantitasTerjual: number;
  hargaSatuan: number;
}

/** Body CreateSalesDto. */
export interface SalesCreatePayload {
  idCustomer: number;
  tanggalJual: string;
  detailPenjualan: SalesDetailPayload[];
}

/** Riwayat approval/verifikasi penjualan (model `Approval` di schema.prisma). */
export interface SalesApproval {
  idApproval: number;
  idUserManager: number;
  idPembelian?: number | null;
  idPenjualan?: number | null;
  status: BackendStatusVerifikasi;
  keteranganCatatan?: string | null;
  tanggalApprove: string;
  manager?: {
    id: number;
    username: string;
    nama: string;
  };
}

/** Respons GET /sales (TransaksiPenjualan + relasi). */
export interface SalesOrder {
  idPenjualan: number;
  idCustomer: number;
  idUserInput: number;
  tanggalJual: string;
  statusVerifikasi: BackendStatusVerifikasi;
  statusPenjualan: BackendStatusPenjualan;
  customer?: {
    idCustomer: number;
    namaCustomer: string;
  };
  user?: {
    id: number;
    nama: string;
  };
  detailPenjualan?: SalesDetail[];
  approvals?: SalesApproval[];
  /** Dihitung di client dari detail bila backend tidak mengirimkannya. */
  totalHarga?: number;
}

/** Body aksi verifikasi/approval. */
export interface SalesDecisionPayload {
  catatan?: string;
}

/** Body aksi penolakan; alasan wajib diisi. */
export interface SalesRejectPayload {
  catatan: string;
}

/** Form data untuk SalesModal yang sudah diredesign. */
export interface SalesModalFormData {
  id_transaksi: string;
  idCustomer: number | '';           // backend customer ID
  nama_customer: string;             // display name
  tanggal: string;
  grade: string;                     // Grade A/B/C
  thickness: number | '';            // cm
  length: number | '';               // cm
  width: number | '';                // cm
  kuantitas: number | '';            // total pcs
  harga_total: number | '';          // Total Harga (Rp)
  selectedPlanks: SalesPlankDetail[]; // checklist planks terpilih
}