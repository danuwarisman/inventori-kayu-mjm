export type StockStatus = 'Available' | 'Low Stock' | 'Out of Stock';

export interface StockReportItem {
  id_palet?: string;
  id_log: string;
  sortimen: string;
  grade: string;
  thickness: number;
  width: number;
  length: number;
  thicknessRange: string;
  widthRange: string;
  lengthRange: string;
  dimensions: string;
  volume: number;    // m³ (cm³ / 1.000.000)
  availablePlanks?: number;
  totalPlanks?: number;
  status: StockStatus;
  date: string;
}

export interface StockReportFormData {
  id_log: string;
  sortimen: string;
  grade: string;
  thickness: number | ''; // cm
  width: number | '';     // cm
  length: number | '';    // cm
  status: StockStatus;
  availablePlanks: number | '';
  totalPlanks: number | '';
}
