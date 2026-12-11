-- CreateEnum
CREATE TYPE "OrganizationCode" AS ENUM ('WAMIR', 'REI_SEGURANCA');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'DELETE');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('CONTRACT_EXPIRY', 'BI_EXPIRY', 'TUITION_OVERDUE', 'DOC_EXPIRY');

-- CreateEnum
CREATE TYPE "WamirDocumentType" AS ENUM ('BI', 'CEDULA');

-- CreateEnum
CREATE TYPE "WamirStudentStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "WamirTuitionStatus" AS ENUM ('PAID', 'PENDING', 'OVERDUE', 'EXEMPT');

-- CreateEnum
CREATE TYPE "WamirCashRegisterStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "WamirTransactionType" AS ENUM ('INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "WamirTransactionCategory" AS ENUM ('INSCRICAO', 'PROPINA', 'MATERIAL', 'OUTROS');

-- CreateEnum
CREATE TYPE "ReiEmployeeRoleHierarchy" AS ENUM ('VIGILANTE', 'CHEFE_POSTO', 'SUPERVISOR', 'ADMIN', 'DIRECCAO');

-- CreateEnum
CREATE TYPE "ReiEmployeeStatus" AS ENUM ('ACTIVO', 'FERIAS', 'SUSPENSO', 'INACTIVO');

-- CreateEnum
CREATE TYPE "ReiSecurityType" AS ENUM ('ARMADA', 'NAO_ARMADA', 'MISTA');

-- CreateEnum
CREATE TYPE "ReiContractStatus" AS ENUM ('ACTIVO', 'EM_RENOVACAO', 'ENCERRADO');

-- CreateEnum
CREATE TYPE "ReiPostOperationalStatus" AS ENUM ('ACTIVO', 'INACTIVO', 'SUSPENSO');

-- CreateEnum
CREATE TYPE "ReiShift" AS ENUM ('DIURNO', 'NOCTURNO');

-- CreateEnum
CREATE TYPE "ReiAttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'SUBSTITUTED');

-- CreateEnum
CREATE TYPE "ReiFinanceType" AS ENUM ('REVENUE', 'EXPENSE');

-- CreateEnum
CREATE TYPE "ReiFinanceStatus" AS ENUM ('PAID', 'PENDING', 'OVERDUE');

-- CreateEnum
CREATE TYPE "ReiPayrollStatus" AS ENUM ('PROCESSED', 'PENDING', 'PAID');

-- CreateEnum
CREATE TYPE "ReiTenderPlatform" AS ENUM ('UFSA', 'FORA_UFSA');

-- CreateEnum
CREATE TYPE "ReiTenderStatus" AS ENUM ('EM_PREPARACAO', 'SUBMETIDO', 'EM_AVALIACAO', 'GANHO', 'PERDIDO');

-- CreateEnum
CREATE TYPE "ReiAssetCategory" AS ENUM ('VIATURA', 'UNIFORME', 'EQUIPAMENTO');

-- CreateEnum
CREATE TYPE "ReiAssetCondition" AS ENUM ('BOM', 'RAZOAVEL', 'DANIFICADO', 'MANUTENCAO');

-- CreateEnum
CREATE TYPE "ReiIncidentSeverity" AS ENUM ('BAIXA', 'MEDIA', 'ALTA', 'CRITICA');

-- CreateTable
CREATE TABLE "organizations" (
    "id" TEXT NOT NULL,
    "code" "OrganizationCode" NOT NULL,
    "name" TEXT NOT NULL,
    "nuit" TEXT,
    "logo_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "two_factor_secret" TEXT,
    "two_factor_enabled" BOOLEAN NOT NULL DEFAULT false,
    "is_holding_admin" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_organization_roles" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "role_code" TEXT NOT NULL,
    "branch_id" TEXT,

    CONSTRAINT "user_organization_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "entity_name" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "old_values" JSONB,
    "new_values" JSONB,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "type" "AlertType" NOT NULL,
    "reference_id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "due_date" TIMESTAMP(3) NOT NULL,
    "is_resolved" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wamir_classes" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "academic_year" INTEGER NOT NULL,
    "monthly_tuition_fee" DECIMAL(15,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wamir_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wamir_students" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "student_code" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "birth_date" TIMESTAMP(3) NOT NULL,
    "id_document_type" "WamirDocumentType" NOT NULL,
    "id_document_number" TEXT NOT NULL,
    "id_document_url" TEXT NOT NULL,
    "photo_url" TEXT NOT NULL,
    "guardian_name" TEXT NOT NULL,
    "guardian_phone" TEXT NOT NULL,
    "guardian_email" TEXT,
    "class_id" TEXT NOT NULL,
    "enrollment_fee_paid" BOOLEAN NOT NULL DEFAULT false,
    "status" "WamirStudentStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wamir_students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wamir_tuitions" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "reference_month" TEXT NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "due_date" TIMESTAMP(3) NOT NULL,
    "paid_date" TIMESTAMP(3),
    "status" "WamirTuitionStatus" NOT NULL DEFAULT 'PENDING',
    "invoice_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wamir_tuitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wamir_cash_registers" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "opened_by" TEXT NOT NULL,
    "closed_by" TEXT,
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),
    "opening_balance" DECIMAL(15,2) NOT NULL,
    "closing_balance" DECIMAL(15,2),
    "status" "WamirCashRegisterStatus" NOT NULL DEFAULT 'OPEN',

    CONSTRAINT "wamir_cash_registers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wamir_transactions" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "cash_register_id" TEXT NOT NULL,
    "student_id" TEXT,
    "type" "WamirTransactionType" NOT NULL,
    "category" "WamirTransactionCategory" NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "payment_method" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "receipt_number" TEXT NOT NULL,
    "pdf_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wamir_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_branches" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_employees" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "employee_code" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "photo_url" TEXT,
    "bi_number" TEXT NOT NULL,
    "bi_expiry_date" TIMESTAMP(3) NOT NULL,
    "nuit" TEXT,
    "phone" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "role_hierarchy" "ReiEmployeeRoleHierarchy" NOT NULL,
    "base_salary" DECIMAL(15,2) NOT NULL,
    "branch_id" TEXT NOT NULL,
    "contract_start" TIMESTAMP(3) NOT NULL,
    "contract_end" TIMESTAMP(3),
    "contract_doc_url" TEXT,
    "status" "ReiEmployeeStatus" NOT NULL DEFAULT 'ACTIVO',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_clients" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nuit" TEXT NOT NULL,
    "contact_person" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "address" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_contracts" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "reference_code" TEXT NOT NULL,
    "monthly_value" DECIMAL(15,2) NOT NULL,
    "global_value" DECIMAL(15,2) NOT NULL,
    "posts_count" INTEGER NOT NULL,
    "guards_count" INTEGER NOT NULL,
    "security_type" "ReiSecurityType" NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "status" "ReiContractStatus" NOT NULL DEFAULT 'ACTIVO',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_security_posts" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location_address" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "required_guards" INTEGER NOT NULL,
    "shifts_config" JSONB NOT NULL,
    "is_armed" BOOLEAN NOT NULL DEFAULT false,
    "supervisor_id" TEXT,
    "operational_status" "ReiPostOperationalStatus" NOT NULL DEFAULT 'ACTIVO',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_security_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_schedules_attendance" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "post_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "shift" "ReiShift" NOT NULL,
    "status" "ReiAttendanceStatus" NOT NULL,
    "substitute_employee_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_schedules_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_supervision_visits" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "post_id" TEXT NOT NULL,
    "supervisor_id" TEXT NOT NULL,
    "visit_date" TIMESTAMP(3) NOT NULL,
    "notes" TEXT NOT NULL,
    "photos_urls" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_supervision_visits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_invoices_finance" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "contract_id" TEXT,
    "branch_id" TEXT,
    "type" "ReiFinanceType" NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(15,2) NOT NULL,
    "vat_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "due_date" TIMESTAMP(3) NOT NULL,
    "paid_date" TIMESTAMP(3),
    "status" "ReiFinanceStatus" NOT NULL DEFAULT 'PENDING',
    "invoice_number" TEXT NOT NULL,
    "pdf_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_invoices_finance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_payrolls" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "reference_month" TEXT NOT NULL,
    "base_salary" DECIMAL(15,2) NOT NULL,
    "deductions" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "bonuses" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "net_salary" DECIMAL(15,2) NOT NULL,
    "status" "ReiPayrollStatus" NOT NULL DEFAULT 'PENDING',
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_payrolls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_tenders" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "entity_name" TEXT NOT NULL,
    "platform" "ReiTenderPlatform" NOT NULL,
    "submission_deadline" TIMESTAMP(3) NOT NULL,
    "estimated_value" DECIMAL(15,2) NOT NULL,
    "status" "ReiTenderStatus" NOT NULL DEFAULT 'EM_PREPARACAO',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_tenders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_assets" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "category" "ReiAssetCategory" NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "assigned_employee_id" TEXT,
    "assigned_post_id" TEXT,
    "branch_id" TEXT NOT NULL,
    "condition" "ReiAssetCondition" NOT NULL DEFAULT 'BOM',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_incidents" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "post_id" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "ReiIncidentSeverity" NOT NULL,
    "corrective_actions" TEXT NOT NULL,
    "reported_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_trainings" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "course_name" TEXT NOT NULL,
    "completion_date" TIMESTAMP(3) NOT NULL,
    "grade" TEXT,
    "certificate_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_trainings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rei_company_documents" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "expiry_date" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rei_company_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_code_key" ON "organizations"("code");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "user_organization_roles_organization_id_idx" ON "user_organization_roles"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_organization_roles_user_id_organization_id_role_code_key" ON "user_organization_roles"("user_id", "organization_id", "role_code");

-- CreateIndex
CREATE INDEX "audit_logs_organization_id_created_at_idx" ON "audit_logs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_name_entity_id_idx" ON "audit_logs"("entity_name", "entity_id");

-- CreateIndex
CREATE INDEX "alerts_organization_id_is_resolved_idx" ON "alerts"("organization_id", "is_resolved");

-- CreateIndex
CREATE INDEX "wamir_classes_organization_id_idx" ON "wamir_classes"("organization_id");

-- CreateIndex
CREATE INDEX "wamir_students_organization_id_idx" ON "wamir_students"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "wamir_students_organization_id_student_code_key" ON "wamir_students"("organization_id", "student_code");

-- CreateIndex
CREATE INDEX "wamir_tuitions_organization_id_status_idx" ON "wamir_tuitions"("organization_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "wamir_tuitions_organization_id_student_id_reference_month_key" ON "wamir_tuitions"("organization_id", "student_id", "reference_month");

-- CreateIndex
CREATE INDEX "wamir_cash_registers_organization_id_status_idx" ON "wamir_cash_registers"("organization_id", "status");

-- CreateIndex
CREATE INDEX "wamir_transactions_organization_id_created_at_idx" ON "wamir_transactions"("organization_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "wamir_transactions_organization_id_receipt_number_key" ON "wamir_transactions"("organization_id", "receipt_number");

-- CreateIndex
CREATE INDEX "rei_branches_organization_id_idx" ON "rei_branches"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "rei_employees_employee_code_key" ON "rei_employees"("employee_code");

-- CreateIndex
CREATE INDEX "rei_employees_organization_id_status_idx" ON "rei_employees"("organization_id", "status");

-- CreateIndex
CREATE INDEX "rei_employees_organization_id_branch_id_idx" ON "rei_employees"("organization_id", "branch_id");

-- CreateIndex
CREATE INDEX "rei_clients_organization_id_idx" ON "rei_clients"("organization_id");

-- CreateIndex
CREATE INDEX "rei_contracts_organization_id_status_idx" ON "rei_contracts"("organization_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "rei_contracts_organization_id_reference_code_key" ON "rei_contracts"("organization_id", "reference_code");

-- CreateIndex
CREATE INDEX "rei_security_posts_organization_id_operational_status_idx" ON "rei_security_posts"("organization_id", "operational_status");

-- CreateIndex
CREATE INDEX "rei_security_posts_organization_id_contract_id_idx" ON "rei_security_posts"("organization_id", "contract_id");

-- CreateIndex
CREATE INDEX "rei_schedules_attendance_organization_id_date_idx" ON "rei_schedules_attendance"("organization_id", "date");

-- CreateIndex
CREATE INDEX "rei_schedules_attendance_organization_id_post_id_idx" ON "rei_schedules_attendance"("organization_id", "post_id");

-- CreateIndex
CREATE INDEX "rei_supervision_visits_organization_id_visit_date_idx" ON "rei_supervision_visits"("organization_id", "visit_date");

-- CreateIndex
CREATE INDEX "rei_invoices_finance_organization_id_type_status_idx" ON "rei_invoices_finance"("organization_id", "type", "status");

-- CreateIndex
CREATE UNIQUE INDEX "rei_invoices_finance_organization_id_invoice_number_key" ON "rei_invoices_finance"("organization_id", "invoice_number");

-- CreateIndex
CREATE INDEX "rei_payrolls_organization_id_reference_month_idx" ON "rei_payrolls"("organization_id", "reference_month");

-- CreateIndex
CREATE UNIQUE INDEX "rei_payrolls_organization_id_employee_id_reference_month_key" ON "rei_payrolls"("organization_id", "employee_id", "reference_month");

-- CreateIndex
CREATE INDEX "rei_tenders_organization_id_status_idx" ON "rei_tenders"("organization_id", "status");

-- CreateIndex
CREATE INDEX "rei_assets_organization_id_category_idx" ON "rei_assets"("organization_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "rei_assets_organization_id_code_key" ON "rei_assets"("organization_id", "code");

-- CreateIndex
CREATE INDEX "rei_incidents_organization_id_occurred_at_idx" ON "rei_incidents"("organization_id", "occurred_at");

-- CreateIndex
CREATE INDEX "rei_trainings_organization_id_employee_id_idx" ON "rei_trainings"("organization_id", "employee_id");

-- CreateIndex
CREATE INDEX "rei_company_documents_organization_id_expiry_date_idx" ON "rei_company_documents"("organization_id", "expiry_date");

-- AddForeignKey
ALTER TABLE "user_organization_roles" ADD CONSTRAINT "user_organization_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_organization_roles" ADD CONSTRAINT "user_organization_roles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wamir_classes" ADD CONSTRAINT "wamir_classes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wamir_students" ADD CONSTRAINT "wamir_students_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wamir_students" ADD CONSTRAINT "wamir_students_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "wamir_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wamir_tuitions" ADD CONSTRAINT "wamir_tuitions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wamir_tuitions" ADD CONSTRAINT "wamir_tuitions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "wamir_students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wamir_cash_registers" ADD CONSTRAINT "wamir_cash_registers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wamir_transactions" ADD CONSTRAINT "wamir_transactions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wamir_transactions" ADD CONSTRAINT "wamir_transactions_cash_register_id_fkey" FOREIGN KEY ("cash_register_id") REFERENCES "wamir_cash_registers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wamir_transactions" ADD CONSTRAINT "wamir_transactions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "wamir_students"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_branches" ADD CONSTRAINT "rei_branches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_employees" ADD CONSTRAINT "rei_employees_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_employees" ADD CONSTRAINT "rei_employees_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "rei_branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_clients" ADD CONSTRAINT "rei_clients_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_contracts" ADD CONSTRAINT "rei_contracts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_contracts" ADD CONSTRAINT "rei_contracts_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "rei_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_security_posts" ADD CONSTRAINT "rei_security_posts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_security_posts" ADD CONSTRAINT "rei_security_posts_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "rei_contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_security_posts" ADD CONSTRAINT "rei_security_posts_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "rei_branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_security_posts" ADD CONSTRAINT "rei_security_posts_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "rei_employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_schedules_attendance" ADD CONSTRAINT "rei_schedules_attendance_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_schedules_attendance" ADD CONSTRAINT "rei_schedules_attendance_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "rei_security_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_schedules_attendance" ADD CONSTRAINT "rei_schedules_attendance_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "rei_employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_schedules_attendance" ADD CONSTRAINT "rei_schedules_attendance_substitute_employee_id_fkey" FOREIGN KEY ("substitute_employee_id") REFERENCES "rei_employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_supervision_visits" ADD CONSTRAINT "rei_supervision_visits_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_supervision_visits" ADD CONSTRAINT "rei_supervision_visits_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "rei_security_posts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_supervision_visits" ADD CONSTRAINT "rei_supervision_visits_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "rei_employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_invoices_finance" ADD CONSTRAINT "rei_invoices_finance_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_invoices_finance" ADD CONSTRAINT "rei_invoices_finance_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "rei_contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_invoices_finance" ADD CONSTRAINT "rei_invoices_finance_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "rei_branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_payrolls" ADD CONSTRAINT "rei_payrolls_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_payrolls" ADD CONSTRAINT "rei_payrolls_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "rei_employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_tenders" ADD CONSTRAINT "rei_tenders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_assets" ADD CONSTRAINT "rei_assets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_assets" ADD CONSTRAINT "rei_assets_assigned_employee_id_fkey" FOREIGN KEY ("assigned_employee_id") REFERENCES "rei_employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_assets" ADD CONSTRAINT "rei_assets_assigned_post_id_fkey" FOREIGN KEY ("assigned_post_id") REFERENCES "rei_security_posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_assets" ADD CONSTRAINT "rei_assets_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "rei_branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_incidents" ADD CONSTRAINT "rei_incidents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_incidents" ADD CONSTRAINT "rei_incidents_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "rei_security_posts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_trainings" ADD CONSTRAINT "rei_trainings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_trainings" ADD CONSTRAINT "rei_trainings_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "rei_employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rei_company_documents" ADD CONSTRAINT "rei_company_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
