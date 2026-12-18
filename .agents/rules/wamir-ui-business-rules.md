# Regras de UI, Formatação e Negócio — Wamir & Layout Global

1. **Paleta Estrutural e Layout (`AppShell`):**
   - Header e Sidebar com fundo cinza claro; área de conteúdo principal em branco puro; **proibido Dark Mode**.
   - Sidebar Wamir organizada nas 9 abas: `Visão Geral`, `Inscrições`, `Alunos`, `Cursos & Turmas`, `RH`, `Material & Stock`, `Propinas`, `Fluxo de Caixa`, `Relatórios`.
   - Telas internas (excepto `Visão Geral`) estruturadas em 3 faixas: **Faixa de Ações**, **Faixa de Filtros** e **Tabela com linhas verticais e horizontais** e cabeçalho destacado.

2. **Semântica de Botões (`Button`):**
   - **Verde (`success`)**: Confirmar / Guardar / Pagar / Aprovar / Concluir.
   - **Vermelho (`danger`)**: Deletar / Cancelar / Inativar / Logout.
   - **Amarelo (`warning`)**: Editar / Alerta / Pendente / Atenção.
   - **Azul (`primary`)**: Novo / Visualizar / Imprimir / Ações informativas.

3. **Formatação & Impressão:**
   - **Proibido abreviar valores numéricos** (nunca usar `1.6k`; exibir sempre o valor completo em MT).
   - Exibir sempre **data e hora exatas** (`DD/MM/AAAA HH:mm`) em transações, registos e auditorias.
   - Impressão e exportação na Wamir **exclusivamente em PDF formato A4** (incluindo crachás individuais ou 10 por página A4).

4. **Resiliência & Confirmações:**
   - Popups de confirmação obrigatórios em acções críticas (Deletar, Atualizar, Concluir Inscrição, Logout).
   - Popups automáticos ao cair a internet (com botão **"Continuar"** para trabalhar offline) e ao restabelecer a ligação.

5. **Regras de Ativação & Propinas Wamir:**
   - Aluno passa a `ACTIVE` apenas após confirmação de pagamento da **taxa de inscrição (250,00 MT) + mensalidade do curso**; transferências ou inscrições do portal sem confirmação ficam pendentes/inativas.
   - Alertas **5 dias antes** do vencimento e multa percentual configurável **após 5 dias de atraso**.
