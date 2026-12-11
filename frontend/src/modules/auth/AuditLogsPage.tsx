import { useQuery } from '@tanstack/react-query';
import { Badge } from '../../components/ui/Badge';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { apiFetch } from '../../lib/api';
import { formatDateMZ } from '../../utils/formatters';
import { useAuth } from './AuthContext';

interface AuditLogItem {
  id: string;
  entityName: string;
  entityId: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  ipAddress: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string };
}

export function AuditLogsPage(): JSX.Element {
  const { user } = useAuth();
  const orgCode = user?.activeOrganization.code ?? 'NONE';
  const { data: logs = [] } = useQuery({
    queryKey: ['audit', 'logs', orgCode],
    queryFn: () => apiFetch<AuditLogItem[]>('/audit?limit=100'),
  });

  const columns: Array<ColumnDef<AuditLogItem>> = [
    {
      key: 'date',
      header: 'Data / Hora',
      render: (l) => `${formatDateMZ(l.createdAt)} ${new Date(l.createdAt).toLocaleTimeString('pt-MZ')}`,
    },
    {
      key: 'user',
      header: 'Utilizador',
      render: (l) => `${l.user.name} (${l.user.email})`,
    },
    {
      key: 'action',
      header: 'Acção',
      render: (l) => (
        <Badge
          variant={
            l.action === 'CREATE'
              ? 'success'
              : l.action === 'DELETE'
                ? 'error'
                : 'warning'
          }
        >
          {l.action}
        </Badge>
      ),
    },
    { key: 'entity', header: 'Entidade', render: (l) => l.entityName },
    { key: 'entityId', header: 'Registo ID', render: (l) => <span className="font-mono text-xs">{l.entityId}</span> },
    { key: 'ip', header: 'IP', render: (l) => l.ipAddress ?? '—' },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">
          Registo de Auditoria (Histórico de Alterações)
        </h2>
        <p className="text-xs text-slate-500">
          Rastreio automático de operações críticas (criação, edição e eliminação) na instituição activa.
        </p>
      </div>

      <DataTable columns={columns} data={logs} keyExtractor={(l) => l.id} />
    </div>
  );
}
