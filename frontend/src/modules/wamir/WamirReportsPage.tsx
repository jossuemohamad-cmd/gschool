import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, Printer } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import type { WamirStudentItem } from './wamir.types';

export function WamirReportsPage(): JSX.Element {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [selectedStudentId, setSelectedStudentId] = useState('');

  const { data: students = [] } = useQuery({
    queryKey: ['wamir', 'students'],
    queryFn: () => apiFetch<WamirStudentItem[]>('/wamir/students'),
  });

  return (
    <div className="space-y-6">
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
        <p className="text-sm text-slate-700 font-medium">
          Central de Relatórios Oficiais — Impressão exclusivamente em formato PDF A4.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Relatórios Gerais */}
        <div className="border border-slate-300 rounded-lg p-5 bg-white space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <FileText className="w-5 h-5 text-blue-600" />
            <h3 className="text-base font-semibold text-slate-900">Relatórios Gerais (PDF A4)</h3>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div>
                <p className="text-sm font-medium text-slate-900">Fecho de Caixa Diário</p>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 h-8 px-2 rounded border border-slate-300 text-xs" />
              </div>
              <Button variant="primary" onClick={() => void downloadAuthenticatedFile(`/wamir/treasury/reports/daily?format=pdf&date=${date}`)}>
                <Printer className="w-4 h-4" />
                <span>Gerar PDF A4</span>
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div>
                <p className="text-sm font-medium text-slate-900">Relatório Mensal Consolidado</p>
                <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="mt-1 h-8 px-2 rounded border border-slate-300 text-xs" />
              </div>
              <Button variant="primary" onClick={() => void downloadAuthenticatedFile(`/wamir/treasury/reports/monthly?format=pdf&month=${month}`)}>
                <Printer className="w-4 h-4" />
                <span>Gerar PDF A4</span>
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div>
                <p className="text-sm font-medium text-slate-900">Relatório Anual / Por Categoria / Por Turma</p>
                <input type="number" value={year} onChange={(e) => setYear(e.target.value)} className="mt-1 h-8 w-24 px-2 rounded border border-slate-300 text-xs" />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" className="h-9 text-xs" onClick={() => void downloadAuthenticatedFile(`/wamir/treasury/reports/annual?format=pdf&year=${year}`)}>
                  Anual A4
                </Button>
                <Button variant="primary" className="h-9 text-xs" onClick={() => void downloadAuthenticatedFile(`/wamir/treasury/reports/by-class?format=pdf&year=${year}`)}>
                  Por Turma A4
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-900">Lote de Crachás (10 por folha A4)</p>
              <Button variant="primary" onClick={() => void downloadAuthenticatedFile('/wamir/students/cards/batch')}>
                <Printer className="w-4 h-4" />
                <span>Imprimir 10/A4</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Relatórios Individuais por Aluno */}
        <div className="border border-slate-300 rounded-lg p-5 bg-white space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <FileText className="w-5 h-5 text-blue-600" />
            <h3 className="text-base font-semibold text-slate-900">Documentos &amp; Relatórios Individuais (PDF A4)</h3>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Seleccionar Aluno</label>
            <select value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)} className="w-full h-10 px-3 rounded border border-slate-300 bg-white text-sm">
              <option value="">Escolha um aluno...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.studentCode} — {s.fullName}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <Button
              variant="primary"
              disabled={!selectedStudentId}
              onClick={() => void downloadAuthenticatedFile(`/wamir/students/${selectedStudentId}/card`)}
            >
              Crachá Individual A4
            </Button>
            <Button
              variant="primary"
              disabled={!selectedStudentId}
              onClick={() => void downloadAuthenticatedFile(`/wamir/students/${selectedStudentId}/document?type=FREQUENCY`)}
            >
              Declaração de Frequência A4
            </Button>
            <Button
              variant="primary"
              disabled={!selectedStudentId}
              onClick={() => void downloadAuthenticatedFile(`/wamir/students/${selectedStudentId}/document?type=INTERNSHIP`)}
            >
              Declaração de Estágio A4
            </Button>
            <Button
              variant="primary"
              disabled={!selectedStudentId}
              onClick={() => void downloadAuthenticatedFile(`/wamir/students/${selectedStudentId}/document?type=CERTIFICATE`)}
            >
              Certificado de Conclusão A4
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
