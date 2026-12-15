# AGENTS.md — Regras de Arquitectura, Escopo e Desenvolvimento

Este ficheiro define as directrizes obrigatórias para qualquer programador ou agente de IA que trabalhe neste repositório. **Nenhuma regra aqui descrita pode ser ignorada.**

---

## 1. Regra de Ouro: Fidelidade Estrita ao Escopo e Stack
* **NÃO** adicionar bibliotecas, frameworks ou serviços fora da stack aprovada (`React + TypeScript + Tailwind CSS`, `NestJS + TypeScript`, `PostgreSQL + Prisma`, `S3 Storage`).
* **NÃO** introduzir Kafka, RabbitMQ, Redis complexo, microsserviços ou GraphQL. Tarefas agendadas usam `@nestjs/schedule` e processamento é síncrono/assíncrono simples dentro do NestJS.
* **NÃO** inventar funcionalidades fora do `PRD.md`. Exemplo: a **Wamir International School** foca em inscrições (250 MT + BI/Cédula + Foto), propinas, caixa diário e relatórios financeiros — não construir um sistema de notas académicas ou pautas escolares a menos que seja explicitamente solicitado no futuro.

---

## 2. Isolamento Multi-Instituição (Segurança Crítica)
O sistema gere duas entidades distintas (**Wamir International School** e **Rei Segurança**). O vazamento de dados entre instituições é considerado uma falha crítica.

1. **Toda consulta ao PostgreSQL via Prisma DEVE filtrar por `organizationId`:**
   * Nunca executar `prisma.reiEmployee.findMany()` sem `where: { organizationId }`.
   * Utilizar um Decorator/Middleware no NestJS que extrai o `organizationId` validado do utilizador autenticado e o injecta nos Services.
2. **Validação de Acesso Holding:**
   * Apenas utilizadores com `isHoldingAdmin === true` (Director Executivo) podem enviar o header `X-Organization-ID` para alternar entre organizações. Para todos os outros utilizadores, o `organizationId` é fixado pelo token da sessão.
3. **Separação de Módulos:**
   * Código da escola reside exclusivamente em `backend/src/modules/wamir` e `frontend/src/modules/wamir`.
   * Código da segurança privada reside exclusivamente em `backend/src/modules/rei-seguranca` e `frontend/src/modules/rei-seguranca`.

---

## 3. Regras de Negócio Obrigatórias

### 3.1 Wamir International School
* **Inscrição:** Não permitir concluir a inscrição de um aluno sem o upload validado de: (1) Cópia de BI ou Cédula e (2) Foto tipo passe.
* **Taxa de Inscrição:** O valor padrão da inscrição é `250.00` (MT) e deve gerar automaticamente um lançamento de entrada e um recibo PDF numerado.
* **Controlo de Caixa:** Nenhuma entrada ou saída manual pode ser registada se não houver um **Caixa Diário aberto** (`status === 'OPEN'`) para o dia/operador.
* **Separação Curso vs Turma:** Manter `WamirCourse` e `WamirClass` como entidades distintas, geridas na aba dedicada `Cursos & Turmas`.
* **Propinas & Operação Escolar:** Suportar bolsas/descontos percentuais, multas por atraso, pagamentos parciais com referência/comprovativo, documentos oficiais PDF (Cartão, Declarações, Certificado) e operação escolar (Assiduidade, Formadores e Inventário ligado à Tesouraria).

### 3.2 Rei Segurança
* **Código Único de Funcionário:** Todo funcionário cadastrado deve receber um código único imutável (ex.: `RS-0001`).
* **Hierarquia de Interligação:**
  * Um `Contrato` pertence a um `Cliente`.
  * Um `Posto de Segurança` pertence a um `Contrato`.
  * `Vigilantes` e um `Supervisor` são atribuídos a um `Posto de Segurança`.
* **Rentabilidade por Contrato:** O cálculo de rentabilidade de um contrato deve cruzar a receita facturada do contrato com os custos directos dos funcionários alocados aos postos daquele contrato.
* **Faseamento de Acesso:** Implementar a estrutura de permissões por `role_code` e `branch_id` (Delegação), mas na configuração inicial de seed/produção activar apenas os perfis da Direcção Executiva e utilizadores expressamente autorizados.

---

## 4. Padrões de Código e Qualidade

### 4.1 Backend (NestJS + Prisma)
* **Validação de Entrada:** Todos os DTOs devem usar `class-validator` e `class-transformer` com mensagens de erro em **Português**.
* **Valores Monetários:** Usar sempre `Prisma.Decimal` no backend e `DECIMAL(15,2)` na base de dados. Nunca usar `number` (float) para cálculos financeiros ou salariais no servidor.
* **Auditoria Automática:** Operações de `POST`, `PATCH/PUT` e `DELETE` nos módulos financeiros, salariais, contratos, propinas e RH devem gravar registo na tabela `audit_logs` contendo `userId`, `organizationId`, `action`, `oldValues` e `newValues`.
* **2FA:** Endpoints de login devem verificar se `twoFactorEnabled` é verdadeiro e exigir validação do código TOTP antes de emitir o token de acesso definitivo.

### 4.2 Frontend (React + TypeScript + Tailwind)
* **Proibido `any`:** O uso de `any` em TypeScript é proibido. Definir interfaces claras para todas as respostas da API.
* **Aderência ao Design System & Light Mode Obrigatório:**
  * Proibido dark mode (incluindo na página de Login). Usar as cores oficiais das empresas: **Wamir** (`#1A2942` + `#B59449`) e **Rei Segurança** (`#1580C7` + `#0B5E7D`), com os respectivos logótipos oficiais em `/logos/`, combinados com a paleta neutra de `DESIGN_SYSTEM.md`.
  * Não criar ficheiros CSS avulsos; usar classes utilitárias do Tailwind CSS.
* **Sem Duplicações de UI & Layout (`AppShell`):**
  * A área de conteúdo deve ocupar toda a largura disponível (`w-full`, sem `max-w-7xl mx-auto`), alinhada com o header.
  * A barra lateral desktop deve suportar recolha (`w-64` expandida / `w-14` recolhida) com botão de alternância e ícones exclusivamente em SVG (`Lucide React` + emblema SVG).
  * O `AppShell` renderiza o único `<h1>{pageTitle}</h1>`; páginas internas não devem repetir `<h2>` redundantes nem o nome da empresa. Modais devem usar `createPortal(..., document.body)`. Colunas de códigos em tabelas devem usar `whitespace-nowrap`. Reutilizar `uploadStorageFile` (`lib/api.ts`), `formatMonthLabel`/`getInitials` (`utils/formatters.ts`) e `wamir.utils.ts`.
* **Dashboards em Tempo Real & RBAC Estrito:**
  * Nunca usar sparklines ou métricas estáticas/inventadas nos dashboards; consumir os endpoints `/wamir/dashboard` e `/rei/dashboard` com `refetchInterval`.
  * Filtrar menus, indicadores financeiros e botões de acção via `frontend/src/lib/rbac.ts` em paridade com `@Roles` e lock de `branchId` (`DELEGACAO`) no backend.
* **Localização (PT-MZ):**
  * Toda a interface, mensagens de validação, cabeçalhos de PDF e colunas de Excel devem estar em **Português**.
  * Formatar valores monetários com a função utilitária `formatCurrencyMT(value)` -> `"1.500,00 MT"`.
  * Formatar datas com `formatDateMZ(date)` -> `"DD/MM/AAAA"`.

---

## 5. Checklist Antes de Concluir Qualquer Tarefa
1. O isolamento por `organizationId` está garantido em todas as queries novas?
2. Os logs de auditoria estão a registar alterações críticas?
3. Os relatórios afectados suportam exportação em **PDF** e **Excel**?
4. A interface funciona sem quebra de layout em ecrã desktop (`1280px`) e mobile (`375px`)?