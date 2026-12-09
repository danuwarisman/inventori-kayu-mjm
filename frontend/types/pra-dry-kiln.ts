export type PlankGrade = 'Grade A' | 'Grade B' | 'Grade C';
export type PraDryKilnStage = 'pra-drykiln' | 'finish pra-drykiln';

export interface PraDryKilnItem {
  idOven?: number;
  /** ID numerik plank di backend (Plank.idPlank), dipakai untuk PATCH palet. */
  idPlank?: number;
  id_plank: string;
  id_log: string;
  sortimen: string;
  panjang: number;
  lebar: number;
  tinggi: number;
  volume: number;
  grade: PlankGrade;
  stage: PraDryKilnStage;
  date: string;
}

export interface PraDryKilnFormData {
  id_plank: string;
  id_log: string;
  sortimen: string;
  grade: PlankGrade;
  panjang: number | '';
  lebar: number | '';
  tinggi: number | '';
  stage: PraDryKilnStage;
}

export interface PraDryKilnBatchFormData {
  id_palet: string;
  ketebalan_min: number | '';
  ketebalan_max: number | '';
  panjang_min: number | '';
  panjang_max: number | '';
  lebar_min: number | '';
  lebar_max: number | '';
  grade: PlankGrade;
  stage: PraDryKilnStage;
}

export interface PraDryKilnCreatePayload {
  tanggalSticking: string;
  idPlanks: number[];
}

export interface PraDryKilnUpdatePayload {
  tanggalSticking?: string;
  idPlanks?: number[];
}

export interface PraDryKilnPlank {
  idPlank: number;
  kodePlank?: string | null;
  gradePapan: string;
  volumePlank: number;
  panjang?: number | string | null;
  lebar?: number | string | null;
  tinggi?: number | string | null;
  idLog?: number | null;
  idLogAsal?: number | null;
  kodeLog?: string | null;
  sortimen?: string;
  stage?: string | null;
}

export interface PraDryKilnDetail {
  idDetailPalet?: number;
  idPalet: number;
  idPlank: number;
  plank: PraDryKilnPlank;
}

export interface PraDryKilnBatch {
  idPalet: number;
  kodePalet?: string;
  tanggalSticking: string;
  statusPalet: string;
  sortimen?: string;
  totalVolume?: number;
  stage?: string;
  grade: PlankGrade;
  ketebalanMin: number;
  ketebalanMax: number;
  panjangMin: number;
  panjangMax: number;
  lebarMin: number;
  lebarMax: number;
  planks: PraDryKilnPlank[];
  detailPalet?: PraDryKilnDetail[];
  /** true bila palet sudah punya batch Dry Kiln aktif (plank tidak bisa ditambah). */
  inDryKiln?: boolean;
}

export interface PraDryKilnItem {
  idPalet?: number;
  idOven?: number;
  /** true bila palet sudah punya batch Dry Kiln aktif. */
  inDryKiln?: boolean;
}
