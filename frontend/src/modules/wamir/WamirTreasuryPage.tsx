import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Lock, Unlock } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { getUserPermissions } from '../../lib/rbac';
import { useAuth } from '../auth/AuthContext';
import { formatCurrencyMT, formatDateMZ } from '../../utils/formatters';
import type {
  WamirCashRegisterItem,
  WamirTransactionCategory,
  WamirTransactionItem,
  WamirTransactionType,
} from './wamir.types';
import { WAMIR_PAYMENT_METHODS } from './wamir.utils';

export function WamirTreasuryPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canManageCash = user ? getUserPermissions(user).canManageCash : false;
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [reportType, setReportType] = useState<
    'daily' | 'monthly' | 'annual' | 'by-category' | 'by-class'
  >('monthly');
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [reportMonth, setReportMonth] = useState(new Date().toISOString().slice(0, 7));
  const [reportYear, setReportYear] = useState(String(new Date().getFullYear()));
  const [filterType, setFilterType] = useState<WamirTransactionType | ''>('');
  const [filterCategory, setFilterCategory] = useState<WamirTransactionCategory | ''>('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [openingBalance, setOpeningBalance] = useState('0.00');
  const [txType, setTxType] = useState<WamirTransactionType>('EXPENSE');
  const [txCategory, setTxCategory] = useState<WamirTransactionCategory>('MATERIAL');
  const [txAmount, setTxAmount] = useState('');
  const [txMethod, setTxMethod] = useState('Numerário');
  const [txDesc, setTxDesc] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: cashData } = useQuery({
    queryKey: ['wamir', 'cash-current'],
    queryFn: () =>
      apiFetch<{
        current: WamirCashRegisterItem | null;
        history: WamirCashRegisterItem[];
      }>('/wamir/treasury/cash-register/current'),
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['wamir', 'transactions', filterType, filterCategory, filterFrom, filterTo],
    queryFn: () => {
      const params = new URLSearchParams();
      if (filterType) params.set('type', filterType);
      if (filterCategory) params.set('category', filterCategory);
      if (filterFrom) params.set('from', filterFrom);
      if (filterTo) params.set('to', filterTo);
      const qs = params.toString();
      return apiFetch<WamirTransactionItem[]>(
        `/wamir/treasury/transactions${qs ? `?${qs}` : ''}`,
      );
    },
  });

  const openMutation = useMutation({
    mutationFn: () =>
      apiFetch('/wamir/treasury/cash-register/open', {
        method: 'POST',
        body: JSON.stringify({ openingBalance }),
      }),
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const closeMutation = useMutation({
    mutationFn: () =>
      apiFetch('/wamir/treasury/cash-register/close', { method: 'POST' }),
    onSuccess: () => {
      setErrorMsg(null);
      setConfirmCloseOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
  });

  const txMutation = useMutation({
    mutationFn: () =>
      apiFetch('/wamir/treasury/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type: txType,
          category: txCategory,
          amount: txAmount,
          paymentMethod: txMethod,
          description: txDesc,
        }),
      }),
    onSuccess: () => {
      setTxModalOpen(false);
      setTxAmount('');
      setTxDesc('');
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  function handleTxSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    txMutation.mutate();
  }

  const columns: Array<ColumnDef<WamirTransactionItem>> = [
    { key: 'receipt', header: 'Recibo', render: (t) => <span className="font-medium whitespace-nowrap">{t.receiptNumber}</span> },
    { key: 'date', header: 'Data', render: (t) => formatDateMZ(t.createdAt) },
    {
      key: 'type',
      header: 'Tipo',
      render: (t) => (
        <Badge variant={t.type === 'INCOME' ? 'success' : 'error'}>
          {t.type === 'INCOME' ? 'Entrada' : 'Saída'}
        </Badge>
      ),
    },
    { key: 'category', header: 'Categoria', render: (t) => t.category },
    { key: 'desc', header: 'Descrição', render: (t) => t.description },
    {
      key: 'amount',
      header: 'Valor',
      align: 'right',
      render: (t) => formatCurrencyMT(t.amount),
    },
    {
      key: 'pdf',
      header: 'Recibo PDF',
      render: (t) => (
        <button
          type="button"
          onClick={() =>
            void downloadAuthenticatedFile(`/wamir/treasury/transactions/${t.id}/receipt`)
          }
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline"
        >
          <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>PDF</span>
        </button>
      ),
    },
  ];

  const isOpen = Boolean(cashData?.current);

  const handleExportReport = (format: 'pdf' | 'xlsx'): void => {
    const qs = new URLSearchParams({ format });
    if (reportType === 'daily') qs.set('date', reportDate);
    else if (reportType === 'monthly') qs.set('month', reportMonth);
    else qs.set('year', reportYear);
    void downloadAuthenticatedFile(
      `/wamir/treasury/reports/${reportType}?${qs.toString()}`,
      format === 'xlsx' ? `wamir-${reportType}.xlsx` : undefined,
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Estado do Caixa Diário</h2>
            <Badge variant={isOpen ? 'success' : 'warning'}>
              {isOpen ? 'CAIXA ABERTO' : 'CAIXA FECHADO'}
            </Badge>
          </div>
          {cashData?.current ? (
            <p className="text-xs text-slate-500 mt-1">
              Aberto em {formatDateMZ(cashData.current.openedAt)} — Saldo inicial:{' '}
              {formatCurrencyMT(cashData.current.openingBalance)}
              {cashData.current.currentBalance ? (
                <>
                  {' '}
                  — <strong>Saldo actual: {formatCurrencyMT(cashData.current.currentBalance)}</strong>
                </>
              ) : null}
            </p>
          ) : (
            <p className="text-xs text-slate-500 mt-1">
              Nenhuma entrada ou saída pode ser registada com o caixa fechado.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setHistoryOpen(true)}>
            Histórico de Caixas
          </Button>
          {canManageCash ? (
            !isOpen ? (
              <>
                <input
                  type="number"
                  step="0.01"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  className="h-10 w-36 px-3 rounded-md border border-slate-300 text-sm"
                  placeholder="Saldo inicial"
                />
                <Button onClick={() => openMutation.mutate()} disabled={openMutation.isPending}>
                  <Unlock className="w-4 h-4" strokeWidth={1.75} />
                  <span>Abrir Caixa</span>
                </Button>
              </>
            ) : (
              <>
                <Button variant="secondary" onClick={() => setTxModalOpen(true)}>
                  Registar Movimento
                </Button>
                <Button
                  variant="danger"
                  onClick={() => setConfirmCloseOpen(true)}
                  disabled={closeMutation.isPending}
                >
                  <Lock className="w-4 h-4" strokeWidth={1.75} />
                  <span>Fechar Caixa</span>
                </Button>
              </>
            )
          ) : null}
        </div>
      </div>

      {errorMsg ? (
        <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
          {errorMsg}
        </div>
      ) : null}

      <DataTable
        columns={columns}
        data={transactions}
        keyExtractor={(t) => t.id}
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as WamirTransactionType | '')}
              className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Filtrar por tipo"
            >
              <option value="">Todos os Tipos</option>
              <option value="INCOME">Entradas</option>
              <option value="EXPENSE">Saídas</option>
            </select>
            <select
              value={filterCategory}
              onChange={(e) =>
                setFilterCategory(e.target.value as WamirTransactionCategory | '')
              }
              className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Filtrar por categoria"
            >
              <option value="">Todas Categorias</option>
              <option value="INSCRICAO">Inscrição</option>
              <option value="PROPINA">Propina</option>
              <option value="MATERIAL">Material</option>
              <option value="OUTROS">Outros</option>
            </select>
            <input
              type="date"
              value={filterFrom}
              onChange={(e) => setFilterFrom(e.target.value)}
              className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Data inicial"
            />
            <input
              type="date"
              value={filterTo}
              onChange={(e) => setFilterTo(e.target.value)}
              className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Data final"
            />
            <span className="text-xs font-medium text-slate-600 ml-1">Relatório:</span>
            <select
              value={reportType}
              onChange={(e) =>
                setReportType(
                  e.target.value as
                    | 'daily'
                    | 'monthly'
                    | 'annual'
                    | 'by-category'
                    | 'by-class',
                )
              }
              className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Tipo de relatório"
            >
              <option value="daily">Diário de Caixa</option>
              <option value="monthly">Mensal (+ Inadimplência)</option>
              <option value="annual">Anual Consolidado</option>
              <option value="by-category">Por Categoria</option>
              <option value="by-class">Por Turma</option>
            </select>
            {reportType === 'daily' ? (
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
                aria-label="Data do relatório"
              />
            ) : reportType === 'monthly' ? (
              <input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
                aria-label="Mês do relatório"
              />
            ) : (
              <input
                type="number"
                min={2020}
                max={2100}
                value={reportYear}
                onChange={(e) => setReportYear(e.target.value)}
                className="h-10 w-24 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
                aria-label="Ano do relatório"
              />
            )}
          </div>
        }
        onExportPdf={() => handleExportReport('pdf')}
        onExportExcel={() => handleExportReport('xlsx')}
      />

      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title="Registar Entrada / Saída Manual"
      >
        <form onSubmit={handleTxSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tipo</label>
              <select
                value={txType}
                onChange={(e) => setTxType(e.target.value as WamirTransactionType)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="EXPENSE">Saída (Despesa)</option>
                <option value="INCOME">Entrada (Receita)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Categoria</label>
              <select
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value as WamirTransactionCategory)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="MATERIAL">Material</option>
                <option value="OUTROS">Outros</option>
                <option value="PROPINA">Propina</option>
                <option value="INSCRICAO">Inscrição</option>
              </select>
            </div>
          </div>
          <Input
            label="Montante (MT)"
            type="number"
            step="0.01"
            placeholder="Ex.: 1500.00"
            value={txAmount}
            onChange={(e) => setTxAmount(e.target.value)}
            required
          />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Método de Pagamento
            </label>
            <select
              value={txMethod}
              onChange={(e) => setTxMethod(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              {WAMIR_PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Descrição"
            placeholder="Ex.: Compra de material escolar"
            value={txDesc}
            onChange={(e) => setTxDesc(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTxModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={txMutation.isPending}>
              Registar
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Histórico de Caixas Diários"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-3">
          {(cashData?.history ?? []).length === 0 ? (
            <p className="text-xs text-slate-500">Sem caixas registados.</p>
          ) : (
            <div className="border border-slate-200 rounded-md divide-y divide-slate-200">
              {(cashData?.history ?? []).map((reg) => (
                <div key={reg.id} className="px-3 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-slate-900">
                      Aberto em {formatDateMZ(reg.openedAt)}
                      {reg.closedAt ? ` — Fechado em ${formatDateMZ(reg.closedAt)}` : ''}
                    </div>
                    <div className="text-slate-500">
                      Inicial: {formatCurrencyMT(reg.openingBalance)}
                      {reg.closingBalance !== null
                        ? ` | Fecho: ${formatCurrencyMT(reg.closingBalance)}`
                        : ''}
                    </div>
                  </div>
                  <Badge variant={reg.status === 'OPEN' ? 'success' : 'neutral'}>
                    {reg.status === 'OPEN' ? 'Aberto' : 'Fechado'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setHistoryOpen(false)}>
              Fechar
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={confirmCloseOpen}
        onClose={() => setConfirmCloseOpen(false)}
        onConfirm={() => closeMutation.mutate()}
        title="Fechar Caixa Diário"
        message="Confirma o fecho do Caixa Diário actual? Após o fecho, não poderão ser registadas novas entradas ou saídas até à próxima abertura."
        confirmLabel="Confirmar Fecho de Caixa"
        variant="danger"
        loading={closeMutation.isPending}
      />
    </div>
  );
}
