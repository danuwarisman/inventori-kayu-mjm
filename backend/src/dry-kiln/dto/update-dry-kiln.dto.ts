import { IsDateString, IsIn, IsOptional } from 'class-validator';

/** Tahap yang boleh diubah manual dari halaman Dry Kiln. */
export const DRY_KILN_STAGE_EDITABLE = [
  'in-drykiln',
  'finish drykiln',
] as const;

export type DryKilnStageEditable = (typeof DRY_KILN_STAGE_EDITABLE)[number];

export class UpdateDryKilnDto {
  /** Tanggal masuk oven (YYYY-MM-DD). */
  @IsDateString()
  @IsOptional()
  date?: string;

  /** Tanggal keluar oven (YYYY-MM-DD); null membatalkan tanggal keluar. */
  @IsDateString()
  @IsOptional()
  tanggalKeluar?: string | null;

  /** Status pengeringan: masih di oven atau sudah selesai. */
  @IsIn(DRY_KILN_STAGE_EDITABLE)
  @IsOptional()
  stage?: DryKilnStageEditable;
}

