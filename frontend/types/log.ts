export type LogStage = 'Log' | 'Sawmill' | 'Pra Dry Kiln' | 'Dry Kiln' | 'Ready To Sale';

export interface LogItem {
  idKavling?: number;
  id_kavling?: number;
  kodeKavling?: string | null;
  kode_kavling?: string | null;

  idLog?: number;
  id_log: string;
  kodeLog?: string;
  idPembelian?: number | null;
  sortimen: string;
  panjang: number;
  diameter: number;
  volume: number;
  volumeLog?: number;
  totalVolumePlank?: number;
  rendemen?: number;
  stage: LogStage;
  tanggal_masuk: string;
  suplier: string;
  harga?: number;
  statusLog?: string;
}
