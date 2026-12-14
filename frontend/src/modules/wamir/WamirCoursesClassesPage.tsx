import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch } from '../../lib/api';
import { formatCurrencyMT } from '../../utils/formatters';
import type { WamirClassItem, WamirCourseItem } from './wamir.types';

export function WamirCoursesClassesPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'courses' | 'classes'>('courses');
  const [filterCourseId, setFilterCourseId] = useState('');

  // Course modal state
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<WamirCourseItem | null>(null);
  const [courseName, setCourseName] = useState('');
  const [courseFee, setCourseFee] = useState('1550.00');
  const [courseDuration, setCourseDuration] = useState('');

  // Class modal state
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<WamirClassItem | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [className, setClassName] = useState('');
  const [classShift, setClassShift] = useState('Manhã');
  const [academicYear, setAcademicYear] = useState(String(new Date().getFullYear()));
  const [monthlyFee, setMonthlyFee] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: courses = [] } = useQuery({
    queryKey: ['wamir', 'courses'],
    queryFn: () => apiFetch<WamirCourseItem[]>('/wamir/courses'),
  });

  const { data: classes = [] } = useQuery({
    queryKey: ['wamir', 'classes', filterCourseId],
    queryFn: () =>
      apiFetch<WamirClassItem[]>(
        `/wamir/classes${filterCourseId ? `?courseId=${encodeURIComponent(filterCourseId)}` : ''}`,
      ),
  });

  const saveCourseMutation = useMutation({
    mutationFn: () =>
      editingCourse
        ? apiFetch(`/wamir/courses/${editingCourse.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              name: courseName,
              monthlyTuitionFee: courseFee,
              durationMonths: courseDuration ? Number.parseInt(courseDuration, 10) : null,
            }),
          })
        : apiFetch('/wamir/courses', {
            method: 'POST',
            body: JSON.stringify({
              name: courseName,
              monthlyTuitionFee: courseFee,
              durationMonths: courseDuration ? Number.parseInt(courseDuration, 10) : undefined,
            }),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
      setCourseModalOpen(false);
      setEditingCourse(null);
      setCourseName('');
      setCourseDuration('');
      setErrorMsg(null);
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const saveClassMutation = useMutation({
    mutationFn: () =>
      editingClass
        ? apiFetch(`/wamir/classes/${editingClass.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              courseId: selectedCourseId,
              name: className,
              shift: classShift || null,
              academicYear: Number.parseInt(academicYear, 10),
              monthlyTuitionFee: monthlyFee || undefined,
            }),
          })
        : apiFetch('/wamir/classes', {
            method: 'POST',
            body: JSON.stringify({
              courseId: selectedCourseId,
              name: className,
              shift: classShift || undefined,
              academicYear: Number.parseInt(academicYear, 10),
              monthlyTuitionFee: monthlyFee || undefined,
            }),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
      setClassModalOpen(false);
      setEditingClass(null);
      setClassName('');
      setMonthlyFee('');
      setErrorMsg(null);
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const courseColumns: Array<ColumnDef<WamirCourseItem>> = [
    {
      key: 'name',
      header: 'Curso',
      render: (c) => <span className="font-medium text-slate-900">{c.name}</span>,
    },
    {
      key: 'fee',
      header: 'Propina Mensal',
      align: 'right',
      render: (c) => formatCurrencyMT(c.monthlyTuitionFee),
    },
    {
      key: 'duration',
      header: 'Duração',
      render: (c) => (c.durationMonths ? `${c.durationMonths} meses` : '—'),
    },
    {
      key: 'classesCount',
      header: 'Turmas',
      align: 'center',
      render: (c) => c._count?.classes ?? 0,
    },
    {
      key: 'status',
      header: 'Estado',
      render: (c) => (
        <Badge variant={c.active ? 'success' : 'neutral'}>
          {c.active ? 'Activo' : 'Inactivo'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (c) => (
        <Button
          variant="secondary"
          className="h-8 px-2.5 text-xs"
          onClick={() => {
            setEditingCourse(c);
            setCourseName(c.name);
            setCourseFee(c.monthlyTuitionFee);
            setCourseDuration(c.durationMonths ? String(c.durationMonths) : '');
            setErrorMsg(null);
          }}
        >
          <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Editar</span>
        </Button>
      ),
    },
  ];

  const classColumns: Array<ColumnDef<WamirClassItem>> = [
    {
      key: 'course',
      header: 'Curso',
      render: (c) => <span className="font-medium text-slate-900">{c.course?.name ?? '—'}</span>,
    },
    {
      key: 'name',
      header: 'Turma',
      render: (c) => <span className="whitespace-nowrap font-medium">{c.name}</span>,
    },
    {
      key: 'shift',
      header: 'Turno',
      render: (c) => c.shift ?? '—',
    },
    {
      key: 'year',
      header: 'Ano Lectivo',
      align: 'center',
      render: (c) => c.academicYear,
    },
    {
      key: 'students',
      header: 'Alunos',
      align: 'center',
      render: (c) => c._count?.students ?? 0,
    },
    {
      key: 'fee',
      header: 'Propina Mensal',
      align: 'right',
      render: (c) => formatCurrencyMT(c.monthlyTuitionFee),
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (c) => (
        <Button
          variant="secondary"
          className="h-8 px-2.5 text-xs"
          onClick={() => {
            setEditingClass(c);
            setSelectedCourseId(c.courseId);
            setClassName(c.name);
            setClassShift(c.shift ?? 'Manhã');
            setAcademicYear(String(c.academicYear));
            setMonthlyFee(c.monthlyTuitionFee);
            setErrorMsg(null);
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
          <h2 className="text-base font-semibold text-slate-900">Cursos &amp; Turmas</h2>
          <p className="text-xs text-slate-500">
            {courses.length} curso(s) e {classes.length} turma(s) configurada(s).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setEditingCourse(null);
              setCourseName('');
              setCourseFee('1550.00');
              setCourseDuration('');
              setErrorMsg(null);
              setCourseModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Novo Curso</span>
          </Button>
          <Button
            onClick={() => {
              const firstCourse = courses[0];
              setEditingClass(null);
              setSelectedCourseId(firstCourse?.id ?? '');
              setClassName('');
              setClassShift('Manhã');
              setAcademicYear(String(new Date().getFullYear()));
              setMonthlyFee(firstCourse?.monthlyTuitionFee ?? '');
              setErrorMsg(null);
              setClassModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Nova Turma</span>
          </Button>
        </div>
      </div>

      <div className="border-b border-slate-200 flex items-center gap-6">
        <button
          type="button"
          onClick={() => setActiveTab('courses')}
          className={`pb-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'courses'
              ? 'border-[#1A2942] text-[#1A2942]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Cursos ({courses.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('classes')}
          className={`pb-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'classes'
              ? 'border-[#1A2942] text-[#1A2942]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Turmas ({classes.length})
        </button>
      </div>

      {activeTab === 'courses' ? (
        <DataTable
          columns={courseColumns}
          data={courses}
          keyExtractor={(c) => c.id}
          emptyMessage="Nenhum curso registado."
        />
      ) : (
        <DataTable
          columns={classColumns}
          data={classes}
          keyExtractor={(c) => c.id}
          emptyMessage="Nenhuma turma registada."
          filters={
            <select
              value={filterCourseId}
              onChange={(e) => setFilterCourseId(e.target.value)}
              className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Filtrar turmas por curso"
            >
              <option value="">Todos os Cursos</option>
              {courses.map((cr) => (
                <option key={cr.id} value={cr.id}>
                  {cr.name}
                </option>
              ))}
            </select>
          }
        />
      )}

      <Modal
        open={courseModalOpen || Boolean(editingCourse)}
        onClose={() => {
          setCourseModalOpen(false);
          setEditingCourse(null);
          setErrorMsg(null);
        }}
        title={editingCourse ? 'Editar Curso' : 'Criar Novo Curso'}
      >
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            saveCourseMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Nome do Curso"
            placeholder="Ex.: Informática"
            value={courseName}
            onChange={(e) => setCourseName(e.target.value)}
            required
          />
          <Input
            label="Propina Mensal Padrão (MT)"
            type="number"
            step="0.01"
            placeholder="Ex.: 1550.00"
            value={courseFee}
            onChange={(e) => setCourseFee(e.target.value)}
            required
          />
          <Input
            label="Duração em Meses (Opcional)"
            type="number"
            min={1}
            max={120}
            placeholder="Ex.: 6"
            value={courseDuration}
            onChange={(e) => setCourseDuration(e.target.value)}
          />
          {errorMsg ? (
            <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setCourseModalOpen(false);
                setEditingCourse(null);
                setErrorMsg(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saveCourseMutation.isPending}>
              Guardar Curso
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={classModalOpen || Boolean(editingClass)}
        onClose={() => {
          setClassModalOpen(false);
          setEditingClass(null);
          setErrorMsg(null);
        }}
        title={editingClass ? 'Editar Turma' : 'Criar Nova Turma'}
      >
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            saveClassMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Curso</label>
            <select
              value={selectedCourseId}
              onChange={(e) => {
                const nextCourseId = e.target.value;
                setSelectedCourseId(nextCourseId);
                const found = courses.find((cr) => cr.id === nextCourseId);
                if (found && !editingClass) {
                  setMonthlyFee(found.monthlyTuitionFee);
                }
              }}
              required
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Seleccionar curso...</option>
              {courses.map((cr) => (
                <option key={cr.id} value={cr.id}>
                  {cr.name} ({formatCurrencyMT(cr.monthlyTuitionFee)}/mês)
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nome da Turma (ex.: Turma A)"
              placeholder="Ex.: Turma A"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              required
            />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Turno</label>
              <select
                value={classShift}
                onChange={(e) => setClassShift(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="Manhã">Manhã</option>
                <option value="Tarde">Tarde</option>
                <option value="Noite">Noite</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Ano Lectivo"
              type="number"
              placeholder="Ex.: 2026"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              required
            />
            <Input
              label="Propina Mensal (MT) — herdada do curso"
              type="number"
              step="0.01"
              placeholder="Herdada do curso"
              value={monthlyFee}
              onChange={(e) => setMonthlyFee(e.target.value)}
            />
          </div>
          {errorMsg ? (
            <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setClassModalOpen(false);
                setEditingClass(null);
                setErrorMsg(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saveClassMutation.isPending}>
              Guardar Turma
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
