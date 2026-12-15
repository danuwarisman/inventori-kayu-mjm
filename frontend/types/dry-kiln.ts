export type PlankGrade = 'Grade A' | 'Grade B' | 'Grade C';
export type DryKilnStage = 'in-drykiln' | 'finish drykiln' | 'pra-drykiln' | 'finish pra-drykiln';

export interface DryKilnPlank {
  idPlank: number;
  kodePlank: string;
  grade: PlankGrade;
  panjang: number;
  lebar: number;
  tinggi: number;
  volume: number;
  stage: string;
  idLog?: number | null;
  kodeLog?: string | null;
}

export interface DryKilnItem {
  idOven: number;
  idPalet: number;
  id_palet: string;
  id_backend: number;
  id_log: string;
  id_plank: string;
  kodeOven?: string;
  sortimen: string;
  panjang: number;
  lebar: number;
  tinggi: number;
  volume: number;
  grade: PlankGrade;
  stage: DryKilnStage;
  statusPengeringan?: string;
  date: string;
  tanggalMasuk?: string;
  tanggalKeluar?: string | null;
  jumlahPlank: number;
  planks: DryKilnPlank[];
}
export interface DryKilnCreatePayload {
  idPalet: number;
  idPlanks: number[];
  date?: string;
}

/** Body PATCH /dry-kiln/:idOven — hanya field yang dikirim yang diubah. */
export interface DryKilnHasilInput {
  kadarAir: number;
  statusKelayakan: StatusKelayakanKayu;
}

export interface DryKilnUpdatePayload {
  date?: string;
  tanggalKeluar?: string | null;
  stage?: Extract<DryKilnStage, 'in-drykiln' | 'finish drykiln'>;
  kadarAir?: number;
  statusKelayakan?: StatusKelayakanKayu;
}
export interface DryKilnFormData {
  id_log: string;
  id_plank: string;
  sortimen: string;
  grade: PlankGrade;
  panjang: number | '';
  lebar: number | '';
  tinggi: number | '';
  stage: DryKilnStage;
}

/* ------------------------------------------------------------------ */
/* Kontrak backend Hasil Dry Kiln (model `HasilDryKiln`, camelCase)    */
/* ------------------------------------------------------------------ */

/** Enum `StatusKelayakanKayu` di schema.prisma. */
export type StatusKelayakanKayu =
  | 'SIAP_JUAL'
  | 'PENGERINGAN_ULANG'
  | 'RUSAK';

/** Respons GET /dry-kiln/:idOven/hasil. */
export interface HasilDryKilnItem {
  idHasilOven: number;
  idOven: number;
  idPlank: number;
  gradeAkhir: string;
  volumeAkhir: number;
  kadarAirAkhir: number;
  statusKelayakan: StatusKelayakanKayu;
  deletedAt?: string | null;
}

/** Body CreateHasilDryKilnDto/UpdateHasilDryKilnDto. */
export interface HasilDryKilnPayload {
  idPlank: number;
  gradeAkhir: string;
  volumeAkhir: number;
  kadarAirAkhir: number;
  statusKelayakan: StatusKelayakanKayu;
}

