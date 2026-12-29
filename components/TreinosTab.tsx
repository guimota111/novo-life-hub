'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import ExerciseCatalog from '@/components/ExerciseCatalog';
import WorkoutImport from '@/components/WorkoutImport';
import WorkoutLogForm from '@/components/WorkoutLogForm';
import { Panel, PanelTitle, Seg, StatTile, IconBox, cx } from '@/components/ui';
import {
  fmtDatePt, fmtGroups, fmtKg, loadWorkoutData, prEvents, updateExerciseGroup,
  type MuscleGroup, type WorkoutData, type WorkoutSessionDoc,
} from '@/lib/workouts';
import {
  Activity, ChevronDown, ChevronUp, Dumbbell, FileDown, Loader2, PenLine, Smartphone, Trophy, Upload,
} from 'lucide-react';

// Aba "Treinos" da página de exercícios: resumo, registro manual, catálogo e importação.

type View = 'resumo' | 'registrar' | 'exercicios' | 'importar';

const VIEWS: { id: View; label: string; Icon: typeof Activity }[] = [
  { id: 'resumo',     label: 'Resumo',     Icon: Activity },
  { id: 'registrar',  label: 'Registrar',  Icon: PenLine },
  { id: 'exercicios', label: 'Exercícios', Icon: Dumbbell },
  { id: 'importar',   label: 'Importar',   Icon: Upload },
];

const EMPTY: WorkoutData = { templates: [], exercises: [], sessions: [] };

const monthKeyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

// Etiqueta de conclusão por estado: >=90% feito, >=70% parcial, abaixo = baixo.
const completionCls = (c: number) =>
  c >= 0.9 ? 'tag-done' : c >= 0.7 ? 'tag-part' : 'tag-low';

interface Props {
  // dias que passaram a ter treino — a aba Academia atualiza o calendário
  onGymDaysChanged?: (dates: string[]) => void;
}

export default function TreinosTab({ onGymDaysChanged }: Props) {
  const { user } = useAuth();
  const [view, setView] = useState<View>('resumo');
  const [data, setData] = useState<WorkoutData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [limit, setLimit] = useState(15);
  const [openId, setOpenId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!user) return;
    setData(await loadWorkoutData(db, user.uid));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    reload().finally(() => setLoading(false));
  }, [user, reload]);

  const onImported = async (dates: string[]) => { await reload(); onGymDaysChanged?.(dates); setView('resumo'); };
  const onSaved = async (s: WorkoutSessionDoc) => { await reload(); onGymDaysChanged?.([s.date]); };
  const onGroupChange = async (key: string, group: MuscleGroup) => {
    if (!user) return;
    setData(d => ({ ...d, exercises: d.exercises.map(e => e.key === key ? { ...e, muscleGroup: group } : e) }));
    await updateExerciseGroup(db, user.uid, key, group);
  };

  // ── Resumo ────────────────────────────────────────────────────────────────
  const nameOf = useMemo(() => new Map(data.exercises.map(e => [e.key, e.name])), [data.exercises]);
  const summary = useMemo(() => {
    const mk = monthKeyOf(new Date());
    const inMonth = data.sessions.filter(s => s.date.startsWith(mk));
    const avg = inMonth.length ? inMonth.reduce((a, s) => a + s.completion, 0) / inMonth.length : 0;
    const events = prEvents(data.sessions);
    const prsMonth = events.filter(e => e.date.startsWith(mk)).length;
    const last = data.sessions[0] ?? null;   // já vem em ordem decrescente
    return { inMonth: inMonth.length, avg, prsMonth, last, events: events.slice(0, 6) };
  }, [data.sessions]);

  const empty = !loading && data.sessions.length === 0 && data.templates.length === 0;

  return (
    <div className="space-y-4">
      {/* sub-navegação */}
      <div className="overflow-x-auto">
        <Seg
          grow
          value={view}
          onChange={setView}
          className="min-w-full [&>button]:px-1.5 sm:[&>button]:px-3"
          options={VIEWS.map(v => ({
            value: v.id,
            label: (
              <span className="inline-flex items-center justify-center gap-1.5">
                <v.Icon size={13} className="hidden sm:inline" /> {v.label}
              </span>
            ),
          }))}
        />
      </div>

      {loading ? (
        <div className="flex h-40 items-center justify-center">
          <Loader2 size={24} className="animate-spin text-ink" />
        </div>
      ) : view === 'registrar' ? (
        <WorkoutLogForm data={data} onSaved={onSaved} onDataChanged={reload} />
      ) : view === 'exercicios' ? (
        <ExerciseCatalog data={data} onGroupChange={onGroupChange} />
      ) : view === 'importar' ? (
        <WorkoutImport existing={data} onImported={onImported} />
      ) : empty ? (
        <Panel className="text-center sm:p-10">
          <IconBox icon={Smartphone} size={18} className="mx-auto mb-3" />
          <p className="text-lg font-bold text-ink">Nenhum treino ainda</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">
            Exporte seus treinos no SmartGym (o email com FICHAS e HISTÓRICO) e importe aqui. As fichas, o histórico
            inteiro e os recordes entram de uma vez.
          </p>
          <button type="button" onClick={() => setView('importar')} className="btn-solid mt-5">
            <FileDown size={14} /> Importar exportação
          </button>
        </Panel>
      ) : (
        <>
          {/* tiles do mês */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-4">
            <StatTile label="Treinos no mês"  value={String(summary.inMonth)} icon={Dumbbell} />
            <StatTile label="Conclusão média" value={summary.inMonth ? `${Math.round(summary.avg * 100)}%` : '—'} icon={Activity} />
            <StatTile label="Recordes no mês" value={String(summary.prsMonth)} icon={Trophy} tone={summary.prsMonth > 0 ? 'done' : undefined} />
            <StatTile label="Último treino"   value={summary.last ? fmtDatePt(summary.last.date) : '—'} icon={PenLine} sub={summary.last?.templateName} />
          </div>

          <div className="grid items-start gap-4 2xl:grid-cols-2 2xl:[&>:only-child]:col-span-2">
          {/* recordes recentes */}
          {summary.events.length > 0 && (
            <Panel>
              <PanelTitle icon={Trophy}>Recordes recentes</PanelTitle>
              <div className="divide-y divide-rule-soft">
                {summary.events.map(e => (
                  <div key={`${e.date}-${e.key}`} className="flex items-center gap-3 py-1.5 text-sm">
                    <Trophy size={14} className="shrink-0 text-done" />
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">{nameOf.get(e.key) ?? e.name}</span>
                    <span className="shrink-0 font-mono text-xs text-ink-2">{fmtKg(e.prev)} →</span>
                    <span className="num shrink-0 text-ink">{fmtKg(e.weight)}</span>
                    <span className="shrink-0 font-mono text-xs text-ink-2">{fmtDatePt(e.date)}</span>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {/* sessões */}
          <Panel>
            <PanelTitle>Sessões</PanelTitle>
            <div className="divide-y divide-rule-soft">
              {data.sessions.slice(0, limit).map(s => {
                const open = openId === s.id;
                const skipped = s.exercises.filter(e => e.performed.length === 0).length;
                return (
                  <div key={s.id}>
                    <button type="button" onClick={() => setOpenId(open ? null : s.id)} className="flex w-full items-center gap-3 py-3 text-left">
                      <div className="w-12 shrink-0 border-2 border-ink py-1 text-center">
                        <p className="num text-base leading-none text-ink">{s.date.slice(8)}</p>
                        <p className="font-mono text-[9px] uppercase text-ink-2">{fmtDatePt(s.date).split(' ')[1]} {s.date.slice(2, 4)}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-ink">{s.templateName}</p>
                        <p className="font-mono text-[11px] text-ink-2">
                          {s.setsDone}/{s.setsPrescribed} séries{skipped ? ` · ${skipped} ${skipped === 1 ? 'pulado' : 'pulados'}` : ''}
                          {s.source === 'manual' ? ' · à mão' : ''}
                        </p>
                      </div>
                      <span className={cx('shrink-0', completionCls(s.completion))}>
                        {Math.round(s.completion * 100)}%
                      </span>
                      {open ? <ChevronUp size={16} className="shrink-0 text-ink-2" /> : <ChevronDown size={16} className="shrink-0 text-ink-2" />}
                    </button>
                    {open && (
                      <div className="inset mb-3 space-y-1">
                        {s.exercises.map(e => (
                          <div key={e.key} className="flex items-baseline justify-between gap-3 text-xs">
                            <span className={cx('min-w-0 flex-1 truncate', e.performed.length ? 'text-ink' : 'text-ink-3 line-through')}>{e.name}</span>
                            <span className={cx('min-w-0 max-w-[65%] text-right font-mono', e.performed.length ? 'text-ink' : 'text-ink-3')}>
                              {e.performed.length ? fmtGroups(e.performed) : 'pulado'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {data.sessions.length > limit && (
              <button type="button" onClick={() => setLimit(l => l + 30)} className="btn mt-3 w-full">
                Mostrar mais ({data.sessions.length - limit} restantes)
              </button>
            )}
          </Panel>
          </div>
        </>
      )}
    </div>
  );
}
