import type { ReactNode } from 'react';
import { FileSpreadsheet, FileText, Search } from 'lucide-react';
import { Button } from './Button';

export interface ColumnDef<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  columns: Array<ColumnDef<T>>;
  data: T[];
  keyExtractor: (row: T) => string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  filters?: ReactNode;
  onExportPdf?: () => void;
  onExportExcel?: () => void;
  emptyMessage?: string;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Pesquisar...',
  filters,
  onExportPdf,
  onExportExcel,
  emptyMessage = 'Nenhum registo encontrado.',
  page,
  totalPages,
  onPageChange,
}: DataTableProps<T>): JSX.Element {
  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
      {(onSearchChange || filters || onExportPdf || onExportExcel) && (
        <div className="p-4 border-b border-slate-200 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center flex-1">
            {onSearchChange ? (
              <div className="relative w-full sm:max-w-xs">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  strokeWidth={1.75}
                />
                <input
                  type="text"
                  value={searchValue ?? ''}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-900 focus:ring-1 focus:ring-blue-900"
                />
              </div>
            ) : null}
            {filters}
          </div>

          {(onExportPdf || onExportExcel) && (
            <div className="flex items-center gap-2">
              {onExportPdf ? (
                <Button variant="primary" onClick={onExportPdf}>
                  <FileText className="w-4 h-4" strokeWidth={1.75} />
                  <span>Exportar PDF</span>
                </Button>
              ) : null}
              {onExportExcel ? (
                <Button variant="secondary" onClick={onExportExcel}>
                  <FileSpreadsheet className="w-4 h-4" strokeWidth={1.75} />
                  <span>Exportar Excel</span>
                </Button>
              ) : null}
            </div>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse border border-slate-300">
          <thead className="bg-slate-200/90 text-slate-800 text-xs font-semibold uppercase">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 whitespace-nowrap border border-slate-300 ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-sm text-slate-500 border border-slate-300"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((row) => (
                <tr
                  key={keyExtractor(row)}
                  className="hover:bg-slate-50 text-sm text-slate-800"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3 border border-slate-300 ${
                        col.align === 'right'
                          ? 'text-right tabular-nums whitespace-nowrap'
                          : col.align === 'center'
                            ? 'text-center whitespace-nowrap'
                            : 'text-left'
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {page && totalPages && totalPages > 1 && onPageChange ? (
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            Página {page} de {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="h-8 px-3 text-xs"
            >
              Anterior
            </Button>
            <Button
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="h-8 px-3 text-xs"
            >
              Seguinte
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
