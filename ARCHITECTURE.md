# Documentação de Arquitectura Técnica
**Sistema:** Plataforma Web Multi-Instituição (Wamir International School & Rei Segurança)

---

## 1. Visão Geral da Arquitectura
O sistema adopta uma arquitectura **Monólito Modular** no backend comunicando via API RESTful com uma **Single Page Application (SPA)** no frontend. Esta abordagem elimina a complexidade operacional de microsserviços, mantém alto desempenho e garante isolamento rigoroso entre os domínios das duas instituições.

### 1.1 Stack Tecnológica Definida
* **Frontend:** React 18+ com TypeScript, Vite, Tailwind CSS, React Query (TanStack Query) e React Hook Form + Zod.
* **Backend:** Node.js (LTS) com NestJS (TypeScript).
* **Base de Dados:** PostgreSQL 16+.
* **ORM:** Prisma ORM.
* **Armazenamento de Ficheiros:** Object Storage compatível com S3 (Cloudflare R2, AWS S3 ou MinIO).
* **Geração de Documentos:**
  * **PDF:** Puppeteer / Playwright (renderização de templates HTML/CSS corporativos para recibos, facturas e relatórios).
  * **Excel:** `exceljs`.
* **Autenticação:** JWT (Access + Refresh Tokens em cookies `HttpOnly`) + TOTP (`otplib` para 2FA).

---

## 2. Estratégia Multi-Instituição (Isolamento de Dados)
Ambas as empresas partilham a mesma infraestrutura, autenticação e motor de auditoria, mas operam sob isolamento lógico estrito garantido a nível de aplicação e base de dados:

1. **Tabela `organizations` (Tenants):**
   * `id`: UUID
   * `code`: `'WAMIR'` | `'REI_SEGURANCA'`
   * `name`: Nome oficial da instituição
   * `nuit`: NUIT da instituição
2. **Isolamento por `organization_id`:**
   * Todas as tabelas de domínio possuem uma chave estrangeira obrigatória `organization_id`.
   * Um **Interceptor/Guard global no NestJS** valida o cabeçalho `X-Organization-ID` em cada pedido HTTP:
     * Se o utilizador pertence apenas à `WAMIR`, o backend força `organization_id = WAMIR` e bloqueia qualquer tentativa de acesso à `REI_SEGURANCA`.
     * Se o utilizador é **Director Executivo (Holding)**, pode alternar o contexto entre `WAMIR`, `REI_SEGURANCA` ou consultar endpoints agregados da Holding.
3. **Separação Modular no Código:**
   * Os módulos de negócio da escola e da empresa de segurança não partilham tabelas de domínio (alunos nunca se misturam com vigilantes), partilhando apenas os módulos transversais (`Core`).

---

## 3. Estrutura de Pastas do Projecto

```text
/
├── backend/ (NestJS)
│   ├── src/
│   │   ├── core/                    # Módulos transversais
│   │   │   ├── auth/                # Login, JWT, 2FA (TOTP)
│   │   │   ├── organizations/       # Gestão multi-instituição e contexto
│   │   │   ├── users-rbac/          # Utilizadores, perfis e permissões
│   │   │   ├── audit/               # Interceptor de logs e histórico
│   │   │   ├── storage/             # Upload/Download S3 (fotos, BI, PDFs)
│   │   │   ├── documents-export/    # Motores PDF e Excel
│   │   │   └── notifications/       # Cron jobs de alertas de vencimento
│   │   ├── modules/
│   │   │   ├── wamir/               # Domínio Wamir International School
│   │   │   │   ├── students/        # Alunos, encarregados, docs inscrição
│   │   │   │   ├── classes/         # Turmas e anos lectivos
│   │   │   │   ├── tuition/         # Propinas e alertas de atraso
│   │   │   │   └── treasury/        # Caixa diário, entradas/saídas, recibos
│   │   │   └── rei-seguranca/       # Domínio Rei Segurança
│   │   │       ├── dashboard/       # Indicadores executivos
│   │   │       ├── hr/              # Funcionários, códigos únicos, validades
│   │   │       ├── operations/      # Postos, escalas, turnos, presenças
│   │   │       ├── supervision/     # Visitas, fiscalização, fotos
│   │   │       ├── crm-contracts/   # Clientes, contratos, alertas prazo
│   │   │       ├── finance/         # Facturação, IVA, dívidas, rentabilidade
│   │   │       ├── payroll/         # Processamento salarial
│   │   │       ├── tenders/         # Concursos (UFSA e externos)
│   │   │       ├── assets/          # Património (viaturas, uniformes, equip.)
│   │   │       ├── incidents/       # Ocorrências e medidas correctivas
│   │   │       ├── training/        # Formação e certificados
│   │   │       ├── archive/         # Gestão documental
│   │   │       └── branches/        # Delegações provinciais
│   └── prisma/
│       └── schema.prisma
│
└── frontend/ (React + TypeScript + Tailwind)
    ├── src/
    │   ├── components/
    │   │   ├── ui/                  # Componentes base do Design System
    │   │   └── layout/              # Sidebar dinâmica, Header, Switcher Holding
    │   ├── modules/
    │   │   ├── auth/                # Login e ecrã de código 2FA
    │   │   ├── wamir/               # Ecrãs da Wamir International School
    │   │   └── rei-seguranca/       # Ecrãs da Rei Segurança
    │   ├── hooks/                   # Hooks de permissão, contexto e API
    │   └── utils/                   # Formatadores (MT, datas PT-MZ, NUIT)
```

---

## 4. Modelagem Principal da Base de Dados (PostgreSQL)

### 4.1 Tabelas Core (Partilhadas)
* `organizations`: `id`, `code`, `name`, `nuit`, `logo_url`, `created_at`
* `users`: `id`, `name`, `email`, `password_hash`, `two_factor_secret`, `two_factor_enabled`, `is_holding_admin`, `active`, `created_at`
* `user_organization_roles`: `id`, `user_id`, `organization_id`, `role_code` (ex.: `DIRECTOR_EXECUTIVO`, `TESOURARIA`, `DIR_OPERACIONAL`), `branch_id` *(nullable, preparado para Fase 2)*
* `audit_logs`: `id`, `organization_id`, `user_id`, `entity_name`, `entity_id`, `action` (`CREATE`, `UPDATE`, `DELETE`), `old_values` (JSONB), `new_values` (JSONB), `ip_address`, `created_at`
* `alerts`: `id`, `organization_id`, `type` (`CONTRACT_EXPIRY`, `BI_EXPIRY`, `TUITION_OVERDUE`, `DOC_EXPIRY`), `reference_id`, `message`, `due_date`, `is_resolved`, `created_at`

### 4.2 Tabelas Domínio — Wamir International School
* `wamir_classes`: `id`, `organization_id`, `name`, `academic_year`, `monthly_tuition_fee` (Decimal)
* `wamir_students`: `id`, `organization_id`, `student_code`, `full_name`, `birth_date`, `id_document_type` (`BI` | `CEDULA`), `id_document_number`, `id_document_url`, `photo_url`, `guardian_name`, `guardian_phone`, `guardian_email`, `class_id`, `enrollment_fee_paid` (Boolean - 250 MT), `status`
* `wamir_tuitions`: `id`, `organization_id`, `student_id`, `reference_month` (YYYY-MM), `amount` (Decimal), `due_date`, `paid_date`, `status` (`PAID`, `PENDING`, `OVERDUE`), `invoice_id`
* `wamir_cash_registers`: `id`, `organization_id`, `opened_by`, `closed_by`, `opened_at`, `closed_at`, `opening_balance` (Decimal), `closing_balance` (Decimal), `status` (`OPEN`, `CLOSED`)
* `wamir_transactions`: `id`, `organization_id`, `cash_register_id`, `student_id` *(nullable)*, `type` (`INCOME`, `EXPENSE`), `category` (`INSCRICAO`, `PROPINA`, `MATERIAL`, `OUTROS`), `amount` (Decimal), `payment_method`, `description`, `receipt_number`, `pdf_url`, `created_at`

### 4.3 Tabelas Domínio — Rei Segurança
* `rei_branches` (Delegações): `id`, `organization_id`, `name`, `province`, `address`, `phone`
* `rei_employees` (Funcionários): `id`, `organization_id`, `employee_code` (Unique), `full_name`, `photo_url`, `bi_number`, `bi_expiry_date`, `nuit`, `phone`, `address`, `role_hierarchy` (`VIGILANTE`, `CHEFE_POSTO`, `SUPERVISOR`, `ADMIN`, etc.), `base_salary` (Decimal), `branch_id`, `contract_start`, `contract_end`, `contract_doc_url`, `status`
* `rei_clients`: `id`, `organization_id`, `name`, `nuit`, `contact_person`, `phone`, `email`, `address`
* `rei_contracts`: `id`, `organization_id`, `client_id`, `reference_code`, `monthly_value` (Decimal), `global_value` (Decimal), `posts_count`, `guards_count`, `security_type` (`ARMADA`, `NAO_ARMADA`, `MISTA`), `start_date`, `end_date`, `status`
* `rei_security_posts` (Postos): `id`, `organization_id`, `contract_id`, `branch_id`, `name`, `location_address`, `province`, `district`, `required_guards`, `shifts_config` (JSONB), `is_armed` (Boolean), `supervisor_id`, `operational_status`
* `rei_schedules_attendance` (Escalas e Presenças): `id`, `organization_id`, `post_id`, `employee_id`, `date`, `shift` (`DIURNO`, `NOCTURNO`), `status` (`PRESENT`, `ABSENT`, `SUBSTITUTED`), `substitute_employee_id` *(nullable)*
* `rei_supervision_visits`: `id`, `organization_id`, `post_id`, `supervisor_id`, `visit_date`, `notes`, `photos_urls` (JSONB)
* `rei_invoices_finance`: `id`, `organization_id`, `contract_id` *(nullable)*, `type` (`REVENUE`, `EXPENSE`), `category`, `amount` (Decimal), `vat_amount` (Decimal - IVA), `due_date`, `paid_date`, `status` (`PAID`, `PENDING`, `OVERDUE`), `invoice_number`, `pdf_url`
* `rei_payrolls` (Salários): `id`, `organization_id`, `employee_id`, `reference_month` (YYYY-MM), `base_salary`, `deductions` (faltas), `bonuses`, `net_salary`, `status` (`PENDING`, `PAID`), `paid_at`
* `rei_tenders` (Concursos): `id`, `organization_id`, `title`, `entity_name`, `platform` (`UFSA`, `FORA_UFSA`), `submission_deadline`, `estimated_value`, `status`
* `rei_assets` (Património): `id`, `organization_id`, `category` (`VIATURA`, `UNIFORME`, `EQUIPAMENTO`), `code`, `description`, `assigned_employee_id` *(nullable)*, `assigned_post_id` *(nullable)*, `branch_id`, `condition`
* `rei_incidents` (Ocorrências): `id`, `organization_id`, `post_id`, `occurred_at`, `description`, `severity`, `corrective_actions`, `reported_by`
* `rei_trainings` (Formação): `id`, `organization_id`, `employee_id`, `course_name`, `completion_date`, `grade`, `certificate_url`
* `rei_company_documents` (Gestão Documental): `id`, `organization_id`, `title`, `category`, `file_url`, `expiry_date`

---

## 5. Automação, Segurança e Backups
* **Jobs Agendados (`@nestjs/schedule`):**
  * Execução diária às `06:00 (CAT)` para verificar:
    1. Propinas vencidas na Wamir (alterar estado para `OVERDUE` e gerar alerta).
    2. Contratos da Rei Segurança a vencer em 60, 30 e 15 dias.
    3. BI e Contratos de Trabalho dos funcionários da Rei Segurança a vencer em 30 dias.
    4. Documentos institucionais próximos do vencimento.
* **Integridade Financeira:** Todos os campos monetários utilizam o tipo `DECIMAL(15,2)` no PostgreSQL (nunca `FLOAT`) para precisão exacta em Meticais (MT).
* **Backups:** Dump automático diário do PostgreSQL (`pg_dump` comprimido) enviado para bucket S3 isolado com retenção mínima de 30 dias.