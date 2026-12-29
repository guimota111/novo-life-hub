'use client';

import { useState, useEffect, useMemo, type CSSProperties } from 'react';
import AppShell from '@/components/AppShell';
import { Score, Track, LEVEL_CLASS, level, cx } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';
import {
  Calendar, ChevronLeft, ChevronRight, Flame,
  Droplet, Footprints, BookOpen, Dumbbell, Pill, GraduationCap, Wind,
  Pencil, X, Check, Loader2,
} from 'lucide-react';

// ── Types ─────────────────────────────────────────────────────────────────────

interface DailyData {
  water_ml: number; steps: number; reading_pages: number;
  gym_done: boolean; creatine_done: boolean;
  study_minutes: number; meditation_minutes: number;
}
interface Goals {
  water_ml: number; steps: number; reading_pages: number;
  gym_days_per_week: number; study_minutes: number; meditation_minutes: number;
}

const DEFAULT_GOALS: Goals = {
  water_ml: 4000, steps: 10000, reading_pages: 10,
  gym_days_per_week: 5, study_minutes: 120, meditation_minutes: 10,
};
const emptyDay = (): DailyData => ({
  water_ml: 0, steps: 0, reading_pages: 0,
  gym_done: false, creatine_done: false, study_minutes: 0, meditation_minutes: 0,
});

// ── Habits ────────────────────────────────────────────────────────────────────

const HABITS = [
  { key: 'water',      label: 'Água',       icon: Droplet,       done: (d: DailyData, g: Goals) => d.water_ml >= g.water_ml },
  { key: 'steps',      label: 'Passos',     icon: Footprints,    done: (d: DailyData, g: Goals) => d.steps >= g.steps },
  { key: 'reading',    label: 'Leitura',    icon: BookOpen,      done: (d: DailyData, g: Goals) => d.reading_pages >= g.reading_pages },
  { key: 'gym',        label: 'Academia',   icon: Dumbbell,      done: (d: DailyData, g: Goals) => d.gym_done },
  { key: 'creatine',   label: 'Creatina',   icon: Pill,          done: (d: DailyData, g: Goals) => d.creatine_done },
  { key: 'study',      label: 'Estudo',     icon: GraduationCap, done: (d: DailyData, g: Goals) => d.study_minutes >= g.study_minutes },
  { key: 'meditation', label: 'Meditação',  icon: Wind,          done: (d: DailyData, g: Goals) => d.meditation_minutes >= g.meditation_minutes },
] as const;

// Célula do heatmap: feito = nível cheio (lv4), não feito = vazio (lv0).
const cellLevel = (done: boolean) => LEVEL_CLASS[level(done ? 100 : 0)];

// Ícone pequeno em caixa (linhas do painel lateral).
function MiniIcon({ icon: Icon, on = true }: { icon: React.ElementType; on?: boolean }) {
  return (
    <span className={cx(
      'inline-flex h-7 w-7 shrink-0 items-center justify-center border',
      on ? 'border-ink bg-ink text-paper' : 'border-rule-soft bg-paper text-ink-3',
    )}>
      <Icon size={13} strokeWidth={2.4} />
    </span>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const MONTHS_SHORT = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const MONTHS_FULL  = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

const toKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const todayKey = () => toKey(new Date());

function pct(v: number, g: number) { return g > 0 ? Math.min((v / g) * 100, 100) : 0; }

function calcScore(d: DailyData, g: Goals) {
  return Math.round(
    (pct(d.water_ml, g.water_ml) + pct(d.steps, g.steps) + pct(d.reading_pages, g.reading_pages) +
      (d.gym_done ? 100 : 0) + (d.creatine_done ? 100 : 0) +
      pct(d.study_minutes, g.study_minutes) + pct(d.meditation_minutes, g.meditation_minutes)) / 7
  );
}

// ── Day-of-week short labels (Mon-first) ─────────────────────────────────────
const DOW_LABELS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

// ── Component ─────────────────────────────────────────────────────────────────

export default function CalendarioPage() {
  const { user } = useAuth();
  const [logs, setLogs]   = useState<Record<string, DailyData>>({});
  const [goals, setGoals] = useState<Goals>(DEFAULT_GOALS);
  const [loading, setLoading] = useState(true);

  const now = new Date();
  const [viewYear, setViewYear]   = useState(now.getFullYear());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const [editMode, setEditMode]     = useState(false);
  const [editValues, setEditValues] = useState<DailyData>(emptyDay());
  const [saving, setSaving]         = useState(false);

  const today = useMemo(() => todayKey(), []);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setLoading(true);
      const [logsSnap, goalsSnap] = await Promise.all([
        getDocs(collection(db, 'users', user.uid, 'daily_logs')),
        getDoc(doc(db, 'users', user.uid, 'settings', 'goals')),
      ]);
      const data: Record<string, DailyData> = {};
      logsSnap.forEach(d => { data[d.id] = { ...emptyDay(), ...(d.data() as Partial<DailyData>) }; });
      setLogs(data);
      if (goalsSnap.exists()) setGoals({ ...DEFAULT_GOALS, ...(goalsSnap.data() as Partial<Goals>) });
      setLoading(false);
    };
    load();
  }, [user]);

  // Reset edit mode whenever a different day is selected
  useEffect(() => {
    setEditMode(false);
    setEditValues(selectedDay ? (logs[selectedDay] ?? emptyDay()) : emptyDay());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDay]);

  const startEdit = () => {
    setEditValues(logs[selectedDay!] ?? emptyDay());
    setEditMode(true);
  };

  const cancelEdit = () => setEditMode(false);

  const saveEdit = async () => {
    if (!user || !selectedDay) return;
    setSaving(true);
    try {
      const payload = { ...editValues, updatedAt: new Date() };
      await setDoc(doc(db, 'users', user.uid, 'daily_logs', selectedDay), payload, { merge: true });
      setLogs(prev => ({ ...prev, [selectedDay]: editValues }));
      setEditMode(false);
    } finally {
      setSaving(false);
    }
  };

  // ── Year grid: array of weeks, each week = 7 days (Mon–Sun) ──────────────
  const yearWeeks = useMemo(() => {
    const jan1 = new Date(viewYear, 0, 1);
    const dow   = jan1.getDay();
    const toMonday = dow === 0 ? 6 : dow - 1;

    const dec31    = new Date(viewYear, 11, 31);
    const dec31Dow = dec31.getDay();
    const toSunday = dec31Dow === 0 ? 0 : 7 - dec31Dow;

    const start = new Date(viewYear, 0, 1 - toMonday);
    const end   = new Date(viewYear, 11, 31 + toSunday);

    type Cell = { key: string; isPast: boolean; isToday: boolean } | null;
    const weeks: Cell[][] = [];
    const cursor = new Date(start);

    while (cursor <= end) {
      const week: Cell[] = [];
      for (let d = 0; d < 7; d++) {
        if (cursor.getFullYear() !== viewYear) {
          week.push(null);
        } else {
          const k = toKey(cursor);
          week.push({ key: k, isPast: k <= today, isToday: k === today });
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      weeks.push(week);
    }
    return weeks;
  }, [viewYear, today]);

  // Month label for each week column (first day-of-month in that week)
  const monthLabels = useMemo(
    () => yearWeeks.map(week => {
      const first = week.find(c => c && new Date(c.key + 'T12:00:00').getDate() === 1);
      return first ? MONTHS_SHORT[new Date(first.key + 'T12:00:00').getMonth()] : null;
    }),
    [yearWeeks]
  );

  // Per-habit year completion %
  const yearStats = useMemo(() => {
    const pastKeys = yearWeeks.flat().filter(c => c?.isPast).map(c => c!.key);
    if (!pastKeys.length) return HABITS.map(() => 0);
    return HABITS.map(h =>
      Math.round(pastKeys.filter(k => h.done(logs[k] ?? emptyDay(), goals)).length / pastKeys.length * 100)
    );
  }, [yearWeeks, logs, goals]);

  // Per-habit streaks
  const streaks = useMemo(() => {
    const calcStreak = (done: (d: DailyData) => boolean) => {
      const cursor = new Date(today + 'T12:00:00');
      if (!done(logs[today] ?? emptyDay())) cursor.setDate(cursor.getDate() - 1);
      let count = 0;
      for (let i = 0; i < 365; i++) {
        const k = toKey(cursor);
        if (done(logs[k] ?? emptyDay())) { count++; cursor.setDate(cursor.getDate() - 1); }
        else break;
      }
      return count;
    };
    return HABITS.map(h => calcStreak(d => h.done(d, goals)));
  }, [logs, goals, today]);

  const selectedData  = selectedDay ? (logs[selectedDay] ?? null) : null;
  const selectedScore = selectedData ? calcScore(selectedData, goals) : null;
  const selectedDate  = selectedDay
    ? new Date(selectedDay + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
    : null;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <AppShell
      title="Calendário"
      subtitle="Todos os hábitos, o ano inteiro."
      icon={Calendar}
      right={
        <div className="flex items-center border-2 border-ink">
          <button type="button" onClick={() => setViewYear(y => y - 1)} aria-label="Ano anterior" className="btn-ghost btn-icon border-0">
            <ChevronLeft size={16} />
          </button>
          <span className="num w-16 border-x-2 border-ink py-1 text-center text-base text-ink">{viewYear}</span>
          <button
            type="button"
            onClick={() => setViewYear(y => y + 1)}
            disabled={viewYear >= now.getFullYear()}
            aria-label="Próximo ano"
            className="btn-ghost btn-icon border-0 disabled:cursor-default"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      }
    >
      <div className="grid gap-4 sm:gap-5 2xl:grid-cols-[1fr_288px]">

        {/* Heatmap card */}
        <div className="panel min-w-0">

          {loading ? (
            <div className="space-y-4">
              {HABITS.map(h => (
                <div key={h.key} className="flex items-center gap-4">
                  <div className="h-5 w-20 animate-pulse bg-paper-2" />
                  <div className="h-5 flex-1 animate-pulse bg-paper-2" />
                </div>
              ))}
            </div>
          ) : (
            <div className="heat-fluid -mx-1 overflow-x-auto px-1">
              <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-label text-ink-3 sm:hidden">deslize para o lado →</p>
              <div className="heat-grid min-w-max" style={{ '--heat-weeks': yearWeeks.length, '--heat-side': '180px', '--heat-max': '22px' } as CSSProperties}>

                {/* Month labels row */}
                <div className="mb-2 flex">
                  <div className="sticky left-0 z-10 w-24 shrink-0 bg-paper sm:w-28" />
                  <div className="flex gap-[3px]">
                    {yearWeeks.map((_, wi) => (
                      <div key={wi} className="w-[var(--heat-cell)] shrink-0 whitespace-nowrap font-mono text-[9px] font-semibold uppercase leading-none text-ink-2">
                        {monthLabels[wi] ?? ''}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Day-of-week row (Seg / Qua / Sex only, on the right of first habit) */}
                {/* Embedded in habit rows below */}

                {/* Habit rows */}
                <div className="space-y-1">
                  {HABITS.map((h, hi) => {
                    const Icon = h.icon;
                    return (
                      <div key={h.key} className="flex items-center gap-3">

                        {/* Habit label — fica fixo à esquerda enquanto o heatmap rola no celular */}
                        <div className="sticky left-0 z-10 flex w-24 shrink-0 items-center gap-2 bg-paper sm:w-28">
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center border border-ink bg-paper text-ink">
                            <Icon size={12} strokeWidth={2.4} />
                          </div>
                          <span className="truncate text-xs font-bold text-ink">{h.label}</span>
                        </div>

                        {/* Week columns */}
                        <div className="flex gap-[3px]">
                          {yearWeeks.map((week, wi) => (
                            <div key={wi} className="flex flex-col gap-[3px]">
                              {week.map((cell, di) => {
                                if (!cell) {
                                  return <div key={di} className="h-[var(--heat-cell)] w-[var(--heat-cell)]" />;
                                }
                                const data = logs[cell.key];
                                const done = data ? h.done(data, goals) : false;
                                const isFuture = !cell.isPast;
                                const isSelected = cell.key === selectedDay;
                                return (
                                  <button
                                    key={di}
                                    type="button"
                                    title={`${cell.key}${data ? ` · ${done ? '✓' : '✗'} ${h.label}` : ''}`}
                                    onClick={() => cell.isPast && setSelectedDay(isSelected ? null : cell.key)}
                                    disabled={isFuture}
                                    className={cx(
                                      'cell h-[var(--heat-cell)] w-[var(--heat-cell)] transition-all',
                                      isFuture ? 'lv-future cursor-default' : cellLevel(done),
                                      !isFuture && 'hover:outline hover:outline-1 hover:outline-ink',
                                      (isSelected || cell.isToday) && 'today-ring relative z-[1]',
                                      isSelected && 'outline-low',
                                    )}
                                  />
                                );
                              })}
                            </div>
                          ))}
                        </div>

                        {/* Year % */}
                        <span className="num w-10 shrink-0 text-right text-xs text-ink">
                          {yearStats[hi]}%
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Day labels below (Mon / Wed / Fri) */}
                <div className="mt-2 flex">
                  <div className="sticky left-0 z-10 w-24 shrink-0 bg-paper sm:w-28" />
                  <div className="flex gap-[3px]">
                    {yearWeeks.map((_, wi) => (
                      <div key={wi} className="flex w-[var(--heat-cell)] flex-col gap-[3px]">
                        {[0,1,2,3,4,5,6].map(di => (
                          <div key={di} className="h-[var(--heat-cell)] w-[var(--heat-cell)] text-center font-mono text-[7px] font-semibold leading-[10px] text-ink-2">
                            {wi === 0 && (di === 0 || di === 2 || di === 4) ? DOW_LABELS[di].charAt(0) : ''}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* Legend */}
          <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-rule-soft pt-4 font-mono text-[10px] font-semibold uppercase tracking-label text-ink-2">
            <div className="flex items-center gap-1.5">
              <div className="cell lv0 h-2.5 w-2.5" />
              <span>Não feito</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="cell lv4 h-2.5 w-2.5" />
              <span>Feito</span>
            </div>
            <div className="ml-auto normal-case tracking-normal text-ink-3">
              Clique num quadradinho para ver os detalhes do dia
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <aside className="grid content-start items-start gap-4 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-1">

          {/* Selected day detail / edit */}
          {selectedDay ? (
            <div className="panel">

              {/* Header row */}
              <div className="mb-3 flex items-start justify-between gap-2">
                <p className="label capitalize leading-relaxed">
                  {selectedDate}
                </p>
                {!editMode ? (
                  <button
                    type="button"
                    onClick={startEdit}
                    className="btn btn-sm shrink-0"
                  >
                    <Pencil size={11} />
                    Editar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={cancelEdit}
                    aria-label="Cancelar edição"
                    className="btn btn-icon shrink-0"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {/* Read-only view */}
              {!editMode && (
                <>
                  {selectedData ? (
                    <>
                      <p className="mb-4 flex items-baseline gap-2">
                        <Score>{selectedScore}%</Score>
                        <span className="label-muted">do dia</span>
                      </p>
                      <div className="space-y-2.5">
                        {HABITS.map(h => {
                          const done = h.done(selectedData, goals);
                          const rawVal = (() => {
                            if (h.key === 'water')      return `${selectedData.water_ml} ml`;
                            if (h.key === 'steps')      return selectedData.steps.toLocaleString('pt-BR');
                            if (h.key === 'reading')    return `${selectedData.reading_pages} pág`;
                            if (h.key === 'study')      return `${selectedData.study_minutes} min`;
                            if (h.key === 'meditation') return `${selectedData.meditation_minutes} min`;
                            return null;
                          })();
                          return (
                            <div key={h.key} className="flex items-center gap-2.5">
                              <MiniIcon icon={h.icon} on={done} />
                              <span className={cx('flex-1 text-sm font-semibold', done ? 'text-ink' : 'text-ink-3')}>{h.label}</span>
                              {rawVal
                                ? <span className={cx('num text-xs', done ? 'text-done' : 'text-ink-3')}>{rawVal}</span>
                                : done
                                  ? <Check size={13} strokeWidth={3} className="text-done" />
                                  : <span className="font-mono text-xs text-ink-3">—</span>
                              }
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <p className="mt-1 text-sm font-medium text-ink-2">Sem dados. Clique em Editar para adicionar.</p>
                  )}
                </>
              )}

              {/* Edit form */}
              {editMode && (
                <div className="space-y-2.5">

                  {/* Numeric fields */}
                  {([
                    { key: 'water',      field: 'water_ml',          label: 'Água',      unit: 'ml',  icon: HABITS[0].icon },
                    { key: 'steps',      field: 'steps',             label: 'Passos',    unit: 'pss', icon: HABITS[1].icon },
                    { key: 'reading',    field: 'reading_pages',     label: 'Leitura',   unit: 'pág', icon: HABITS[2].icon },
                    { key: 'study',      field: 'study_minutes',     label: 'Estudo',    unit: 'min', icon: HABITS[5].icon },
                    { key: 'meditation', field: 'meditation_minutes',label: 'Meditação', unit: 'min', icon: HABITS[6].icon },
                  ] as const).map(({ field, label, unit, icon }) => (
                    <div key={field} className="flex items-center gap-2">
                      <MiniIcon icon={icon} />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{label}</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          value={editValues[field] as number}
                          onChange={e => setEditValues(v => ({ ...v, [field]: Math.max(0, Number(e.target.value)) }))}
                          className="input w-16 px-2 py-1 text-right font-mono"
                        />
                        <span className="label-muted w-8">{unit}</span>
                      </div>
                    </div>
                  ))}

                  {/* Boolean toggles */}
                  {([
                    { field: 'gym_done',      label: 'Academia', icon: HABITS[3].icon },
                    { field: 'creatine_done',  label: 'Creatina', icon: HABITS[4].icon },
                  ] as const).map(({ field, label, icon }) => {
                    const val = editValues[field] as boolean;
                    return (
                      <div key={field} className="flex items-center gap-2">
                        <MiniIcon icon={icon} on={val} />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{label}</span>
                        <button
                          type="button"
                          onClick={() => setEditValues(v => ({ ...v, [field]: !val }))}
                          className={cx('btn-sm', val ? 'btn-done' : 'btn text-ink-2')}
                        >
                          {val ? <><Check size={10} strokeWidth={3} /> Feito</> : 'Não feito'}
                        </button>
                      </div>
                    );
                  })}

                  {/* Save / Cancel */}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={saveEdit}
                      disabled={saving}
                      className="btn-solid flex-1"
                    >
                      {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                      {saving ? 'Salvando…' : 'Salvar'}
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      disabled={saving}
                      className="btn"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

            </div>
          ) : (
            <div className="rounded-card border border-dashed border-ink bg-paper-2 p-6 text-center">
              <span className="text-[13px] font-bold text-ink-3">Clique num dia para ver os detalhes</span>
            </div>
          )}

          {/* Streaks */}
          <div className="panel">
            <div className="panel-title">
              <span className="inline-flex items-center gap-2"><Flame size={13} strokeWidth={2.4} /> Sequências atuais</span>
            </div>
            <div className="space-y-2.5">
              {HABITS.map((h, idx) => {
                const streak = streaks[idx];
                return (
                  <div key={h.key} className="flex items-center gap-2.5">
                    <MiniIcon icon={h.icon} on={streak > 0} />
                    <span className="flex-1 text-sm font-semibold text-ink">{h.label}</span>
                    <div className={cx('inline-flex items-center gap-1', streak > 0 ? 'text-ink' : 'text-ink-3')}>
                      {streak > 0 && <Flame size={11} strokeWidth={2.4} />}
                      <span className="num text-sm">
                        {streak}d
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Year stats */}
          <div className="panel">
            <p className="label-muted mb-4">
              Taxa de conclusão em {viewYear}
            </p>
            <div className="space-y-3">
              {HABITS.map((h, idx) => {
                const Icon = h.icon;
                return (
                  <div key={h.key}>
                    <div className="mb-1 flex items-center gap-2">
                      <Icon size={11} strokeWidth={2.4} className="text-ink" />
                      <span className="flex-1 text-xs font-semibold text-ink-2">{h.label}</span>
                      <span className="num text-xs text-ink">{yearStats[idx]}%</span>
                    </div>
                    <Track pct={yearStats[idx]} />
                  </div>
                );
              })}
            </div>
          </div>

        </aside>
      </div>
    </AppShell>
  );
}
