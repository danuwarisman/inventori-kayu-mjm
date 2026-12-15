-- Volume hasil oven perlu 3 desimal agar identik dengan volume_plank;
-- Decimal(10,2) membulatkan 0.081 menjadi 0.08 dan menggeser total stok.
ALTER TABLE "HasilDryKiln" ALTER COLUMN "volumeAkhir" TYPE numeric(10,3);
