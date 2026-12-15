-- AlterTable user_organization_roles
ALTER TABLE "user_organization_roles" ADD COLUMN IF NOT EXISTS "permissions" JSONB;

-- CreateTable system_error_logs
CREATE TABLE IF NOT EXISTS "system_error_logs" (
  "id" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "organization_code" "OrganizationCode",
  "user_email" TEXT,
  "method" TEXT,
  "path" TEXT,
  "status_code" INTEGER,
  "message" TEXT NOT NULL,
  "stack_trace" TEXT,
  "resolved" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "system_error_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "system_error_logs_resolved_created_at_idx"
  ON "system_error_logs"("resolved", "created_at");

CREATE INDEX IF NOT EXISTS "system_error_logs_organization_code_created_at_idx"
  ON "system_error_logs"("organization_code", "created_at");
