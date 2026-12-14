import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { formatCurrencyMT } from '../../utils/formatters';

interface PayrollItem {
  id: string;
  referenceMonth: string;
  baseSalary: string;
  deductions: string;
  bonuses: string;
  netSalary: string;
  status: 'PROCESSED' | 'PENDING' | 'PAID';
  employee: {
    employeeCode: string;
    fullName: string;
    branch: { province: string };
  };
}

export function ReiPayrollPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [refMonth, setRefMonth] = useState(new Date().toISOString().slice(0, 7));
  const [confirmProcessOpen, setConfirmProcessOpen] = useState(false);
  const [confirmPayItem, setConfirmPayItem] = useState<PayrollItem | null>(null);
  const [adjustItem, setAdjustItem] = useState<PayrollItem | null>(null);
  const [adjustBonuses, setAdjustBonuses] = useState('0.00');
  const [adjustDeductions, setAdjustDeductions] = useState('0.00');

  const { data: payrolls = [] } = useQuery({
    queryKey: ['rei', 'payroll', refMonth],
    queryFn: () =>
      apiFetch<PayrollItem[]>(`/rei/payroll?referenceMonth=${refMonth}`),
  });

  const processMutation = useMutation({
    mutationFn: () =>
      apiFetch('/rei/payroll/process', {
        method: 'POST',
        body: JSON.stringify({ referenceMonth: refMonth }),
      }),
    onSuccess: () => {
      setConfirmProcessOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
    },
  });

  const adjustMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/rei/payroll/${adjustItem!.id}/adjust`, {
        method: 'PATCH',
        body: JSON.stringify({
          bonuses: adjustBonuses,
          deductions: adjustDeductions,
        }),
      }),
    onSuccess: () => {
      setAdjustItem(null);
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
    },
  });

  const payMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/rei/payroll/${id}/pay`, { method: 'POST' }),
    onSuccess: () => {
      setConfirmPayItem(null);
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
    },
  });

  const columns: Array<ColumnDef<PayrollItem>> = [
    { key: 'emp', header: 'Funcionário', render: (p) => `${p.employee.employeeCode} — ${p.employee.fullName}` },
    { key: 'branch', header: 'Delegação', render: (p) => p.employee.branch.province },
    { key: 'base', header: 'Base', align: 'right', render: (p) => formatCurrencyMT(p.baseSalary) },
    { key: 'bonuses', header: 'Bónus', align: 'right', render: (p) => formatCurrencyMT(p.bonuses) },
    { key: 'ded', header: 'Descontos', align: 'right', render: (p) => formatCurrencyMT(p.deductions) },
    { key: 'net', header: 'Líquido', align: 'right', render: (p) => <span className="font-semibold">{formatCurrencyMT(p.netSalary)}</span> },
    {
      key: 'status',
      header: 'Estado',
      render: (p) => (
        <Badge variant={p.status === 'PAID' ? 'success' : 'warning'}>
          {p.status === 'PAID' ? 'Pago' : p.status === 'PROCESSED' ? 'Processado' : 'Pendente'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (p) => (
        <div className="flex flex-wrap items-center gap-2">
          {p.status !== 'PAID' ? (
            <>
              <Button
                variant="secondary"
                className="h-8 px-2.5 text-xs"
                onClick={() => {
                  setAdjustItem(p);
                  setAdjustBonuses(p.bonuses);
                  setAdjustDeductions(p.deductions);
                }}
              >
                Ajustar
              </Button>
              <Button
                className="h-8 px-2.5 text-xs"
                onClick={() => setConfirmPayItem(p)}
                disabled={payMutation.isPending}
              >
                Pagar
              </Button>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => void downloadAuthenticatedFile(`/rei/payroll/${p.id}/payslip`)}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline"
          >
            <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Recibo</span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Processamento Salarial
          </h2>
          <p className="text-xs text-slate-500">
            Cálculo automático integrado com presenças e faltas operacionais.
          </p>
        </div>
        <Button onClick={() => setConfirmProcessOpen(true)} disabled={processMutation.isPending}>
          Processar Salários ({refMonth})
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={payrolls}
        keyExtractor={(p) => p.id}
        filters={
          <input
            type="month"
            value={refMonth}
            onChange={(e) => setRefMonth(e.target.value)}
            className="h-10 px-3 rounded-md border border-slate-300 text-sm bg-white"
          />
        }
        onExportPdf={() => void downloadAuthenticatedFile('/rei/finance/reports/payroll?format=pdf')}
        onExportExcel={() =>
          void downloadAuthenticatedFile(
            '/rei/finance/reports/payroll?format=xlsx',
            'rei-mapa-salarial.xlsx',
          )
        }
      />

      <Modal
        open={Boolean(adjustItem)}
        onClose={() => setAdjustItem(null)}
        title={`Ajustar Vencimento — ${adjustItem?.employee.fullName ?? ''}`}
      >
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            adjustMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Bónus / Horas Extras (MT)"
            type="number"
            step="0.01"
            value={adjustBonuses}
            onChange={(e) => setAdjustBonuses(e.target.value)}
            required
          />
          <Input
            label="Descontos (MT)"
            type="number"
            step="0.01"
            value={adjustDeductions}
            onChange={(e) => setAdjustDeductions(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAdjustItem(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={adjustMutation.isPending}>
              Guardar Ajustes
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={confirmProcessOpen}
        onClose={() => setConfirmProcessOpen(false)}
        onConfirm={() => processMutation.mutate()}
        title="Processar Folha Salarial"
        message={`Confirma o processamento salarial de ${refMonth} para todos os funcionários activos (incluindo descontos automáticos por faltas)?`}
        confirmLabel="Processar Folha"
        loading={processMutation.isPending}
      />

      <Modal
        open={Boolean(adjustItem)}
        onClose={() => setAdjustItem(null)}
        title={`Ajustar Vencimento — ${adjustItem?.employee.fullName ?? ''}`}
      >
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            adjustMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Bónus / Horas Extras (MT)"
            type="number"
            step="0.01"
            value={adjustBonuses}
            onChange={(e) => setAdjustBonuses(e.target.value)}
            required
          />
          <Input
            label="Descontos (MT)"
            type="number"
            step="0.01"
            value={adjustDeductions}
            onChange={(e) => setAdjustDeductions(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAdjustItem(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={adjustMutation.isPending}>
              Guardar Ajustes
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmPayItem)}
        onClose={() => setConfirmPayItem(null)}
        onConfirm={() => {
          if (confirmPayItem) payMutation.mutate(confirmPayItem.id);
        }}
        title="Confirmar Pagamento Salarial"
        message={
          confirmPayItem
            ? `Confirma o pagamento de ${formatCurrencyMT(confirmPayItem.netSalary)} a ${confirmPayItem.employee.fullName} (${confirmPayItem.employee.employeeCode})?`
            : ''
        }
        confirmLabel="Confirmar Pagamento"
        loading={payMutation.isPending}
      />
    </div>
  );
}
