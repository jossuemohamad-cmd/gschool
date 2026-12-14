import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Eye, Pencil, Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { formatCurrencyMT, formatDateMZ } from '../../utils/formatters';
import type {
  ReiClientItem,
  ReiContractItem,
  ReiSecurityType,
} from './rei.types';

interface ContractProfitability {
  contractId: string;
  referenceCode: string;
  clientName: string;
  totalBilled: string;
  directPayrollCost: string;
  allocatedEmployeesCount: number;
  netProfit: string;
}

export function ReiContractsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<'contracts' | 'clients'>('contracts');
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ReiClientItem | null>(null);
  const [contractModalOpen, setContractModalOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<ReiContractItem | null>(null);
  const [editContractStatus, setEditContractStatus] = useState<ReiContractItem['status']>('ACTIVO');
  const [editContractMonthly, setEditContractMonthly] = useState('');
  const [editContractEnd, setEditContractEnd] = useState('');
  const [viewingContract, setViewingContract] = useState<ReiContractItem | null>(null);
  const [profitability, setProfitability] = useState<ContractProfitability | null>(null);

  // Client state
  const [clientName, setClientName] = useState('');
  const [clientNuit, setClientNuit] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientAddress, setClientAddress] = useState('');

  // Contract state
  const [clientId, setClientId] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [monthlyValue, setMonthlyValue] = useState('');
  const [globalValue, setGlobalValue] = useState('');
  const [postsCount, setPostsCount] = useState('1');
  const [guardsCount, setGuardsCount] = useState('4');
  const [securityType, setSecurityType] = useState<ReiSecurityType>('NAO_ARMADA');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data: clients = [] } = useQuery({
    queryKey: ['rei', 'clients'],
    queryFn: () => apiFetch<ReiClientItem[]>('/rei/clients'),
  });

  const { data: contracts = [] } = useQuery({
    queryKey: ['rei', 'contracts'],
    queryFn: () => apiFetch<ReiContractItem[]>('/rei/contracts'),
  });

  const clientMutation = useMutation({
    mutationFn: () =>
      apiFetch('/rei/clients', {
        method: 'POST',
        body: JSON.stringify({
          name: clientName,
          nuit: clientNuit,
          contactPerson,
          phone: clientPhone,
          email: clientEmail || undefined,
          address: clientAddress,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei', 'clients'] });
      setClientModalOpen(false);
      setClientName('');
    },
  });

  const updateClientMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/rei/clients/${editingClient!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: clientName,
          nuit: clientNuit,
          contactPerson,
          phone: clientPhone,
          email: clientEmail || undefined,
          address: clientAddress,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
      setEditingClient(null);
      setClientName('');
    },
  });

  const contractMutation = useMutation({
    mutationFn: () =>
      apiFetch('/rei/contracts', {
        method: 'POST',
        body: JSON.stringify({
          clientId,
          referenceCode,
          monthlyValue,
          globalValue,
          postsCount: Number.parseInt(postsCount, 10),
          guardsCount: Number.parseInt(guardsCount, 10),
          securityType,
          startDate,
          endDate,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
      setContractModalOpen(false);
      setReferenceCode('');
    },
  });

  const updateContractMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/rei/contracts/${editingContract!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editContractStatus,
          monthlyValue: editContractMonthly,
          endDate: editContractEnd,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
      setEditingContract(null);
    },
  });

  const columns: Array<ColumnDef<ReiContractItem>> = [
    { key: 'ref', header: 'Referência', render: (c) => <span className="font-medium whitespace-nowrap">{c.referenceCode}</span> },
    { key: 'client', header: 'Cliente', render: (c) => c.client.name },
    { key: 'type', header: 'Modalidade', render: (c) => c.securityType },
    {
      key: 'monthly',
      header: 'Valor Mensal',
      align: 'right',
      render: (c) => formatCurrencyMT(c.monthlyValue),
    },
    {
      key: 'period',
      header: 'Vigência',
      render: (c) => `${formatDateMZ(c.startDate)} — ${formatDateMZ(c.endDate)}`,
    },
    {
      key: 'status',
      header: 'Estado',
      render: (c) => (
        <Badge variant={c.status === 'ACTIVO' ? 'success' : 'warning'}>
          {c.status}
        </Badge>
      ),
    },
    {
      key: 'profit',
      header: 'Acções',
      render: (c) => (
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            className="h-8 px-2.5 text-xs"
            onClick={() => setViewingContract(c)}
          >
            <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Detalhe</span>
          </Button>
          <Button
            variant="secondary"
            className="h-8 px-2.5 text-xs"
            onClick={() => {
              setEditingContract(c);
              setEditContractStatus(c.status);
              setEditContractMonthly(c.monthlyValue);
              setEditContractEnd(c.endDate.slice(0, 10));
            }}
          >
            <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Editar</span>
          </Button>
          <Button
            variant="secondary"
            className="h-8 px-2.5 text-xs"
            onClick={() => {
              void apiFetch<ContractProfitability>(
                `/rei/finance/profitability/${c.id}`,
              ).then(setProfitability);
            }}
          >
            <BarChart3 className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Rentabilidade</span>
          </Button>
        </div>
      ),
    },
  ];

  const clientColumns: Array<ColumnDef<ReiClientItem>> = [
    { key: 'name', header: 'Cliente', render: (cl) => <span className="font-medium">{cl.name}</span> },
    { key: 'nuit', header: 'NUIT', render: (cl) => cl.nuit },
    { key: 'contact', header: 'Contacto', render: (cl) => `${cl.contactPerson} (${cl.phone})` },
    { key: 'addr', header: 'Endereço', render: (cl) => cl.address },
    {
      key: 'actions',
      header: 'Acções',
      render: (cl) => (
        <Button
          variant="secondary"
          className="h-8 px-2.5 text-xs"
          onClick={() => {
            setEditingClient(cl);
            setClientName(cl.name);
            setClientNuit(cl.nuit);
            setContactPerson(cl.contactPerson);
            setClientPhone(cl.phone);
            setClientEmail(cl.email ?? '');
            setClientAddress(cl.address);
          }}
        >
          <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Editar</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Clientes &amp; Contratos
          </h2>
          <p className="text-xs text-slate-500">
            {clients.length} cliente(s) registado(s).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setEditingClient(null);
              setClientName('');
              setClientNuit('');
              setContactPerson('');
              setClientPhone('');
              setClientEmail('');
              setClientAddress('');
              setClientModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Novo Cliente</span>
          </Button>
          <Button
            onClick={() => {
              setClientId(clients[0]?.id ?? '');
              setContractModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Novo Contrato</span>
          </Button>
        </div>
      </div>

      {viewMode === 'contracts' ? (
        <DataTable
          columns={columns}
          data={contracts}
          keyExtractor={(c) => c.id}
          filters={
            <div className="flex items-center gap-2">
              <Button variant="primary" className="h-9 px-3 text-xs" onClick={() => setViewMode('contracts')}>
                Contratos ({contracts.length})
              </Button>
              <Button variant="secondary" className="h-9 px-3 text-xs" onClick={() => setViewMode('clients')}>
                Clientes ({clients.length})
              </Button>
            </div>
          }
          onExportPdf={() => void downloadAuthenticatedFile('/rei/finance/reports/profitability?format=pdf')}
          onExportExcel={() =>
            void downloadAuthenticatedFile(
              '/rei/finance/reports/profitability?format=xlsx',
              'rei-rentabilidade-contratos.xlsx',
            )
          }
        />
      ) : (
        <DataTable
          columns={clientColumns}
          data={clients}
          keyExtractor={(cl) => cl.id}
          filters={
            <div className="flex items-center gap-2">
              <Button variant="secondary" className="h-9 px-3 text-xs" onClick={() => setViewMode('contracts')}>
                Contratos ({contracts.length})
              </Button>
              <Button variant="primary" className="h-9 px-3 text-xs" onClick={() => setViewMode('clients')}>
                Clientes ({clients.length})
              </Button>
            </div>
          }
        />
      )}

      <Modal
        open={clientModalOpen || Boolean(editingClient)}
        onClose={() => {
          setClientModalOpen(false);
          setEditingClient(null);
        }}
        title={editingClient ? 'Editar Cliente' : 'Registar Cliente'}
      >
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            if (editingClient) {
              updateClientMutation.mutate();
            } else {
              clientMutation.mutate();
            }
          }}
          className="space-y-4"
        >
          <Input label="Nome da Instituição" placeholder="Ex.: Banco Comercial de Moçambique" value={clientName} onChange={(e) => setClientName(e.target.value)} required />
          <Input label="NUIT" placeholder="Ex.: 400123456" value={clientNuit} onChange={(e) => setClientNuit(e.target.value)} required />
          <Input label="Pessoa de Contacto" placeholder="Ex.: Dr. António Mondlane" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} required />
          <Input label="Telefone" placeholder="Ex.: 84 300 4000" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} required />
          <Input label="E-mail (Opcional)" type="email" placeholder="Ex.: contacto@cliente.co.mz" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} />
          <Input label="Endereço" placeholder="Ex.: Av. Samora Machel, Maputo" value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setClientModalOpen(false);
                setEditingClient(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={clientMutation.isPending || updateClientMutation.isPending}>
              Guardar
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={contractModalOpen}
        onClose={() => setContractModalOpen(false)}
        title="Novo Contrato"
        maxWidthClass="max-w-xl"
      >
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            contractMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Cliente</label>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="">Seleccionar...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <Input label="Referência (ex.: CTR-2026-01)" placeholder="Ex.: CTR-2026-01" value={referenceCode} onChange={(e) => setReferenceCode(e.target.value)} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Valor Mensal (MT)" type="number" step="0.01" placeholder="Ex.: 85000.00" value={monthlyValue} onChange={(e) => setMonthlyValue(e.target.value)} required />
            <Input label="Valor Global (MT)" type="number" step="0.01" placeholder="Ex.: 1020000.00" value={globalValue} onChange={(e) => setGlobalValue(e.target.value)} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input label="N.º de Postos" type="number" placeholder="Ex.: 2" value={postsCount} onChange={(e) => setPostsCount(e.target.value)} required />
            <Input label="N.º de Vigilantes" type="number" placeholder="Ex.: 8" value={guardsCount} onChange={(e) => setGuardsCount(e.target.value)} required />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Modalidade</label>
              <select
                value={securityType}
                onChange={(e) => setSecurityType(e.target.value as ReiSecurityType)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="NAO_ARMADA">Não Armada</option>
                <option value="ARMADA">Armada</option>
                <option value="MISTA">Mista</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input label="Início" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            <Input label="Término" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setContractModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={contractMutation.isPending}>Criar Contrato</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(profitability)}
        onClose={() => setProfitability(null)}
        title={`Rentabilidade — ${profitability?.referenceCode ?? ''}`}
      >
        {profitability ? (
          <div className="space-y-3 text-sm">
            <p className="text-slate-600">
              Cliente: <strong className="text-slate-900">{profitability.clientName}</strong>
            </p>
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-600">Total Facturado:</span>
                <span className="font-semibold tabular-nums">
                  {formatCurrencyMT(profitability.totalBilled)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  Custo Directo Salários ({profitability.allocatedEmployeesCount} efectivos):
                </span>
                <span className="font-semibold text-red-700 tabular-nums">
                  - {formatCurrencyMT(profitability.directPayrollCost)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200">
                <span className="font-semibold text-slate-900">Resultado Líquido:</span>
                <span className="font-bold text-blue-900 tabular-nums">
                  {formatCurrencyMT(profitability.netProfit)}
                </span>
              </div>
            </div>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setProfitability(null)}>
                Fechar
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
      <Modal
        open={Boolean(editingContract)}
        onClose={() => setEditingContract(null)}
        title={`Editar Contrato — ${editingContract?.referenceCode ?? ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateContractMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Valor Mensal (MT)"
            type="number"
            step="0.01"
            value={editContractMonthly}
            onChange={(e) => setEditContractMonthly(e.target.value)}
            required
          />
          <Input
            label="Data de Término"
            type="date"
            value={editContractEnd}
            onChange={(e) => setEditContractEnd(e.target.value)}
            required
          />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Estado do Contrato</label>
            <select
              value={editContractStatus}
              onChange={(e) => setEditContractStatus(e.target.value as ReiContractItem['status'])}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="ACTIVO">Activo</option>
              <option value="EM_RENOVACAO">Em Renovação</option>
              <option value="ENCERRADO">Encerrado</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingContract(null)}>Cancelar</Button>
            <Button type="submit" disabled={updateContractMutation.isPending}>Guardar</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewingContract)}
        onClose={() => setViewingContract(null)}
        title={`Detalhes do Contrato — ${viewingContract?.referenceCode ?? ''}`}
        maxWidthClass="max-w-2xl"
      >
        {viewingContract ? (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div><strong>Cliente:</strong> {viewingContract.client.name}</div>
              <div><strong>Modalidade:</strong> {viewingContract.securityType}</div>
              <div><strong>Valor Mensal:</strong> {formatCurrencyMT(viewingContract.monthlyValue)}</div>
              <div><strong>Valor Global:</strong> {formatCurrencyMT(viewingContract.globalValue)}</div>
              <div><strong>Postos / Vigilantes:</strong> {viewingContract.postsCount} posto(s) / {viewingContract.guardsCount} vigilante(s)</div>
              <div><strong>Vigência:</strong> {formatDateMZ(viewingContract.startDate)} — {formatDateMZ(viewingContract.endDate)}</div>
            </div>
            <div>
              <h4 className="font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Postos de Segurança Vinculados ({viewingContract.securityPosts?.length ?? 0})
              </h4>
              {!viewingContract.securityPosts || viewingContract.securityPosts.length === 0 ? (
                <p className="text-slate-500">Nenhum posto vinculado a este contrato ainda.</p>
              ) : (
                <div className="border border-slate-200 rounded-md divide-y divide-slate-200">
                  {viewingContract.securityPosts.map((p) => (
                    <div key={p.id} className="px-3 py-2 flex items-center justify-between">
                      <div>
                        <span className="font-medium text-slate-900">{p.name}</span> — {p.province} / {p.district} ({p.requiredGuards} vigilantes)
                      </div>
                      <Badge variant={p.operationalStatus === 'ACTIVO' ? 'success' : 'warning'}>
                        {p.operationalStatus}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setViewingContract(null)}>Fechar</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
