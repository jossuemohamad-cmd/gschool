-- AlterEnum
ALTER TYPE "WamirTransactionCategory" ADD VALUE IF NOT EXISTS 'HONORARIOS';

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "WamirAttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'JUSTIFIED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- AlterTable wamir_classes
ALTER TABLE "wamir_classes" ADD COLUMN IF NOT EXISTS "trainer_id" TEXT;

-- AlterTable wamir_students
ALTER TABLE "wamir_students" ADD COLUMN IF NOT EXISTS "discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 0;
ALTER TABLE "wamir_students" ADD COLUMN IF NOT EXISTS "discount_reason" TEXT;

-- AlterTable wamir_tuitions
ALTER TABLE "wamir_tuitions" ADD COLUMN IF NOT EXISTS "discount_amount" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "wamir_tuitions" ADD COLUMN IF NOT EXISTS "fine_amount" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "wamir_tuitions" ADD COLUMN IF NOT EXISTS "paid_amount" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "wamir_tuitions" ADD COLUMN IF NOT EXISTS "payment_reference" TEXT;
ALTER TABLE "wamir_tuitions" ADD COLUMN IF NOT EXISTS "proof_url" TEXT;

-- Backfill paid_amount for already PAID tuitions
UPDATE "wamir_tuitions"
SET "paid_amount" = "amount"
WHERE "status" = 'PAID' AND "paid_amount" = 0;

-- AlterTable wamir_transactions
ALTER TABLE "wamir_transactions" ADD COLUMN IF NOT EXISTS "payment_reference" TEXT;
ALTER TABLE "wamir_transactions" ADD COLUMN IF NOT EXISTS "proof_url" TEXT;

-- CreateTable wamir_trainers
CREATE TABLE IF NOT EXISTS "wamir_trainers" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "trainer_code" TEXT NOT NULL,
  "full_name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "email" TEXT,
  "specialty" TEXT NOT NULL,
  "monthly_fee" DECIMAL(15,2) NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "wamir_trainers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "wamir_trainers_organization_id_trainer_code_key"
  ON "wamir_trainers"("organization_id", "trainer_code");
CREATE INDEX IF NOT EXISTS "wamir_trainers_organization_id_idx"
  ON "wamir_trainers"("organization_id");

-- CreateTable wamir_attendances
CREATE TABLE IF NOT EXISTS "wamir_attendances" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "status" "WamirAttendanceStatus" NOT NULL DEFAULT 'PRESENT',
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "wamir_attendances_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "wamir_attendances_organization_id_student_id_date_key"
  ON "wamir_attendances"("organization_id", "student_id", "date");
CREATE INDEX IF NOT EXISTS "wamir_attendances_organization_id_class_id_date_idx"
  ON "wamir_attendances"("organization_id", "class_id", "date");

-- CreateTable wamir_inventory_items
CREATE TABLE IF NOT EXISTS "wamir_inventory_items" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'MATERIAL',
  "unit_price" DECIMAL(15,2) NOT NULL,
  "stock_qty" INTEGER NOT NULL DEFAULT 0,
  "min_stock" INTEGER NOT NULL DEFAULT 5,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "wamir_inventory_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "wamir_inventory_items_organization_id_sku_key"
  ON "wamir_inventory_items"("organization_id", "sku");
CREATE INDEX IF NOT EXISTS "wamir_inventory_items_organization_id_idx"
  ON "wamir_inventory_items"("organization_id");

-- Foreign Keys
DO $$ BEGIN
  ALTER TABLE "wamir_classes"
    ADD CONSTRAINT "wamir_classes_trainer_id_fkey"
    FOREIGN KEY ("trainer_id") REFERENCES "wamir_trainers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "wamir_trainers"
    ADD CONSTRAINT "wamir_trainers_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "wamir_attendances"
    ADD CONSTRAINT "wamir_attendances_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "wamir_attendances"
    ADD CONSTRAINT "wamir_attendances_class_id_fkey"
    FOREIGN KEY ("class_id") REFERENCES "wamir_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "wamir_attendances"
    ADD CONSTRAINT "wamir_attendances_student_id_fkey"
    FOREIGN KEY ("student_id") REFERENCES "wamir_students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "wamir_inventory_items"
    ADD CONSTRAINT "wamir_inventory_items_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
