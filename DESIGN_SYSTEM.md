# Design System & Guia de Interface
**Sistema Integrado de Gestão (Wamir International School & Rei Segurança)**

---

## 1. Princípios Visuais
A interface reflecte **sobriedade corporativa, confiança institucional e clareza operacional**, utilizando estritamente a paleta solicitada pelo cliente (**Azul-Escuro, Branco e Cinzento**), complementada apenas por cores semânticas discretas para estados financeiros e alertas críticos.

* **Densidade de Informação Equilibrada:** Tabelas de dados optimizadas para leitura rápida (propinas, escalas de vigilantes, contratos), com espaçamento limpo para evitar fadiga visual.
* **Mobile-First para Campo:** Embora o uso administrativo seja maioritariamente Desktop, os ecrãs de **Supervisão**, **Ocorrências**, **Presenças** e **Consulta de Caixa** devem funcionar perfeitamente em telemóveis e tablets.

---

## 2. Paleta de Cores (Tokens Tailwind CSS)

### 2.1 Cores Institucionais (Base)
* **Azul-Escuro Primário (Marca, Sidebar, Cabeçalhos e Acções Principais):**
  * `slate-900` / `#0F172A` — Fundo da barra lateral (Sidebar) e cabeçalhos de destaque.
  * `blue-950` / `#172554` — Hover de navegação activa e elementos corporativos profundos.
  * `blue-900` / `#1E3A8A` — Botões primários (`bg-blue-900 hover:bg-blue-950 text-white`).
* **Branco (Superfícies de Leitura e Cartões):**
  * `white` / `#FFFFFF` — Fundo de cartões (cards), tabelas, modais e formulários.
* **Cinzento (Fundos Secundários, Bordas e Tipografia):**
  * `slate-50` / `#F8FAFC` — Fundo principal da área de trabalho (Canvas).
  * `slate-100` / `#F1F5F9` — Cabeçalhos de tabelas e estados hover de linhas.
  * `slate-200` / `#E2E8F0` — Bordas de cartões, divisórias e inputs (`border-slate-200`).
  * `slate-500` / `#64748B` — Textos secundários, legendas e rótulos.
  * `slate-800` / `#1E293B` — Texto principal de alta legibilidade.

### 2.2 Cores Semânticas (Apenas para Badges e Alertas)
* **Sucesso / Pago / Activo:** `bg-emerald-50 text-emerald-700 border-emerald-200`
* **Aviso / Próximo do Vencimento / Pendente:** `bg-amber-50 text-amber-700 border-amber-200`
* **Erro / Em Atraso / Dívida / Crítico:** `bg-red-50 text-red-700 border-red-200`

---

## 3. Tipografia e Formatação Local (PT-MZ)
* **Fonte Principal:** `Inter` (sans-serif) para máxima legibilidade em ecrãs e relatórios.
* **Números e Valores Monetários:** Utilizar `tabular-nums` (`font-variant-numeric: tabular-nums`) em todas as colunas financeiras e KPIs para alinhamento vertical perfeito.
* **Padrões de Exibição:**
  * **Moeda:** `12.500,00 MT` (separador de milhares com ponto, decimais com vírgula, símbolo `MT` à direita).
  * **Datas:** `DD/MM/AAAA` (ex.: `09/12/2026`).
  * **Identificação:** Rótulos claros para `NUIT`, `BI`, `Cédula` e `UFSA`.

---

## 4. Layout e Navegação

### 4.1 Estrutura Base (App Shell)
1. **Sidebar Esquerda Fixa (`w-64`, `bg-slate-900 text-white`):**
   * **Topo:** Logótipo/Nome do Grupo + **Seletor de Instituição (Context Switcher)** visível apenas para o Director Executivo (permite alternar instantaneamente entre *Wamir International School* e *Rei Segurança*, alterando os itens do menu lateral).
   * **Menu:** Agrupado por módulos lógicos, com ícones lineares (`Lucide React`, `strokeWidth={1.75}`).
   * Em ecrãs mobile (`< 768px`), recolhe para um menu gaveta (*Drawer*) acessível pelo botão superior.
2. **Barra Superior (`h-16`, `bg-white border-b border-slate-200`):**
   * Título da página actual / Breadcrumb.
   * **Sino de Alertas:** Badge numérico com acesso rápido a contratos a vencer, BIs expirados e propinas em atraso.
   * Perfil do utilizador activo e botão de saída segura.
3. **Área de Conteúdo (`bg-slate-50 p-4 md:p-6`):**
   * Largura máxima fluida com grelha responsiva de 12 colunas.

---

## 5. Componentes Padronizados

### 5.1 Cartões de Indicadores (KPI Cards)
* Fundo `bg-white`, borda `border border-slate-200 rounded-lg p-5 shadow-sm`.
* Rótulo superior em `text-xs font-medium uppercase tracking-wider text-slate-500`.
* Valor principal em `text-2xl font-bold text-slate-900 tabular-nums mt-1`.
* Indicador inferior discreto (ex.: *"3 contratos vencem este mês"*).

### 5.2 Tabelas de Dados (Data Tables)
* Cabeçalho fixo em `bg-slate-100 text-slate-600 text-xs font-semibold uppercase`.
* Linhas com `border-b border-slate-200 hover:bg-slate-50 text-sm text-slate-800`.
* Barra de acções superior contendo: campo de pesquisa, filtros rápidos (estado, mês, delegação/turma) e botões de exportação (**Exportar PDF** e **Exportar Excel** em `bg-white border-slate-300 text-slate-700 hover:bg-slate-50`).
* Paginação clara no rodapé da tabela.

### 5.3 Formulários e Modais
* Campos com rótulo (`label`) sempre visível acima do input (`text-sm font-medium text-slate-700 mb-1`).
* Inputs com `h-10 rounded-md border-slate-300 focus:border-blue-900 focus:ring-1 focus:ring-blue-900`.
* Validação inline em vermelho (`text-xs text-red-600 mt-1`) com mensagens claras em português.
* Campos de upload (BI, Cédula, Foto tipo passe, Fotos de supervisão) com pré-visualização imediata da imagem/documento.