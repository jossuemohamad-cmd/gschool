import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { formatCurrencyMT, formatDateMZ } from '../../utils/formatters';
import type {
  ReiBranchItem,
  ReiContractItem,
  ReiFinanceStatus,
  ReiFinanceType,
  ReiInvoiceItem,
} from './rei.types';

export function ReiFinancePage(): JSX.Element {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [reportType, setReportType] = useState<'cashflow' | 'debts'>('cashflow');
  const [filterType, setFilterType] = useState<ReiFinanceType | ''>('');
  const [filterStatus, setFilterStatus] = useState<ReiFinanceStatus | ''>('');
  const [filterBranchId, setFilterBranchId] = useState('');
  const [confirmInvoice, setConfirmInvoice] = useState<ReiInvoiceItem | null>(null);
  const [type, setType] = useState<ReiFinanceType>('REVENUE');
  const [category, setCategory] = useState('Mensalidade Segurança');
  const [description, setDescription] = useState('');
  const [contractId, setContractId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [amount, setAmount] = useState('');
  const [vatRatePercent, setVatRatePercent] = useState('16');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));

  const { data: branches = [] } = useQuery({
    queryKey: ['rei', 'branches'],
    queryFn: () => apiFetch<ReiBranchItem[]>('/rei/branches'),
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ['rei', 'invoices', filterType, filterStatus, filterBranchId],
    queryFn: () => {
      const params = new URLSearchParams();
      if (filterType) params.set('type', filterType);
      if (filterStatus) params.set('status', filterStatus);
      if (filterBranchId) params.set('branchId', filterBranchId);
      const qs = params.toString();
      return apiFetch<ReiInvoiceItem[]>(`/rei/finance/invoices${qs ? `?${qs}` : ''}`);
    },
  });

  const { data: contracts = [] } = useQuery({
    queryKey: ['rei', 'contracts'],
    queryFn: () => apiFetch<ReiContractItem[]>('/rei/contracts'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/rei/finance/invoices', {
        method: 'POST',
        body: JSON.stringify({
          type,
          category,
          description: description || undefined,
          contractId: contractId || undefined,
          branchId: branchId || undefined,
          amount,
          vatRatePercent: type === 'REVENUE' ? vatRatePercent : '0',
          dueDate,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
      setModalOpen(false);
      setAmount('');
      setDescription('');
    },
  });

  const payMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/rei/finance/invoices/${id}/pay`, { method: 'POST' }),
    onSuccess: () => {
      setConfirmInvoice(null);
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
    },
  });

  const columns: Array<ColumnDef<ReiInvoiceItem>> = [
    { key: 'num', header: 'Documento', render: (i) => <span className="font-medium whitespace-nowrap">{i.invoiceNumber}</span> },
    {
      key: 'type',
      header: 'Tipo',
      render: (i) => (
        <Badge variant={i.type === 'REVENUE' ? 'success' : 'error'}>
          {i.type === 'REVENUE' ? 'Receita' : 'Despesa'}
        </Badge>
      ),
    },
    { key: 'cat', header: 'Categoria', render: (i) => i.category },
    { key: 'due', header: 'Vencimento', render: (i) => formatDateMZ(i.dueDate) },
    {
      key: 'amount',
      header: 'Valor Base',
      align: 'right',
      render: (i) => formatCurrencyMT(i.amount),
    },
    {
      key: 'vat',
      header: 'IVA',
      align: 'right',
      render: (i) => formatCurrencyMT(i.vatAmount),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (i) => (
        <Badge
          variant={
            i.status === 'PAID'
              ? 'success'
              : i.status === 'OVERDUE'
                ? 'error'
                : 'warning'
          }
        >
          {i.status === 'PAID' ? 'Pago' : i.status === 'OVERDUE' ? 'Em Atraso' : 'Pendente'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (i) =>
        i.status !== 'PAID' ? (
          <Button
            className="h-8 px-3 text-xs"
            onClick={() => setConfirmInvoice(i)}
            disabled={payMutation.isPending}
          >
            Liquidar
          </Button>
        ) : (
          <span className="text-xs text-slate-400">
            {i.paidDate ? formatDateMZ(i.paidDate) : 'Pago'}
          </span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Financeiro, Facturação &amp; IVA
          </h2>
          <p className="text-xs text-slate-500">
            Controlo de receitas, despesas operacionais, IVA e dívidas de clientes.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>Novo Lançamento</span>
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={invoices}
        keyExtractor={(i) => i.id}
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as ReiFinanceType | '')}
              className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Filtrar por tipo"
            >
              <option value="">Todos os Tipos</option>
              <option value="REVENUE">Receitas</option>
              <option value="EXPENSE">Despesas</option>
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as ReiFinanceStatus | '')}
              className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Filtrar por estado"
            >
              <option value="">Todos Estados</option>
              <option value="PAID">Pago</option>
              <option value="PENDING">Pendente</option>
              <option value="OVERDUE">Em Atraso</option>
            </select>
            <select
              value={filterBranchId}
              onChange={(e) => setFilterBranchId(e.target.value)}
              className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Filtrar por delegação"
            >
              <option value="">Todas Delegações</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.province} — {b.name}
                </option>
              ))}
            </select>
            <span className="text-xs font-medium text-slate-600 ml-1">Relatório:</span>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as 'cashflow' | 'debts')}
              className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Tipo de relatório"
            >
              <option value="cashflow">Fluxo de Caixa</option>
              <option value="debts">Dívidas de Clientes</option>
            </select>
          </div>
        }
        onExportPdf={() => void downloadAuthenticatedFile(`/rei/finance/reports/${reportType}?format=pdf`)}
        onExportExcel={() =>
          void downloadAuthenticatedFile(
            `/rei/finance/reports/${reportType}?format=xlsx`,
            `rei-${reportType}.xlsx`,
          )
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Novo Lançamento Financeiro">
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tipo</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as ReiFinanceType)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="REVENUE">Receita / Factura</option>
              <option value="EXPENSE">Despesa Operacional</option>
            </select>
          </div>
          <Input label="Categoria" placeholder="Ex.: Mensalidade Segurança" value={category} onChange={(e) => setCategory(e.target.value)} required />
          <Input label="Descrição (Opcional)" placeholder="Ex.: Factura referente ao mês corrente" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Delegação (Opcional)</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="">Sem delegação</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.province} — {b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Contrato (Opcional)</label>
              <select
                value={contractId}
                onChange={(e) => setContractId(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="">Sem contrato associado</option>
                {contracts.map((c) => (
                  <option key={c.id} value={c.id}>{c.referenceCode} — {c.client.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Valor Base (MT)" type="number" step="0.01" placeholder="Ex.: 50000.00" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            {type === 'REVENUE' ? (
              <Input label="Taxa de IVA (%)" type="number" step="0.01" value={vatRatePercent} onChange={(e) => setVatRatePercent(e.target.value)} required />
            ) : (
              <div />
            )}
          </div>
          <Input label="Data de Vencimento" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={createMutation.isPending}>Registar</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmInvoice)}
        onClose={() => setConfirmInvoice(null)}
        onConfirm={() => {
          if (confirmInvoice) payMutation.mutate(confirmInvoice.id);
        }}
        title="Confirmar Liquidação Financeira"
        message={
          confirmInvoice
            ? `Confirma a liquidação do documento ${confirmInvoice.invoiceNumber} no valor de ${formatCurrencyMT(confirmInvoice.amount)}?`
            : ''
        }
        confirmLabel="Confirmar Liquidação"
        loading={payMutation.isPending}
      />
    </div>
  );
}
