import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateActivityDto {
  @IsIn(['EXPORT', 'BACKUP', 'RESTORE', 'LAINNYA'])
  jenis!: 'EXPORT' | 'BACKUP' | 'RESTORE' | 'LAINNYA';

  @IsString()
  @MinLength(3)
  @MaxLength(255)
  keterangan!: string;
}
