'use client';

import { useMemo, useState } from 'react';
import ExerciseProgressChart from '@/components/ExerciseProgressChart';
import { Panel, StatTile, cx } from '@/components/ui';
import {
  computePRs, exerciseHistory, fmtDatePt, fmtGroups, fmtKg, MUSCLE_GROUPS,
  type ExerciseDoc, type MuscleGroup, type WorkoutData,
} from '@/lib/workouts';
import { ChevronDown, ChevronUp, Search, Trophy } from 'lucide-react';

// Catálogo de exercícios: filtro por grupo, busca, grupo muscular editável, e o
// detalhe com gráfico de progressão + PR + 1RM estimado.

interface Props {
  data: WorkoutData;
  onGroupChange: (key: string, group: MuscleGroup) => void | Promise<void>;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function ExerciseCatalog({ data, onGroupChange }: Props) {
  const [group, setGroup] = useState<MuscleGroup | 'todos'>('todos');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);

  const prs = useMemo(() => computePRs(data.sessions), [data.sessions]);

  const rows = useMemo(() => {
    const q = norm(search.trim());
    return [...data.exercises]
      .filter(e => group === 'todos' || e.muscleGroup === group)
      .filter(e => !q || norm(e.name).includes(q))
      .sort((a, b) => {
        const la = prs.get(a.key)?.lastDate ?? '';
        const lb = prs.get(b.key)?.lastDate ?? '';
        return lb.localeCompare(la) || a.name.localeCompare(b.name);
      });
  }, [data.exercises, group, search, prs]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of data.exercises) m.set(e.muscleGroup, (m.get(e.muscleGroup) ?? 0) + 1);
    return m;
  }, [data.exercises]);

  return (
    <div className="space-y-4">
      <Panel>
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar exercício"
            className="input pl-9"
          />
        </div>
        {/* filtro por grupo: controle segmentado, rolável no celular */}
        <div className="-mx-1 mt-3 overflow-x-auto px-1 pb-1">
          <div className="seg" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={group === 'todos'}
              onClick={() => setGroup('todos')}
              className={cx(group === 'todos' && 'active')}
            >
              Todos · {data.exercises.length}
            </button>
            {MUSCLE_GROUPS.map(g => (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={group === g.id}
                onClick={() => setGroup(g.id)}
                className={cx(group === g.id && 'active')}
              >
                {g.label} · {counts.get(g.id) ?? 0}
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {rows.length === 0 ? (
        <div className="hatch border border-ink p-5 text-center">
          <p className="inline-block bg-paper px-3 py-1 text-sm text-ink-2">
            {data.exercises.length === 0 ? 'Nenhum exercício ainda — importe uma exportação do SmartGym.' : 'Nada com esse filtro.'}
          </p>
        </div>
      ) : (
        <Panel className="p-0 sm:p-0">
          <div className="divide-y divide-rule-soft">
            {rows.map(e => {
              const pr = prs.get(e.key);
              const open = selected === e.key;
              return (
                <div key={e.key}>
                  <div className="flex items-center gap-2 p-3 sm:p-4">
                    <button type="button" onClick={() => setSelected(open ? null : e.key)} className="min-w-0 flex-1 text-left">
                      <p className="truncate font-bold text-ink">{e.name}</p>
                      <p className="font-mono text-[11px] text-ink-2">
                        {pr
                          ? <>{pr.sessions} {pr.sessions === 1 ? 'sessão' : 'sessões'} · última {fmtDatePt(pr.lastDate)}{pr.weight > 0 && <> · recorde <span className="font-semibold text-ink">{fmtKg(pr.weight)} × {pr.reps}</span></>}</>
                          : 'só na ficha, nunca registrado'}
                      </p>
                    </button>
                    <GroupSelect value={e.muscleGroup} onChange={g => onGroupChange(e.key, g)} />
                    <button type="button" onClick={() => setSelected(open ? null : e.key)} className="btn-ghost btn-icon" aria-label={open ? 'Fechar' : 'Abrir'}>
                      {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                  </div>
                  {open && <ExerciseDetail exercise={e} data={data} />}
                </div>
              );
            })}
          </div>
        </Panel>
      )}
    </div>
  );
}

function GroupSelect({ value, onChange }: { value: MuscleGroup; onChange: (g: MuscleGroup) => void }) {
  // Grupo muscular como etiqueta de tinta: sem cor por categoria.
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value as MuscleGroup)}
      title="Grupo muscular"
      className="tag shrink-0 cursor-pointer appearance-none bg-paper py-1 focus:outline-none focus:shadow-hard-sm"
    >
      {MUSCLE_GROUPS.map(g => <option key={g.id} value={g.id} className="bg-paper text-ink">{g.label}</option>)}
    </select>
  );
}

function ExerciseDetail({ exercise, data }: { exercise: ExerciseDoc; data: WorkoutData }) {
  const history = useMemo(() => exerciseHistory(data.sessions, exercise.key), [data.sessions, exercise.key]);
  const pr = useMemo(() => computePRs(data.sessions).get(exercise.key), [data.sessions, exercise.key]);
  const hasLoad = history.some(p => p.weight > 0);
  const unit: 'kg' | 'reps' = hasLoad ? 'kg' : 'reps';
  const last = history[history.length - 1];
  const recent = [...history].reverse().slice(0, 6);

  return (
    <div className="border-t-2 border-ink bg-paper-2 p-3 sm:p-4">
      {history.length > 0 && pr && (
        <div className="mb-4 grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
          <StatTile label="Recorde" value={hasLoad ? `${fmtKg(pr.weight)} × ${pr.reps}` : `${Math.max(...history.map(p => p.reps))} reps`} sub={hasLoad ? fmtDatePt(pr.date, true) : undefined} icon={Trophy} tone="done" className="bg-paper" />
          <StatTile label="1RM estimado" value={hasLoad && pr.e1rm > 0 ? fmtKg(Math.round(pr.e1rm)) : '—'} sub={hasLoad && pr.e1rm > 0 ? `Epley · ${fmtDatePt(pr.e1rmDate)}` : undefined} className="bg-paper" />
          <StatTile label="Último" value={last ? (hasLoad ? `${fmtKg(last.weight)} × ${last.reps}` : `${last.reps} reps`) : '—'} sub={last ? fmtDatePt(last.date, true) : undefined} className="bg-paper" />
        </div>
      )}

      <ExerciseProgressChart points={history} unit={unit} prDate={hasLoad ? pr?.date : undefined} />

      {recent.length > 0 && (
        <div className="mt-4">
          <p className="label-muted mb-1">Últimas sessões</p>
          <div className="divide-y divide-rule-soft border-t border-rule-soft">
            {recent.map(p => (
              <div key={p.sessionId} className="flex items-baseline justify-between gap-3 py-1.5 font-mono text-xs">
                <span className="shrink-0 text-ink-2">{fmtDatePt(p.date, true)}</span>
                <span className="min-w-0 flex-1 truncate text-ink-3">{p.templateName}</span>
                <span className="min-w-0 max-w-[60%] text-right font-semibold text-ink">{fmtGroups(p.performed)}</span>
                {pr && p.date === pr.date && hasLoad && <Trophy size={12} className="shrink-0 text-done" />}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
