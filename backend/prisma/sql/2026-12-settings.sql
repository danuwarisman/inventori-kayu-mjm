-- Idempotent: fitur Settings (profil, notifikasi, riwayat login/aktivitas, backup)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS telepon text;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS alamat text;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS email_notifications boolean NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS stock_alerts boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS riwayat_login (
  id serial PRIMARY KEY,
  id_user integer REFERENCES "User"(id),
  username text,
  ip text,
  user_agent text,
  status text NOT NULL,
  waktu timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS riwayat_login_user_waktu_idx ON riwayat_login (id_user, waktu DESC);

CREATE TABLE IF NOT EXISTS riwayat_aktivitas (
  id serial PRIMARY KEY,
  id_user integer REFERENCES "User"(id),
  jenis text NOT NULL,
  keterangan text NOT NULL,
  waktu timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS riwayat_aktivitas_waktu_idx ON riwayat_aktivitas (waktu DESC);

CREATE TABLE IF NOT EXISTS backup (
  id serial PRIMARY KEY,
  nama_file text NOT NULL,
  ukuran integer NOT NULL,
  isi text NOT NULL,
  dibuat_oleh integer,
  created_at timestamp(3) NOT NULL DEFAULT now()
);
