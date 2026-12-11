# Product Requirements Document (PRD)
**Sistema Integrado de Gestão Multi-Instituição (Holding)**  
**Entidades:** Wamir International School & Rei Segurança  
**Idioma:** Português (PT-MZ) | **Moeda:** Metical (MT)

---

## 1. Visão Geral do Produto
Plataforma Web responsiva centralizada para a gestão administrativa, operacional e financeira de duas instituições distintas pertencentes ao mesmo grupo empresarial:
1. **Wamir International School:** Instituição de ensino (foco na gestão financeira, inscrições e controlo de propinas).
2. **Rei Segurança:** Empresa de segurança privada (foco na gestão operacional de postos/vigilantes, recursos humanos, contratos, concursos públicos e controlo financeiro).

### 1.1 Objectivo Principal
Permitir que cada instituição opere de forma completamente isolada no seu dia-a-dia, enquanto a **Direcção Executiva (Holding)** dispõe de uma visão unificada, controlo de permissões granular e capacidade de alternar entre as duas instituições num único acesso.

---

## 2. Perfis de Utilizadores e Controlo de Acesso

### 2.1 Nível Global (Holding)
* **Director Executivo (Super Admin):** Acesso global irrestrito a ambas as instituições (consulta, gestão, aprovação, auditoria e dashboards consolidados ou individuais).

### 2.2 Wamir International School
* **Admin (Escola):** Gestão completa das configurações escolares, turmas, alunos, utilizadores da escola e relatórios.
* **Director (Escola):** Consulta de indicadores financeiros, aprovação de isenções/ajustes e acesso a todos os relatórios.
* **Tesouraria:** Abertura/fecho de caixa diário, registo de inscrições, cobrança de propinas, registo de entradas/saídas e emissão de recibos/facturas.

### 2.3 Rei Segurança (Hierarquia Organizacional)
1. **Director Executivo**
2. **Direcção Administrativa**
3. **Direcção Financeira**
4. **Direcção Operacional**
5. **Direcção Comercial**
6. **Delegações Provinciais** *(Fase 2)*
7. **Supervisores** *(Fase 2 - acesso individual)*
8. **Chefes de Posto** *(Cadastro/Hierarquia)*
9. **Vigilantes** *(Cadastro/Hierarquia)*

* **Regra de Fases de Acesso (Rei Segurança):**
  * **Fase 1 (MVP):** Acesso restrito ao Director Executivo e utilizadores expressamente autorizados pela Direcção.
  * **Fase 2 (Expansão):** A estrutura de permissões e base de dados já suporta a liberação de acesso individual para delegações provinciais, departamentos e supervisores em campo.

---

## 3. Requisitos Funcionais — Módulo 1: Wamir International School

### 3.1 Gestão de Alunos e Inscrições
* Cadastro completo do aluno e dados do encarregado de educação.
* Associação do aluno a uma turma e ano lectivo.
* **Documentos Obrigatórios no Acto da Inscrição (Upload):**
  * Cópia de BI ou Cédula Pessoal.
  * 1 Fotografia tipo passe.
* **Taxa de Inscrição:** Geração automática de cobrança fixa no valor de **250,00 MT** no acto da inscrição, gerando recibo após pagamento.

### 3.2 Gestão de Propinas
* Controlo mensal de propinas por aluno e por turma.
* Estados de pagamento: *Pago*, *Pendente*, *Em Atraso*, *Isento*.
* **Alertas Automáticos:** Sinalização visual e notificações internas para propinas vencidas/em atraso.
* **Histórico:** Consulta rápida do extracto financeiro completo por aluno ou por encarregado de educação.

### 3.3 Controlo de Caixa e Movimentos Financeiros
* **Caixa Diário:** Processo obrigatório de **Abertura de Caixa** (com saldo inicial) e **Fecho de Caixa** (conferência de valores entrados, saídos e saldo final).
* Registo automático de entradas (inscrições, propinas) e registo manual categorizado de saídas/despesas escolares.
* **Documentos Fiscais/Comerciais:** Geração automática de **Recibos** e **Facturas** em formato **PDF** com numeração sequencial.

### 3.4 Relatórios (Wamir)
* Geração e exportação em **PDF** e **Excel**:
  * Relatório diário de caixa;
  * Relatório mensal de receitas, despesas e inadimplência;
  * Relatório anual consolidado;
  * Relatório por categoria financeira e por turma.

---

## 4. Requisitos Funcionais — Módulo 2: Rei Segurança

### 4.1 Dashboard Executivo
Painel inicial com indicadores em tempo real:
* **Efectivo e Estrutura:** Total de vigilantes, total de funcionários, total de clientes, contratos activos, postos de segurança activos e número de delegações.
* **Financeiro:** Receitas mensais, despesas mensais, lucro ou prejuízo líquido, dívidas de clientes e salários pendentes.
* **Alertas e Operação:** Ocorrências registadas no mês, concursos em preparação e contratos próximos do vencimento.

### 4.2 Gestão de Recursos Humanos (RH)
* Cadastro completo de vigilantes, supervisores, chefes de posto e pessoal administrativo.
* **Campos Obrigatórios:** Código único do funcionário (gerado automaticamente ou padronizado), nome completo, fotografia, número de BI e data de validade, NUIT, contactos, endereço, função, salário base, delegação, dados do contrato de trabalho, histórico de formação e estado profissional (*Activo*, *Férias*, *Suspenso*, *Inactivo*).
* **Alerta Automático:** Notificação preventiva antes da expiração do BI ou do contrato de trabalho.

### 4.3 Gestão Operacional
* Cadastro de **Postos de Segurança**: cliente associado, localização exacta, província e distrito, número de vigilantes necessários, turnos (diurno/nocturno/rotativo), modalidade (*Armada* ou *Não Armada*), supervisor responsável e estado operacional.
* **Escalas e Turnos:** Alocação de vigilantes aos postos e definição de turnos.
* **Presenças e Substituições:** Registo diário de assiduidade, faltas e cobertura por vigilantes substitutos.

### 4.4 Gestão de Supervisão
* Registo de visitas de fiscalização aos postos pelos supervisores.
* Anexo de **fotografias** (evidências da visita/posto) e preenchimento de relatório de conformidade.

### 4.5 Gestão de Clientes e Contratos
* **Clientes:** Ficha individual com nome da instituição, NUIT, contactos e endereço.
* **Contratos:** Referência do contrato, cliente, valor mensal, valor global, número de postos contratados, número de vigilantes, modalidade de segurança, data de início, data de término e estado (*Activo*, *Em Renovação*, *Encerrado*).
* **Interligação:** Cada contrato deve estar directamente vinculado aos seus respectivos postos de segurança.
* **Alertas:** Aviso automático de contratos próximos do vencimento (ex.: 60, 30 e 15 dias antes).

### 4.6 Gestão Financeira
* Controlo de receitas, despesas operacionais, facturação a clientes e registo de pagamentos recebidos.
* Controlo de **dívidas de clientes** (contas a receber em atraso).
* Cálculo e registo de **IVA**.
* **Fluxo de Caixa** consolidado e por delegação.
* **Rentabilidade por Contrato:** Comparação directa entre o valor facturado no contrato e os custos directos alocados (salários dos vigilantes do posto, equipamentos, etc.).

### 4.7 Gestão de Salários
* Processamento salarial mensal integrado com o módulo de RH e presenças operacionais (descontos por faltas injustificadas, bónus/horas extras).
* Controlo de estado de pagamento (*Processado*, *Pendente*, *Pago*) e emissão de folhas/recibos de vencimento.

### 4.8 Gestão de Concursos
* Acompanhamento de processos de licitação e propostas comerciais:
  * Concursos via **UFSA** (Unidade Funcional de Supervisão das Aquisições);
  * Concursos fora da UFSA (sector privado e outras entidades).
* Estados: *Em Preparação*, *Submetido*, *Em Avaliação*, *Ganho*, *Perdido*.

### 4.9 Gestão de Património
* Inventário e atribuição de bens da empresa:
  * **Viaturas** (matrícula, estado, afectação/delegação);
  * **Uniformes** (entregas vinculadas à ficha do vigilante);
  * **Equipamentos** (rádios, armamento, lanternas, etc., vinculados ao posto ou funcionário).

### 4.10 Gestão de Ocorrências
* Registo detalhado de incidentes nos postos: furtos, danos materiais, falhas operacionais ou outros eventos.
* Campos: posto, data/hora, vigilante(s) no turno, descrição, gravidade e **medidas correctivas** aplicadas.

### 4.11 Formação
* Registo de cursos internos/externos, datas de realização, avaliações e emissão/arquivo de **certificados** vinculados à ficha do funcionário.

### 4.12 Gestão Documental
* Arquivo digital centralizado da empresa (alvarás, licenças, certidões de quitação, documentos fiscais e contratos digitalizados) com controlo de datas de validade.

### 4.13 Gestão de Delegações
* Cadastro das delegações provinciais, permitindo filtrar indicadores operacionais, efectivos, postos e fluxo financeiro por província.

### 4.14 Relatórios e Estatísticas (Rei Segurança)
* Geração mensal e sob demanda em **PDF** e **Excel** abrangendo: mapa salarial, rentabilidade por contrato, efectivos por província, ocorrências, dívidas de clientes e fluxo de caixa.

---

## 5. Requisitos Não-Funcionais e Regras Transversais
* **Segurança e Autenticação:** Login com palavra-passe forte + **Autenticação de Dois Factores (2FA)** obrigatória para perfis administrativos e financeiros.
* **Auditoria (Histórico de Alterações):** Toda criação, edição ou eliminação de registos críticos (financeiro, salários, contratos, propinas, efectivos) deve gravar automaticamente quem fez, quando fez, e os valores antes/depois.
* **Isolamento de Dados:** Garantia estrita de que utilizadores da Wamir não acedam a dados da Rei Segurança e vice-versa.
* **Disponibilidade e Backups:** Cópias de segurança automáticas diárias da base de dados e dos ficheiros anexados.
* **Responsividade:** Interface adaptada para Desktop (escritório/tesouraria), Tablet e Telemóvel (supervisores em campo).