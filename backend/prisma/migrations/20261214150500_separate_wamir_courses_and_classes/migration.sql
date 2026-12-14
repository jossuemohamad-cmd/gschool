-- CreateTable
CREATE TABLE "wamir_courses" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "monthly_tuition_fee" DECIMAL(15,2) NOT NULL,
    "duration_months" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wamir_courses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "wamir_courses_organization_id_idx" ON "wamir_courses"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "wamir_courses_organization_id_name_key" ON "wamir_courses"("organization_id", "name");

-- AddForeignKey
ALTER TABLE "wamir_courses" ADD CONSTRAINT "wamir_courses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable: add course_id and shift to wamir_classes
ALTER TABLE "wamir_classes" ADD COLUMN "course_id" TEXT;
ALTER TABLE "wamir_classes" ADD COLUMN "shift" TEXT;

-- Data Migration: promote existing wamir_classes entries into wamir_courses
INSERT INTO "wamir_courses" ("id", "organization_id", "name", "monthly_tuition_fee", "active", "created_at")
SELECT
    gen_random_uuid()::text,
    sub."organization_id",
    sub."name",
    sub."monthly_tuition_fee",
    true,
    CURRENT_TIMESTAMP
FROM (
    SELECT DISTINCT ON ("organization_id", "name")
        "organization_id",
        "name",
        "monthly_tuition_fee"
    FROM "wamir_classes"
    ORDER BY "organization_id", "name", "academic_year" DESC
) sub
ON CONFLICT ("organization_id", "name") DO NOTHING;

-- Link existing wamir_classes rows to their newly created course and normalize class name/shift
UPDATE "wamir_classes" AS cls
SET
    "course_id" = crs."id",
    "name" = 'Turma A',
    "shift" = COALESCE(cls."shift", 'Manhã')
FROM "wamir_courses" AS crs
WHERE cls."organization_id" = crs."organization_id"
  AND cls."name" = crs."name"
  AND cls."course_id" IS NULL;

-- Make course_id NOT NULL now that all existing rows are backfilled
ALTER TABLE "wamir_classes" ALTER COLUMN "course_id" SET NOT NULL;

-- CreateIndex
CREATE INDEX "wamir_classes_organization_id_course_id_idx" ON "wamir_classes"("organization_id", "course_id");

-- AddForeignKey
ALTER TABLE "wamir_classes" ADD CONSTRAINT "wamir_classes_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "wamir_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
