-- CreateTable stored_files (100% DB-backed file storage, zero local disk files)
CREATE TABLE IF NOT EXISTS "stored_files" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "data" BYTEA NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stored_files_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "stored_files_key_key" ON "stored_files"("key");
CREATE INDEX IF NOT EXISTS "stored_files_organization_id_idx" ON "stored_files"("organization_id");

DO $$ BEGIN
  ALTER TABLE "stored_files"
    ADD CONSTRAINT "stored_files_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
