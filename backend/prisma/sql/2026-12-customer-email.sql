-- WBT-CUS-001: simpan email customer.
-- Aman dijalankan berulang kali (idempotent) dan tidak menghapus data lama.
ALTER TABLE customer
  ADD COLUMN IF NOT EXISTS email_customer VARCHAR(100);

-- Rollback:
-- ALTER TABLE customer DROP COLUMN IF EXISTS email_customer;
