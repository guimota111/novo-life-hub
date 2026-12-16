'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import TamagochiCompanion from '@/components/TamagochiCompanion';
import { Score, Seg, Track, barState, IconBox, cx, StatTile } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { useToday } from '@/lib/useToday';
import {
  collection, doc, setDoc, increment as fsIncrement, onSnapshot, getDoc, getDocs,
  query, where, documentId,
} from 'firebase/firestore';
import {
  Droplet, Footprints, BookOpen, Dumbbell, Pill, GraduationCap,
  Settings, Check, X, Flame, Wind, TrendingUp, TrendingDown, Minus,
} from 'lucide-react';

// ── Types ────────────────────────────────────────────────────────────────────

interface Goals {
  water_ml: number;
  steps: number;
  reading_pages: number;
  gym_days_per_week: number;
  study_minutes: number;
  meditation_minutes: number;
}

interface DailyData {
  water_ml: number;
  steps: number;
  reading_pages: number;
  gym_done: boolean;
  creatine_done: boolean;
  study_minutes: number;
  meditation_minutes: number;
}

type TabPeriod = 'hoje' | 'semana' | 'mes' | 'ano';
type StatsLite = { water: number; steps: number; pages: number; gym: number; creatine: number; study: number; meditation: number };

// ── Constants ────────────────────────────────────────────────────────────────

const DEFAULT_GOALS: Goals = {
  water_ml: 4000,
  steps: 10000,
  reading_pages: 10,
  gym_days_per_week: 5,
  study_minutes: 120,
  meditation_minutes: 10,
};

const DAY_PT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MONTH_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

// ── Helpers ──────────────────────────────────────────────────────────────────

const dateStr = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const getTodayStr = () => dateStr(new Date());


const emptyDay = (): DailyData => ({
  water_ml: 0, steps: 0, reading_pages: 0,
  gym_done: false, creatine_done: false, study_minutes: 0, meditation_minutes: 0,
});

const getWeekDates = (offsetWeeks = 0): string[] => {
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1) + offsetWeeks * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return dateStr(d);
  });
};

const pct = (val: number, goal: number) => Math.min((val / (goal || 1)) * 100, 100);

// Sem teto — usado no ranking de "melhor semana" (beber 5000ml de meta 4000ml = 125%)
const pctUncapped = (val: number, goal: number) => (val / (goal || 1)) * 100;

const mondayOf = (dateKey: string): string => {
  const d = new Date(dateKey + 'T12:00:00');
  const dow = d.getDay();
  d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
  return dateStr(d);
};

const weekDatesFrom = (mondayKey: string): string[] => {
  const monday = new Date(mondayKey + 'T12:00:00');
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return dateStr(d);
  });
};

function habitScore(d: DailyData, goals: Goals) {
  const completed = [
    d.water_ml >= goals.water_ml,
    d.steps >= goals.steps,
    d.reading_pages >= goals.reading_pages,
    d.gym_done,
    d.creatine_done,
    d.study_minutes >= goals.study_minutes,
    d.meditation_minutes >= goals.meditation_minutes,
  ].filter(Boolean).length;
  const pctSum =
    pctUncapped(d.water_ml, goals.water_ml) +
    pctUncapped(d.steps, goals.steps) +
    pctUncapped(d.reading_pages, goals.reading_pages) +
    (d.gym_done ? 100 : 0) +
    (d.creatine_done ? 100 : 0) +
    pctUncapped(d.study_minutes, goals.study_minutes) +
    pctUncapped(d.meditation_minutes, goals.meditation_minutes);
  return { completed, pctSum };
}

const fmtStudy = (min: number) => {
  if (min === 0) return '0 min';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h > 0 && m > 0) return `${h}h ${m}min`;
  if (h > 0) return `${h}h`;
  return `${m}min`;
};

const fmtNum = (n: number) => n.toLocaleString('pt-BR');

// ── Barras de gráfico (estado por porcentagem da meta) ───────────────────────

/** Classe de preenchimento de uma barra de gráfico: bar-done / bar-part / bar-low. */
const chartBarCls = (val: number, goal: number) => `bar-${barState(pct(val, goal))}`;

// Dia futuro ou sem dado: caixa vazia com borda suave.
const EMPTY_BAR = 'bg-paper-2 border border-rule-soft';

// ── Quick-add buttons ─────────────────────────────────────────────────────────

function QuickAdd({
  options, onAdd, disabled, label = '+',
}: {
  options: { label: string; value: number }[];
  onAdd: (v: number) => void;
  disabled: boolean;
  label?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(opt => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onAdd(opt.value)}
          disabled={disabled}
          className="btn btn-sm"
        >
          {label}{opt.label}
        </button>
      ))}
    </div>
  );
}

// ── Streak badge ─────────────────────────────────────────────────────────────

function StreakBadge({ count, capped }: { count: number; capped: boolean }) {
  return (
    <span className={cx('label inline-flex items-center gap-1 whitespace-nowrap', count > 0 ? 'text-ink' : 'text-ink-3')}>
      <Flame size={12} strokeWidth={2.4} />
      {count}{capped ? '+' : ''} {count === 1 ? 'dia' : 'dias'}
    </span>
  );
}

// ── Delta vs período anterior ────────────────────────────────────────────────

function DeltaVs({
  current, prev, fmtAbs, vs, showPct = false,
}: {
  current: number;
  prev: number;
  fmtAbs: (n: number) => string;
  vs: string;
  showPct?: boolean;
}) {
  const diff = current - prev;
  if (prev === 0 && current === 0) {
    return <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-ink-3"><Minus size={11} /> sem dados vs {vs}</span>;
  }
  if (diff === 0) {
    return <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-ink-3"><Minus size={11} /> = {vs}</span>;
  }
  const up = diff > 0;
  const Icon = up ? TrendingUp : TrendingDown;
  const pctTxt = showPct && prev > 0 ? ` (${up ? '+' : '−'}${Math.abs(Math.round((diff / prev) * 100))}%)` : '';
  return (
    <span className={cx('inline-flex items-center gap-1 font-mono text-[11px] font-semibold', up ? 'text-done' : 'text-low')}>
      <Icon size={11} />
      {up ? '+' : '−'}{fmtAbs(Math.abs(diff))}{pctTxt} vs {vs}
    </span>
  );
}

// ── Últimos 7 dias em miniatura (card HOJE) ──────────────────────────────────

const WEEK_BAR: Record<string, string> = { done: 'bar-done', part: 'bar-part', low: 'bar-low' };

function WeekStrip({ days }: { days: { key: string; pct: number }[] }) {
  const hit = days.filter(d => d.pct >= 100).length;
  return (
    <span className="inline-flex items-center gap-1.5" title={`Meta batida em ${hit} dos últimos 7 dias`}>
      <span className="flex h-5 items-end gap-[3px]" aria-hidden>
        {days.map((d, i) => (
          <span key={d.key}
            className={cx('w-[7px] rounded-[2px]', d.pct > 0 ? cx('bar', WEEK_BAR[barState(d.pct)]) : 'bg-paper-3',
              i === days.length - 1 && 'outline outline-1 outline-offset-1 outline-ink-3')}
            style={{ height: d.pct > 0 ? `${Math.max(20, d.pct)}%` : '20%' }} />
        ))}
      </span>
      <span className="font-mono text-[11px] font-semibold text-ink-3">{hit}/7</span>
      <span className="sr-only">Meta batida em {hit} dos últimos 7 dias</span>
    </span>
  );
}

// ── Habit row (card HOJE) ────────────────────────────────────────────────────

function HabitRow({
  icon, label, valueNode, pctVal, streak, yesterdayNode, controls, week,
}: {
  icon: React.ElementType;
  label: string;
  valueNode: React.ReactNode;
  pctVal: number;
  streak: { count: number; capped: boolean };
  yesterdayNode: React.ReactNode;
  controls?: React.ReactNode;
  week?: { key: string; pct: number }[];
}) {
  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3 sm:items-center sm:gap-4">
        <IconBox icon={icon} />
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="font-bold text-ink">{label}</span>
            {valueNode}
          </div>
          <Track pct={pctVal} state={barState(pctVal)} />
          {/* No celular a coluna da direita não cabe ao lado da barra: sequência
              e comparativo com ontem descem para baixo dela. */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:hidden">
            <StreakBadge count={streak.count} capped={streak.capped} />
            {week && <WeekStrip days={week} />}
            {yesterdayNode}
          </div>
        </div>
        <div className="hidden w-36 shrink-0 flex-col items-end gap-1 sm:flex">
          <StreakBadge count={streak.count} capped={streak.capped} />
          {week && <WeekStrip days={week} />}
          {yesterdayNode}
        </div>
      </div>
      {controls && <div className="mt-3 pl-12 sm:pl-[3.25rem]">{controls}</div>}
    </div>
  );
}

// ── Cabeçalho dos gráficos (ícone + nome + total à direita) ───────────────────

function ChartTitle({ icon: Icon, label, right }: { icon: React.ElementType; label: string; right: React.ReactNode }) {
  return (
    <div className="mb-1 flex items-center gap-2">
      <Icon size={14} strokeWidth={2.4} className="text-ink" />
      <span className="label">{label}</span>
      <span className="num ml-auto text-xs text-ink-2">{right}</span>
    </div>
  );
}

// ── Week bar chart component ──────────────────────────────────────────────────

function WeekBarChart({
  label, icon,
  weekDates, today, getDayValue, goal, formatTotal, prevTotal,
}: {
  label: string;
  icon: React.ElementType;
  weekDates: string[];
  today: string;
  getDayValue: (dateKey: string) => number;
  goal: number;
  formatTotal: (v: number) => string;
  prevTotal?: number;
}) {
  const BAR_H = 80;
  const vals = weekDates.map(getDayValue);
  const maxVal = Math.max(goal, ...vals, 1);
  const total = vals.reduce((a, v) => a + v, 0);

  return (
    <div className="panel">
      <ChartTitle icon={icon} label={label} right={formatTotal(total)} />
      <div className="mb-3 text-right">
        {prevTotal !== undefined && (
          <DeltaVs current={total} prev={prevTotal} fmtAbs={formatTotal} vs="semana passada" showPct />
        )}
      </div>
      <div className="relative mb-1" style={{ height: `${BAR_H}px` }}>
        <div
          className="pointer-events-none absolute left-0 right-0 border-t-2 border-dashed border-ink"
          style={{ bottom: `${(goal / maxVal) * BAR_H}px` }}
        />
        <div className="absolute inset-0 flex items-end gap-1">
          {weekDates.map((d, i) => {
            const val = getDayValue(d);
            const isFuture = d > today;
            const isToday = d === today;
            const h = isFuture || val === 0 ? 2 : Math.max((val / maxVal) * BAR_H, 3);
            return (
              <div key={d} className="flex h-full flex-1 items-end">
                <div
                  className={cx(
                    'w-full transition-all',
                    isFuture || val === 0 ? EMPTY_BAR : chartBarCls(val, goal),
                    isToday && 'today-ring',
                  )}
                  style={{ height: `${h}px` }}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex gap-1">
        {weekDates.map((d, i) => (
          <div key={d} className="flex-1 text-center">
            <span className={cx('font-mono text-[9px] font-semibold', d === today ? 'text-ink underline underline-offset-2' : 'text-ink-2')}>
              {DAY_PT[i][0]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Month bar chart component (largo, uma linha por hábito) ────────────────────

function MonthBarChart({
  label, icon,
  dates, today, getDayValue, goal, formatTotal,
  deltaCurrent, deltaPrev, compareLabel,
}: {
  label: string;
  icon: React.ElementType;
  dates: string[];
  today: string;
  getDayValue: (dateKey: string) => number;
  goal: number;
  formatTotal: (v: number) => string;
  deltaCurrent: number;
  deltaPrev: number;
  compareLabel: string;
}) {
  const BAR_H = 90;
  const vals = dates.map(getDayValue);
  const maxVal = Math.max(goal, ...vals, 1);
  const total = vals.reduce((a, v) => a + v, 0);

  return (
    <div className="panel">
      <ChartTitle icon={icon} label={label} right={formatTotal(total)} />
      <div className="mb-3 text-right">
        <DeltaVs current={deltaCurrent} prev={deltaPrev} fmtAbs={formatTotal} vs={compareLabel} showPct />
      </div>
      <div className="relative mb-1" style={{ height: `${BAR_H}px` }}>
        <div
          className="pointer-events-none absolute left-0 right-0 border-t-2 border-dashed border-ink"
          style={{ bottom: `${(goal / maxVal) * BAR_H}px` }}
        />
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {dates.map(d => {
            const val = getDayValue(d);
            const isFuture = d > today;
            const isToday = d === today;
            const h = isFuture || val === 0 ? 2 : Math.max((val / maxVal) * BAR_H, 3);
            return (
              <div key={d} className="flex h-full flex-1 items-end">
                <div
                  className={cx(
                    'w-full transition-all',
                    isFuture || val === 0 ? EMPTY_BAR : chartBarCls(val, goal),
                    isToday && 'today-ring',
                  )}
                  style={{ height: `${h}px` }}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex justify-between font-mono text-[9px] font-semibold text-ink-2">
        <span>Dia 1</span>
        <span>Dia {dates.length}</span>
      </div>
    </div>
  );
}

// ── Month boolean strip (academia / creatina) ───────────────────────────────────

function MonthBoolStrip({
  label, icon,
  dates, today, getDayDone, total, goalLabel,
  deltaCurrent, deltaPrev, compareLabel,
}: {
  label: string;
  icon: React.ElementType;
  dates: string[];
  today: string;
  getDayDone: (dateKey: string) => boolean;
  total: string;
  goalLabel: string;
  deltaCurrent: number;
  deltaPrev: number;
  compareLabel: string;
}) {
  const fmtDias = (v: number) => `${v} ${v === 1 ? 'dia' : 'dias'}`;
  return (
    <div className="panel">
      <ChartTitle icon={icon} label={label} right={<span className="text-sm text-ink">{total}{goalLabel}</span>} />
      <div className="mb-3 text-right">
        <DeltaVs current={deltaCurrent} prev={deltaPrev} fmtAbs={fmtDias} vs={compareLabel} />
      </div>
      <div className="mb-1 flex gap-[2px]">
        {dates.map(d => {
          const isFuture = d > today;
          const done = getDayDone(d);
          const isToday = d === today;
          return (
            <div
              key={d}
              className={cx(
                'h-6 flex-1 border transition',
                isFuture ? 'lv-future' : done ? 'border-done bg-done' : 'hatch border-ink',
                isToday && 'today-ring',
              )}
            />
          );
        })}
      </div>
      <div className="flex justify-between font-mono text-[9px] font-semibold text-ink-2">
        <span>Dia 1</span>
        <span>Dia {dates.length}</span>
      </div>
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export default function Page() {
  const { user } = useAuth();
  const [tab, setTab] = useState<TabPeriod>('hoje');
  const [goals, setGoals] = useState<Goals>(DEFAULT_GOALS);
  const [todayData, setTodayData] = useState<DailyData>(emptyDay());
  const [weekData, setWeekData] = useState<Record<string, DailyData>>({});
  const [lastWeekData, setLastWeekData] = useState<Record<string, DailyData>>({});
  const [monthData, setMonthData] = useState<Record<string, DailyData>>({});
  const [yearData, setYearData] = useState<Record<string, DailyData>>({});
  const [monthFetched, setMonthFetched] = useState(false);
  const [yearFetched, setYearFetched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [weekCompareMode, setWeekCompareMode] = useState<'last' | 'best'>('last');
  const [monthCompareMode, setMonthCompareMode] = useState<'last' | 'best'>('last');
  const [allLogsData, setAllLogsData] = useState<Record<string, DailyData> | null>(null);
  const [allLogsLoading, setAllLogsLoading] = useState(false);
  // Vira à meia-noite mesmo com o app aberto em segundo plano.
  const todayKey = useToday();

  // ── Fetch helpers ──────────────────────────────────────────────────────────

  const fetchDates = useCallback(async (dates: string[]): Promise<Record<string, DailyData>> => {
    if (!user) return {};
    const snaps = await Promise.all(
      dates.map(d => getDoc(doc(db, 'users', user.uid, 'daily_logs', d)))
    );
    const result: Record<string, DailyData> = {};
    snaps.forEach((snap, i) => {
      result[dates[i]] = snap.exists() ? { ...emptyDay(), ...(snap.data() as Partial<DailyData>) } : emptyDay();
    });
    return result;
  }, [user]);

  const fetchRange = useCallback(async (start: string, end: string): Promise<Record<string, DailyData>> => {
    if (!user) return {};
    const snap = await getDocs(query(
      collection(db, 'users', user.uid, 'daily_logs'),
      where(documentId(), '>=', start),
      where(documentId(), '<=', end),
    ));
    const result: Record<string, DailyData> = {};
    snap.docs.forEach(d => { result[d.id] = { ...emptyDay(), ...(d.data() as Partial<DailyData>) }; });
    return result;
  }, [user]);

  // Carrega todo o histórico sob demanda (só quando "comparar com melhor semana" é usado)
  const loadAllLogs = useCallback(async () => {
    if (!user || allLogsData || allLogsLoading) return;
    setAllLogsLoading(true);
    try {
      const snap = await getDocs(collection(db, 'users', user.uid, 'daily_logs'));
      const result: Record<string, DailyData> = {};
      snap.docs.forEach(d => { result[d.id] = { ...emptyDay(), ...(d.data() as Partial<DailyData>) }; });
      setAllLogsData(result);
    } finally {
      setAllLogsLoading(false);
    }
  }, [user, allLogsData, allLogsLoading]);

  // ── Effects ────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid, 'daily_logs', todayKey),
      snap => setTodayData(snap.exists() ? { ...emptyDay(), ...(snap.data() as Partial<DailyData>) } : emptyDay())
    );
    getDoc(doc(db, 'users', user.uid, 'settings', 'goals')).then(snap => {
      if (snap.exists()) setGoals({ ...DEFAULT_GOALS, ...(snap.data() as Partial<Goals>) });
    });
    fetchDates(getWeekDates()).then(setWeekData);
    fetchDates(getWeekDates(-1)).then(setLastWeekData);
    return () => unsub();
  }, [user, fetchDates, todayKey]);

  // Dia novo com o app aberto: recarrega mês e ano na próxima vez que forem vistos.
  const firstDay = useRef(todayKey);
  useEffect(() => {
    if (firstDay.current === todayKey) return;
    firstDay.current = todayKey;
    setMonthFetched(false);
    setYearFetched(false);
    setAllLogsData(null);
  }, [todayKey]);

  // Load month data eagerly — includes 5 previous months for streaks and the monthly comparison table
  useEffect(() => {
    if (monthFetched || !user) return;
    const now = new Date();
    const rangeStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const start = dateStr(rangeStart);
    fetchRange(start, getTodayStr()).then(data => { setMonthData(data); setMonthFetched(true); });
  }, [monthFetched, user, fetchRange]);

  useEffect(() => {
    if (tab !== 'ano' || yearFetched || !user) return;
    const year = new Date().getFullYear();
    fetchRange(`${year}-01-01`, getTodayStr()).then(data => { setYearData(data); setYearFetched(true); });
  }, [tab, yearFetched, user, fetchRange]);

  // ── Actions ────────────────────────────────────────────────────────────────

  const writeLog = async (dateKey: string, fields: Record<string, unknown>) => {
    if (!user) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'users', user.uid, 'daily_logs', dateKey), {
        ...fields, updatedAt: new Date(),
      }, { merge: true });
    } finally {
      setBusy(false);
    }
  };

  const addWater = (ml: number) => writeLog(getTodayStr(), { water_ml: fsIncrement(ml) });
  const subtractWater = () => writeLog(getTodayStr(), { water_ml: Math.max(0, todayData.water_ml - 250) });
  const toggleCreatine = () => writeLog(getTodayStr(), { creatine_done: !todayData.creatine_done });
  const toggleGym = () => writeLog(getTodayStr(), { gym_done: !todayData.gym_done });

  // ── Computed ───────────────────────────────────────────────────────────────

  const weekDates = getWeekDates();
  const lastWeekDates = getWeekDates(-1);
  const today = getTodayStr();

  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth();
  const daysInCurMonth = new Date(curYear, curMonth + 1, 0).getDate();
  const daysElapsed = Math.min(parseInt(today.split('-')[2], 10), daysInCurMonth);

  const monthDayKeys = (year: number, month: number): string[] => {
    const days = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: days }, (_, i) => dateStr(new Date(year, month, i + 1)));
  };

  const getMonthDay = (k: string): DailyData =>
    k === today ? todayData : (monthData[k] ?? allLogsData?.[k] ?? emptyDay());

  const buildMergedMonth = (year: number, month: number): Record<string, DailyData> => {
    const result: Record<string, DailyData> = {};
    monthDayKeys(year, month).forEach(k => { result[k] = getMonthDay(k); });
    return result;
  };

  const getDayData = (dateKey: string): DailyData =>
    dateKey === today ? todayData : (weekData[dateKey] ?? emptyDay());

  const gymDaysThisWeek = weekDates.filter(d =>
    d === today ? todayData.gym_done : (weekData[d]?.gym_done ?? false)
  ).length;

  // Melhor semana já registrada: mais hábitos completados (soma dos 7 dias),
  // com empate resolvido pela soma das porcentagens do dia (sem teto de 100%).
  const bestWeek = useMemo(() => {
    if (!allLogsData) return null;
    const currentMonday = weekDates[0];
    const merged: Record<string, DailyData> = { ...allLogsData, [today]: todayData };
    const mondays = Array.from(new Set(Object.keys(merged).map(mondayOf))).sort();

    let best: { dates: string[]; completed: number; pctSum: number } | null = null;
    for (const monday of mondays) {
      if (monday === currentMonday) continue;
      const dates = weekDatesFrom(monday);
      let completed = 0, pctSum = 0, hasData = false;
      for (const k of dates) {
        if (k > today) continue;
        const d = merged[k];
        if (!d) continue;
        if (d.water_ml || d.steps || d.reading_pages || d.gym_done || d.creatine_done || d.study_minutes || d.meditation_minutes) hasData = true;
        const score = habitScore(d, goals);
        completed += score.completed;
        pctSum += score.pctSum;
      }
      if (!hasData) continue;
      if (!best || completed > best.completed || (completed === best.completed && pctSum > best.pctSum)) {
        best = { dates, completed, pctSum };
      }
    }
    return best;
  }, [allLogsData, weekDates, today, todayData, goals]);

  const isBestWeekMode = weekCompareMode === 'best' && !!bestWeek;
  const displayWeekDates = isBestWeekMode ? bestWeek!.dates : weekDates;
  const getDisplayDay = (k: string): DailyData =>
    isBestWeekMode ? (allLogsData?.[k] ?? emptyDay()) : getDayData(k);
  const weekCompareLabel = isBestWeekMode ? 'semana atual' : 'semana passada';

  // Melhor mês já registrado: mesma lógica da melhor semana, mas olhando só
  // os primeiros N dias de cada mês (N = dias já passados do mês atual), pra
  // comparar períodos equivalentes.
  const bestMonth = useMemo(() => {
    if (!allLogsData) return null;
    const merged: Record<string, DailyData> = { ...allLogsData, [today]: todayData };
    const currentYm = `${curYear}-${String(curMonth + 1).padStart(2, '0')}`;
    const yms = Array.from(new Set(Object.keys(merged).map(k => k.slice(0, 7)))).sort();

    let best: { year: number; month: number; completed: number; pctSum: number } | null = null;
    for (const ym of yms) {
      if (ym === currentYm) continue;
      const [yy, mm] = ym.split('-').map(Number);
      const y = yy, m = mm - 1;
      const daysInM = new Date(y, m + 1, 0).getDate();
      const windowLen = Math.min(daysElapsed, daysInM);
      let completed = 0, pctSum = 0, hasData = false;
      for (let d = 1; d <= windowLen; d++) {
        const k = dateStr(new Date(y, m, d));
        const day = merged[k];
        if (!day) continue;
        if (day.water_ml || day.steps || day.reading_pages || day.gym_done || day.creatine_done || day.study_minutes || day.meditation_minutes) hasData = true;
        const score = habitScore(day, goals);
        completed += score.completed;
        pctSum += score.pctSum;
      }
      if (!hasData) continue;
      if (!best || completed > best.completed || (completed === best.completed && pctSum > best.pctSum)) {
        best = { year: y, month: m, completed, pctSum };
      }
    }
    return best;
  }, [allLogsData, today, todayData, goals, curYear, curMonth, daysElapsed]);

  const isBestMonthMode = monthCompareMode === 'best' && !!bestMonth;
  const dispMonthYear = isBestMonthMode ? bestMonth!.year : curYear;
  const dispMonthMonth = isBestMonthMode ? bestMonth!.month : curMonth;
  const monthCompareLabel = isBestMonthMode ? 'mês atual' : 'mês passado';

  const habitDone = {
    water: todayData.water_ml >= goals.water_ml,
    steps: todayData.steps >= goals.steps,
    reading: todayData.reading_pages >= goals.reading_pages,
    gym: todayData.gym_done,
    creatine: todayData.creatine_done,
    study: todayData.study_minutes >= goals.study_minutes,
    meditation: todayData.meditation_minutes >= goals.meditation_minutes,
  };
  const completedToday = Object.values(habitDone).filter(Boolean).length;

  const overallScore = Math.round(
    (pct(todayData.water_ml, goals.water_ml) +
      pct(todayData.steps, goals.steps) +
      pct(todayData.reading_pages, goals.reading_pages) +
      (todayData.gym_done ? 100 : 0) +
      (todayData.creatine_done ? 100 : 0) +
      pct(todayData.study_minutes, goals.study_minutes) +
      pct(todayData.meditation_minutes, goals.meditation_minutes)) / 7
  );

  // Streaks: consecutive days with the habit completed. If today is still
  // pending, the streak counts from yesterday backwards (doesn't reset mid-day).
  const streaks = useMemo(() => {
    const all: Record<string, DailyData> = { ...monthData, [today]: todayData };
    const now = new Date();
    const dataStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 12);
    const calc = (done: (d: DailyData) => boolean) => {
      const d = new Date(today + 'T12:00:00');
      if (!done(all[today] ?? emptyDay())) d.setDate(d.getDate() - 1);
      let count = 0;
      while (d >= dataStart) {
        if (done(all[dateStr(d)] ?? emptyDay())) { count++; d.setDate(d.getDate() - 1); }
        else break;
      }
      return { count, capped: d < dataStart };
    };
    return {
      water: calc(x => x.water_ml >= goals.water_ml),
      steps: calc(x => x.steps >= goals.steps),
      reading: calc(x => x.reading_pages >= goals.reading_pages),
      gym: calc(x => x.gym_done),
      creatine: calc(x => x.creatine_done),
      study: calc(x => x.study_minutes >= goals.study_minutes),
      meditation: calc(x => x.meditation_minutes >= goals.meditation_minutes),
    };
  }, [today, todayData, monthData, goals]);

  const bestHabitStreak = Math.max(
    streaks.water.count,
    streaks.steps.count,
    streaks.reading.count,
    streaks.gym.count,
    streaks.creatine.count,
    streaks.study.count,
    streaks.meditation.count
  );

  const yesterdayKey = useMemo(() => {
    const d = new Date(today + 'T12:00:00');
    d.setDate(d.getDate() - 1);
    return dateStr(d);
  }, [today]);
  const yesterdayData = monthData[yesterdayKey] ?? emptyDay();

  // Últimos 7 dias (até hoje) para a miniatura de cada hábito no card Hoje.
  const last7Keys = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today + 'T12:00:00');
    d.setDate(d.getDate() - (6 - i));
    return dateStr(d);
  }), [today]);
  const week7 = (get: (d: DailyData) => number, goal: number) => last7Keys.map(k => ({
    key: k,
    pct: pct(get(k === today ? todayData : (monthData[k] ?? emptyDay())), goal),
  }));
  const yesterdayScore = Math.round(
    (pct(yesterdayData.water_ml, goals.water_ml) +
      pct(yesterdayData.steps, goals.steps) +
      pct(yesterdayData.reading_pages, goals.reading_pages) +
      (yesterdayData.gym_done ? 100 : 0) +
      (yesterdayData.creatine_done ? 100 : 0) +
      pct(yesterdayData.study_minutes, goals.study_minutes) +
      pct(yesterdayData.meditation_minutes, goals.meditation_minutes)) / 7
  );

  const formatDate = () =>
    new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  // ── Monthly stats helper ───────────────────────────────────────────────────

  const monthlyStats = (data: Record<string, DailyData>, year: number, month: number, maxDay?: number) => {
    const days = Math.min(new Date(year, month + 1, 0).getDate(), maxDay ?? 31);
    let water = 0, steps = 0, pages = 0, gym = 0, creatine = 0, study = 0, meditation = 0, daysLogged = 0;
    for (let d = 1; d <= days; d++) {
      const k = dateStr(new Date(year, month, d));
      if (k > today) break;
      const day = data[k] ?? emptyDay();
      if (day.water_ml || day.steps || day.reading_pages || day.gym_done || day.creatine_done || day.study_minutes || day.meditation_minutes) {
        daysLogged++;
        water += day.water_ml;
        steps += day.steps;
        pages += day.reading_pages;
        if (day.gym_done) gym++;
        if (day.creatine_done) creatine++;
        study += day.study_minutes;
        meditation += day.meditation_minutes;
      }
    }
    return { water, steps, pages, gym, creatine, study, meditation, daysLogged };
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  const yesterdayBool = (done: boolean) => (
    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-ink-3">
      Ontem:{done
        ? <Check size={11} className="text-done" />
        : <X size={11} className="text-low" />}
    </span>
  );

  // Valor "atual / meta · %" das linhas de hábito, em mono.
  const habitValue = (cur: string, goal: string, p: number) => (
    <span className="num text-sm text-ink-2">
      <span className="text-ink">{cur}</span> / {goal}
      <span className="ml-2 text-ink">{Math.round(p)}%</span>
    </span>
  );

  const toggleBtnCls = (done: boolean) => (done ? 'btn-done' : 'btn');

  return (
    <AppShell
      title="Visão do Dia"
      subtitle={<span className="capitalize">{formatDate()}</span>}
      right={<Score size="lg">{overallScore}%</Score>}
    >
      {/* Tab bar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Seg<TabPeriod>
          grow
          className="min-w-0 sm:flex-1"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'hoje', label: 'Hoje' },
            { value: 'semana', label: 'Semana' },
            { value: 'mes', label: 'Mês' },
            { value: 'ano', label: 'Ano' },
          ]}
        />
        <Link href="/metas" className="btn self-start sm:self-auto">
          <Settings size={14} />
          Metas
        </Link>
      </div>

      {/* ── HOJE ──────────────────────────────────────────────────────── */}
      {tab === 'hoje' && (
        <div className="panel">

          {/* Progresso geral do dia */}
          <div className="mb-5 grid gap-4 border-b-2 border-ink pb-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center">
            <div>
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <p className="label">Progresso de hoje</p>
                  <p className="mt-1 text-sm font-medium text-ink-2">{completedToday} de 7 hábitos completos</p>
                </div>
                <span className="num text-2xl leading-none">{completedToday}/7</span>
              </div>
              <Track pct={overallScore} state={barState(overallScore)} size="lg" />
              <div className="mt-2 text-right">
                <DeltaVs current={overallScore} prev={yesterdayScore} fmtAbs={v => `${v}%`} vs="ontem" />
              </div>
            </div>

            <TamagochiCompanion
              progress={overallScore}
              completed={completedToday}
              total={7}
              signals={{
                waterProgress: pct(todayData.water_ml, goals.water_ml),
                readingDone: habitDone.reading,
                studyDone: habitDone.study,
                meditationDone: habitDone.meditation,
                gymDone: habitDone.gym,
                stepsDone: habitDone.steps,
                bestStreak: bestHabitStreak,
              }}
            />
          </div>

          <div className="divide-y divide-rule-soft">

            {/* Água */}
            <HabitRow
              icon={Droplet}
              label="Água"
              valueNode={habitValue(fmtNum(todayData.water_ml), `${fmtNum(goals.water_ml)} ml`, pct(todayData.water_ml, goals.water_ml))}
              pctVal={pct(todayData.water_ml, goals.water_ml)}
              streak={streaks.water}
              week={week7(d => d.water_ml, goals.water_ml)}
              yesterdayNode={<DeltaVs current={todayData.water_ml} prev={yesterdayData.water_ml} fmtAbs={v => `${fmtNum(v)} ml`} vs="ontem" />}
              controls={
                <div className="flex flex-wrap items-center gap-2">
                  <QuickAdd
                    options={[{ label: '250ml', value: 250 }, { label: '500ml', value: 500 }, { label: '750ml', value: 750 }, { label: '1L', value: 1000 }]}
                    onAdd={addWater}
                    disabled={busy}
                    label="+"
                  />
                  <button
                    type="button"
                    onClick={subtractWater}
                    disabled={busy || todayData.water_ml === 0}
                    className="btn btn-sm text-ink-2"
                  >
                    −250ml
                  </button>
                </div>
              }
            />

            {/* Passos — sincronizado automaticamente */}
            <HabitRow
              icon={Footprints}
              label="Passos"
              valueNode={habitValue(fmtNum(todayData.steps), fmtNum(goals.steps), pct(todayData.steps, goals.steps))}
              pctVal={pct(todayData.steps, goals.steps)}
              streak={streaks.steps}
              week={week7(d => d.steps, goals.steps)}
              yesterdayNode={<DeltaVs current={todayData.steps} prev={yesterdayData.steps} fmtAbs={fmtNum} vs="ontem" />}
            />

            {/* Leitura — atualizada via sessões de leitura */}
            <HabitRow
              icon={BookOpen}
              label="Leitura"
              valueNode={habitValue(String(todayData.reading_pages), `${goals.reading_pages} páginas`, pct(todayData.reading_pages, goals.reading_pages))}
              pctVal={pct(todayData.reading_pages, goals.reading_pages)}
              streak={streaks.reading}
              week={week7(d => d.reading_pages, goals.reading_pages)}
              yesterdayNode={<DeltaVs current={todayData.reading_pages} prev={yesterdayData.reading_pages} fmtAbs={v => `${v} págs`} vs="ontem" />}
            />

            {/* Academia — só fui hoje ou não */}
            <HabitRow
              icon={Dumbbell}
              label="Academia"
              valueNode={
                <span className={cx('num text-sm', todayData.gym_done ? 'text-done' : 'text-ink-3')}>
                  {todayData.gym_done ? 'Fui hoje' : 'Ainda não fui'}
                </span>
              }
              pctVal={todayData.gym_done ? 100 : 0}
              streak={streaks.gym}
              week={week7(d => (d.gym_done ? 1 : 0), 1)}
              yesterdayNode={yesterdayBool(yesterdayData.gym_done)}
              controls={
                <button
                  type="button"
                  onClick={toggleGym}
                  disabled={busy}
                  className={toggleBtnCls(todayData.gym_done)}
                >
                  {todayData.gym_done ? <><Check size={14} /> Fui hoje!</> : <><X size={14} /> Marcar treino</>}
                </button>
              }
            />

            {/* Creatina */}
            <HabitRow
              icon={Pill}
              label="Creatina"
              valueNode={
                <span className={cx('num text-sm', todayData.creatine_done ? 'text-done' : 'text-ink-3')}>
                  {todayData.creatine_done ? 'Tomei hoje' : 'Ainda não tomei'}
                </span>
              }
              pctVal={todayData.creatine_done ? 100 : 0}
              streak={streaks.creatine}
              week={week7(d => (d.creatine_done ? 1 : 0), 1)}
              yesterdayNode={yesterdayBool(yesterdayData.creatine_done)}
              controls={
                <button
                  type="button"
                  onClick={toggleCreatine}
                  disabled={busy}
                  className={toggleBtnCls(todayData.creatine_done)}
                >
                  {todayData.creatine_done ? <><Check size={14} /> Tomei hoje!</> : <><X size={14} /> Marcar creatina</>}
                </button>
              }
            />

            {/* Estudo */}
            <HabitRow
              icon={GraduationCap}
              label="Estudo"
              valueNode={habitValue(fmtStudy(todayData.study_minutes), fmtStudy(goals.study_minutes), pct(todayData.study_minutes, goals.study_minutes))}
              pctVal={pct(todayData.study_minutes, goals.study_minutes)}
              streak={streaks.study}
              week={week7(d => d.study_minutes, goals.study_minutes)}
              yesterdayNode={<DeltaVs current={todayData.study_minutes} prev={yesterdayData.study_minutes} fmtAbs={fmtStudy} vs="ontem" />}
            />

            {/* Meditação */}
            <HabitRow
              icon={Wind}
              label="Meditação"
              valueNode={habitValue(fmtStudy(todayData.meditation_minutes), fmtStudy(goals.meditation_minutes), pct(todayData.meditation_minutes, goals.meditation_minutes))}
              pctVal={pct(todayData.meditation_minutes, goals.meditation_minutes)}
              streak={streaks.meditation}
              week={week7(d => d.meditation_minutes, goals.meditation_minutes)}
              yesterdayNode={<DeltaVs current={todayData.meditation_minutes} prev={yesterdayData.meditation_minutes} fmtAbs={fmtStudy} vs="ontem" />}
            />

          </div>
        </div>
      )}

      {/* ── SEMANA ────────────────────────────────────────────────────── */}
      {tab === 'semana' && (() => {
        const dispStart = displayWeekDates[0].split('-').reverse().slice(0, 2).join('/');
        const dispEnd = displayWeekDates[6].split('-').reverse().slice(0, 2).join('/');

        // Modo padrão: compara com o mesmo período elapsed da semana passada.
        // Modo "melhor semana": exibe a melhor semana e compara com a semana atual (completa).
        const elapsed = weekDates.filter(d => d <= today).length;
        const prevTotalFor = (get: (d: DailyData) => number) =>
          isBestWeekMode
            ? weekDates.reduce((a, k) => a + get(getDayData(k)), 0)
            : lastWeekDates.slice(0, elapsed).reduce((a, k) => a + get(lastWeekData[k] ?? emptyDay()), 0);

        const creatineDaysCurrentWeek = weekDates.filter(d => getDayData(d).creatine_done).length;
        const gymDaysDisplay = displayWeekDates.filter(d => getDisplayDay(d).gym_done).length;
        const creatineDaysDisplay = displayWeekDates.filter(d => getDisplayDay(d).creatine_done).length;
        const gymDaysCompareVal = isBestWeekMode
          ? gymDaysThisWeek
          : lastWeekDates.slice(0, elapsed).filter(d => lastWeekData[d]?.gym_done).length;
        const creatineDaysCompareVal = isBestWeekMode
          ? creatineDaysCurrentWeek
          : lastWeekDates.slice(0, elapsed).filter(d => lastWeekData[d]?.creatine_done).length;
        const fmtDias = (v: number) => `${v} ${v === 1 ? 'dia' : 'dias'}`;

        // Fita de 7 quadrados (um por dia) dos hábitos sim/não.
        const dayStrip = (getDone: (d: string) => boolean) => (
          <div className="mb-3 flex gap-1.5">
            {displayWeekDates.map((d, i) => {
              const isFuture = d > today;
              const done = getDone(d);
              const isToday = d === today;
              return (
                <div key={d} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <div className={cx(
                    'flex h-9 w-full items-center justify-center border transition',
                    isFuture ? 'lv-future' : done ? 'border-done bg-done text-paper' : 'hatch border-ink',
                    isToday && 'today-ring',
                  )}>
                    {!isFuture && done && <Check size={14} strokeWidth={3} />}
                  </div>
                  <span className={cx('font-mono text-[9px] font-semibold', isToday ? 'text-ink underline underline-offset-2' : 'text-ink-2')}>
                    {DAY_PT[i][0]}
                  </span>
                </div>
              );
            })}
          </div>
        );

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="label-muted">
                {isBestWeekMode ? `Sua melhor semana: ${dispStart} – ${dispEnd}` : `Semana ${dispStart} – ${dispEnd}`}
                {' '}· comparativo com {weekCompareLabel}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (weekCompareMode === 'last') { loadAllLogs(); setWeekCompareMode('best'); }
                  else setWeekCompareMode('last');
                }}
                className="btn btn-sm"
              >
                {weekCompareMode === 'best' ? 'Voltar à semana atual' : 'Comparar com melhor semana'}
              </button>
            </div>
            {weekCompareMode === 'best' && !bestWeek && (
              <p className="text-xs font-medium text-ink-2">
                {allLogsLoading ? 'Procurando sua melhor semana…' : 'Ainda não há outra semana registrada para comparar.'}
              </p>
            )}

            {/* Quantitative habits — bar charts */}
            <div className="grid gap-4 sm:grid-cols-2">
              <WeekBarChart
                label="Água" icon={Droplet}
                weekDates={displayWeekDates} today={today}
                getDayValue={d => getDisplayDay(d).water_ml}
                goal={goals.water_ml}
                formatTotal={v => `${fmtNum(v)} ml`}
                prevTotal={prevTotalFor(d => d.water_ml)}
              />
              <WeekBarChart
                label="Passos" icon={Footprints}
                weekDates={displayWeekDates} today={today}
                getDayValue={d => getDisplayDay(d).steps}
                goal={goals.steps}
                formatTotal={v => fmtNum(v)}
                prevTotal={prevTotalFor(d => d.steps)}
              />
              <WeekBarChart
                label="Leitura" icon={BookOpen}
                weekDates={displayWeekDates} today={today}
                getDayValue={d => getDisplayDay(d).reading_pages}
                goal={goals.reading_pages}
                formatTotal={v => `${v} págs`}
                prevTotal={prevTotalFor(d => d.reading_pages)}
              />
              <WeekBarChart
                label="Estudo" icon={GraduationCap}
                weekDates={displayWeekDates} today={today}
                getDayValue={d => getDisplayDay(d).study_minutes}
                goal={goals.study_minutes}
                formatTotal={fmtStudy}
                prevTotal={prevTotalFor(d => d.study_minutes)}
              />
              <WeekBarChart
                label="Meditação" icon={Wind}
                weekDates={displayWeekDates} today={today}
                getDayValue={d => getDisplayDay(d).meditation_minutes}
                goal={goals.meditation_minutes}
                formatTotal={fmtStudy}
                prevTotal={prevTotalFor(d => d.meditation_minutes)}
              />
            </div>

            {/* Boolean habits — day strips */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="panel">
                <ChartTitle icon={Dumbbell} label="Academia" right={<span className="text-sm text-ink">{gymDaysDisplay}/{goals.gym_days_per_week} dias</span>} />
                <div className="mb-3 text-right">
                  <DeltaVs current={gymDaysDisplay} prev={gymDaysCompareVal} fmtAbs={fmtDias} vs={weekCompareLabel} />
                </div>
                {dayStrip(d => getDisplayDay(d).gym_done)}
                <Track pct={pct(gymDaysDisplay, goals.gym_days_per_week)} state={barState(pct(gymDaysDisplay, goals.gym_days_per_week))} />
              </div>

              <div className="panel">
                <ChartTitle
                  icon={Pill}
                  label="Creatina"
                  right={!isBestWeekMode && streaks.creatine.count > 0 ? (
                    <span className="inline-flex items-center gap-1 text-sm text-ink">
                      <Flame size={12} strokeWidth={2.4} />
                      {streaks.creatine.count}{streaks.creatine.capped ? '+' : ''} dias
                    </span>
                  ) : ''}
                />
                <div className="mb-3 text-right">
                  <DeltaVs current={creatineDaysDisplay} prev={creatineDaysCompareVal} fmtAbs={fmtDias} vs={weekCompareLabel} />
                </div>
                {dayStrip(d => getDisplayDay(d).creatine_done)}
                <p className="font-mono text-[11px] font-semibold text-ink-2">
                  {creatineDaysDisplay} / 7 dias {isBestWeekMode ? 'nessa semana' : 'esta semana'}
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── MÊS ───────────────────────────────────────────────────────── */}
      {tab === 'mes' && (() => {
        const dispDates = monthDayKeys(dispMonthYear, dispMonthMonth);
        const dispMerged = buildMergedMonth(dispMonthYear, dispMonthMonth);
        const stats = monthlyStats(dispMerged, dispMonthYear, dispMonthMonth);

        const prevRef = new Date(curYear, curMonth - 1, 1);
        const otherYear = isBestMonthMode ? curYear : prevRef.getFullYear();
        const otherMonth = isBestMonthMode ? curMonth : prevRef.getMonth();
        const otherDaysInMonth = new Date(otherYear, otherMonth + 1, 0).getDate();
        const windowLen = Math.min(daysElapsed, dispDates.length, otherDaysInMonth);

        const otherMerged = buildMergedMonth(otherYear, otherMonth);
        const windowStats = monthlyStats(dispMerged, dispMonthYear, dispMonthMonth, windowLen);
        const otherStats = monthlyStats(otherMerged, otherYear, otherMonth, windowLen);

        // "Totais do mês" é sempre o mês atual de fato (independe de estar
        // exibindo o melhor mês nos gráficos acima), comparado com o mesmo
        // período do mês passado ou do melhor mês, e projetado pro mês inteiro.
        const curMonthTotals = isBestMonthMode ? otherStats : windowStats;
        const compareMonthTotals = isBestMonthMode ? windowStats : otherStats;
        const projFactor = daysElapsed > 0 ? daysInCurMonth / daysElapsed : 1;
        const fmtLitros = (v: number) => `${(v / 1000).toFixed(1)} L`;
        const fmtDiasR = (v: number) => `${Math.round(v)} ${Math.round(v) === 1 ? 'dia' : 'dias'}`;
        const fmtPaginas = (v: number) => `${Math.round(v)} páginas`;
        const fmtStudyR = (v: number) => fmtStudy(Math.round(v));
        const fmtNumR = (v: number) => fmtNum(Math.round(v));

        const monthTotalsItems = [
          { label: 'Água consumida', icon: Droplet, cur: curMonthTotals.water, compare: compareMonthTotals.water, fmtVal: fmtLitros },
          { label: 'Passos dados', icon: Footprints, cur: curMonthTotals.steps, compare: compareMonthTotals.steps, fmtVal: fmtNumR },
          { label: 'Páginas lidas', icon: BookOpen, cur: curMonthTotals.pages, compare: compareMonthTotals.pages, fmtVal: fmtPaginas },
          { label: 'Dias de treino', icon: Dumbbell, cur: curMonthTotals.gym, compare: compareMonthTotals.gym, fmtVal: fmtDiasR },
          { label: 'Creatina tomada', icon: Pill, cur: curMonthTotals.creatine, compare: compareMonthTotals.creatine, fmtVal: fmtDiasR },
          { label: 'Horas de estudo', icon: GraduationCap, cur: curMonthTotals.study, compare: compareMonthTotals.study, fmtVal: fmtStudyR },
          { label: 'Meditação total', icon: Wind, cur: curMonthTotals.meditation, compare: compareMonthTotals.meditation, fmtVal: fmtStudyR },
        ];

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="label-muted">
                  {isBestMonthMode ? 'Seu melhor mês: ' : ''}{MONTH_PT[dispMonthMonth]} {dispMonthYear}
                  {' '}· {stats.daysLogged} dias registrados
                </p>
                <p className="mt-1 text-xs font-medium text-ink-2">
                  Comparativo dos primeiros {windowLen} dias vs {MONTH_PT[otherMonth]} {otherYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (monthCompareMode === 'last') { loadAllLogs(); setMonthCompareMode('best'); }
                  else setMonthCompareMode('last');
                }}
                className="btn btn-sm"
              >
                {monthCompareMode === 'best' ? 'Voltar ao mês atual' : 'Comparar com melhor mês'}
              </button>
            </div>
            {monthCompareMode === 'best' && !bestMonth && (
              <p className="text-xs font-medium text-ink-2">
                {allLogsLoading ? 'Procurando seu melhor mês…' : 'Ainda não há outro mês registrado para comparar.'}
              </p>
            )}

            {!monthFetched ? (
              <p className="label-muted text-center">Carregando dados do mês...</p>
            ) : (
              <div className="space-y-4">
                <MonthBarChart
                  label="Água" icon={Droplet}
                  dates={dispDates} today={today} goal={goals.water_ml}
                  getDayValue={d => dispMerged[d]?.water_ml ?? 0}
                  formatTotal={v => `${fmtNum(v)} ml`}
                  deltaCurrent={windowStats.water} deltaPrev={otherStats.water} compareLabel={monthCompareLabel}
                />
                <MonthBarChart
                  label="Passos" icon={Footprints}
                  dates={dispDates} today={today} goal={goals.steps}
                  getDayValue={d => dispMerged[d]?.steps ?? 0}
                  formatTotal={fmtNum}
                  deltaCurrent={windowStats.steps} deltaPrev={otherStats.steps} compareLabel={monthCompareLabel}
                />
                <MonthBarChart
                  label="Leitura" icon={BookOpen}
                  dates={dispDates} today={today} goal={goals.reading_pages}
                  getDayValue={d => dispMerged[d]?.reading_pages ?? 0}
                  formatTotal={v => `${v} págs`}
                  deltaCurrent={windowStats.pages} deltaPrev={otherStats.pages} compareLabel={monthCompareLabel}
                />
                <MonthBarChart
                  label="Estudo" icon={GraduationCap}
                  dates={dispDates} today={today} goal={goals.study_minutes}
                  getDayValue={d => dispMerged[d]?.study_minutes ?? 0}
                  formatTotal={fmtStudy}
                  deltaCurrent={windowStats.study} deltaPrev={otherStats.study} compareLabel={monthCompareLabel}
                />
                <MonthBarChart
                  label="Meditação" icon={Wind}
                  dates={dispDates} today={today} goal={goals.meditation_minutes}
                  getDayValue={d => dispMerged[d]?.meditation_minutes ?? 0}
                  formatTotal={fmtStudy}
                  deltaCurrent={windowStats.meditation} deltaPrev={otherStats.meditation} compareLabel={monthCompareLabel}
                />
                <MonthBoolStrip
                  label="Academia" icon={Dumbbell}
                  dates={dispDates} today={today}
                  getDayDone={d => dispMerged[d]?.gym_done ?? false}
                  total={`${stats.gym}`} goalLabel=" dias"
                  deltaCurrent={windowStats.gym} deltaPrev={otherStats.gym} compareLabel={monthCompareLabel}
                />
                <MonthBoolStrip
                  label="Creatina" icon={Pill}
                  dates={dispDates} today={today}
                  getDayDone={d => dispMerged[d]?.creatine_done ?? false}
                  total={`${stats.creatine}`} goalLabel=" dias"
                  deltaCurrent={windowStats.creatine} deltaPrev={otherStats.creatine} compareLabel={monthCompareLabel}
                />

                {/* Totais do mês */}
                <div className="panel">
                  <p className="label">Totais do mês</p>
                  <p className="mb-4 mt-1 text-xs font-medium text-ink-2">
                    Projeção pelo ritmo dos primeiros {daysElapsed} {daysElapsed === 1 ? 'dia' : 'dias'} · comparado com {monthCompareLabel}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {monthTotalsItems.map(item => {
                      const Icon = item.icon;
                      const projected = item.cur * projFactor;
                      return (
                        <div key={item.label} className="inset flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="label-muted truncate">{item.label}</span>
                            <Icon size={13} strokeWidth={2.4} className="shrink-0 text-ink" />
                          </div>
                          <p className="num text-xl leading-none">{item.fmtVal(item.cur)}</p>
                          <p className="text-[11px] font-medium text-ink-2">Projeção p/ o mês: {item.fmtVal(projected)}</p>
                          <div className="mt-0.5">
                            <DeltaVs current={item.cur} prev={item.compare} fmtAbs={item.fmtVal} vs={monthCompareLabel} showPct />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Totais por mês */}
            {monthFetched && (() => {
              const MONTHS_TO_COMPARE = 6;
              const monthCols = Array.from({ length: MONTHS_TO_COMPARE }, (_, i) => {
                const idx = MONTHS_TO_COMPARE - 1 - i;
                const ref = new Date(curYear, curMonth - idx, 1);
                const cy = ref.getFullYear();
                const cm = ref.getMonth();
                const daysIn = new Date(cy, cm + 1, 0).getDate();
                const isCurrent = cy === curYear && cm === curMonth;
                const elapsed = isCurrent ? daysElapsed : daysIn;
                const src = buildMergedMonth(cy, cm);
                const stats = monthlyStats(src, cy, cm, elapsed);
                const projFactor = isCurrent && daysElapsed > 0 ? daysIn / daysElapsed : 1;
                const projected: StatsLite | null = isCurrent ? {
                  water: Math.round(stats.water * projFactor),
                  steps: Math.round(stats.steps * projFactor),
                  pages: Math.round(stats.pages * projFactor),
                  gym: Math.min(daysIn, Math.round(stats.gym * projFactor)),
                  creatine: Math.min(daysIn, Math.round(stats.creatine * projFactor)),
                  study: Math.round(stats.study * projFactor),
                  meditation: Math.round(stats.meditation * projFactor),
                } : null;
                return {
                  key: `${cy}-${cm}`,
                  label: `${MONTH_PT[cm]}/${String(cy).slice(2)}`,
                  isCurrent,
                  stats,
                  projected,
                };
              });

              const rows: {
                label: string; icon: typeof Droplet;
                get: (s: StatsLite) => number;
                fmt: (v: number) => string;
              }[] = [
                { label: 'Água consumida', icon: Droplet, get: s => s.water, fmt: v => `${fmtNum(Math.round(v / 1000))} litros` },
                { label: 'Passos dados', icon: Footprints, get: s => s.steps, fmt: v => fmtNum(v) },
                { label: 'Páginas lidas', icon: BookOpen, get: s => s.pages, fmt: v => `${v} páginas` },
                { label: 'Dias de treino', icon: Dumbbell, get: s => s.gym, fmt: v => `${v} dias` },
                { label: 'Creatina tomada', icon: Pill, get: s => s.creatine, fmt: v => `${v} dias` },
                { label: 'Horas de estudo', icon: GraduationCap, get: s => s.study, fmt: v => fmtStudy(v) },
                { label: 'Meditação total', icon: Wind, get: s => s.meditation, fmt: v => fmtStudy(v) },
              ];

              return (
                <div className="panel">
                  <p className="label">Totais por mês</p>
                  <p className="mb-5 mt-1 text-xs font-medium text-ink-2">Comparativo lado a lado — o mês atual mostra o total até hoje e a projeção para o fim do mês</p>
                  <div className="overflow-x-auto">
                    <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-label text-ink-3 sm:hidden">deslize para o lado →</p>
                    <div className="min-w-max space-y-3">
                      {rows.map(row => {
                        const Icon = row.icon;
                        return (
                          <div key={row.label} className="inset">
                            <div className="mb-3 flex items-center gap-2">
                              <Icon size={14} strokeWidth={2.4} className="text-ink" />
                              <span className="label">{row.label}</span>
                            </div>
                            <div className="flex gap-5">
                              {monthCols.map(c => (
                                <div key={c.key} className={cx('w-24 shrink-0', c.isCurrent && 'border-l-2 border-ink pl-2')}>
                                  <p className="label-muted mb-1">{c.label}</p>
                                  <p className="num text-sm text-ink">{row.fmt(row.get(c.stats))}</p>
                                  {c.projected && (
                                    <p className="mt-0.5 font-mono text-[11px] font-medium italic text-ink-2">proj. {row.fmt(row.get(c.projected))}</p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        );
      })()}

      {/* ── ANO ───────────────────────────────────────────────────────── */}
      {tab === 'ano' && (() => {
        const year = new Date().getFullYear();

        // Célula da tabela anual: cheia ≥80%, contorno 50–79%, tracejada <50%.
        const yearCellCls = (avg: number) =>
          avg >= 80 ? 'border-done bg-done text-paper' :
          avg >= 50 ? 'border-part text-part' :
          avg > 0 ? 'border-dashed border-low text-low' :
          'border-rule-soft bg-paper-2 text-ink-3';

        return (
          <div className="space-y-4">
            <div className="panel">
              <p className="label mb-5">{year} — visão anual</p>

              {!yearFetched ? (
                <p className="label-muted text-center">Carregando dados do ano...</p>
              ) : (
                <div className="overflow-x-auto">
                  <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-label text-ink-3 sm:hidden">deslize para o lado →</p>
                  <table className="w-full min-w-[600px] text-sm">
                    <thead>
                      <tr>
                        <th className="label-muted sticky left-0 z-10 w-24 bg-paper pb-3 pr-2 text-left sm:w-28">Meta</th>
                        {MONTH_PT.map(m => (
                          <th key={m} className="label-muted px-1 pb-3 text-center">{m}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="space-y-1">
                      {[
                        { label: 'Água', icon: Droplet, fn: (d: DailyData) => pct(d.water_ml, goals.water_ml) },
                        { label: 'Passos', icon: Footprints, fn: (d: DailyData) => pct(d.steps, goals.steps) },
                        { label: 'Leitura', icon: BookOpen, fn: (d: DailyData) => pct(d.reading_pages, goals.reading_pages) },
                        { label: 'Academia', icon: Dumbbell, fn: (d: DailyData) => d.gym_done ? 100 : 0 },
                        { label: 'Creatina', icon: Pill, fn: (d: DailyData) => d.creatine_done ? 100 : 0 },
                        { label: 'Estudo', icon: GraduationCap, fn: (d: DailyData) => pct(d.study_minutes, goals.study_minutes) },
                        { label: 'Meditação', icon: Wind, fn: (d: DailyData) => pct(d.meditation_minutes, goals.meditation_minutes) },
                      ].map(row => {
                        const Icon = row.icon;
                        return (
                          <tr key={row.label} className="border-t border-rule-soft">
                            <td className="sticky left-0 z-10 bg-paper py-2 pr-3">
                              <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                                <Icon size={12} strokeWidth={2.4} />
                                {row.label}
                              </span>
                            </td>
                            {Array.from({ length: 12 }, (_, m) => {
                              const firstDay = dateStr(new Date(year, m, 1));
                              const isFuture = firstDay > today;
                              if (isFuture) return (
                                <td key={m} className="px-1 py-2 text-center font-mono text-xs text-ink-3">─</td>
                              );
                              const days = new Date(year, m + 1, 0).getDate();
                              let total = 0, count = 0;
                              for (let d = 1; d <= days; d++) {
                                const k = dateStr(new Date(year, m, d));
                                if (k > today) break;
                                const dayData = k === today ? todayData : (yearData[k] ?? emptyDay());
                                total += row.fn(dayData);
                                count++;
                              }
                              const avg = count > 0 ? Math.round(total / count) : 0;
                              return (
                                <td key={m} className="px-1 py-2">
                                  <div className={cx('num border-2 px-1 py-1 text-center text-xs', yearCellCls(avg))}>
                                    {avg}%
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  <div className="mt-6 flex flex-wrap gap-4 font-mono text-[10px] font-semibold uppercase tracking-label text-ink-2">
                    <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-6 border-2 border-done bg-done" /> ≥80%</span>
                    <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-6 border-2 border-part" /> 50–79%</span>
                    <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-6 border-2 border-dashed border-low" /> &lt;50%</span>
                    <span className="flex items-center gap-1.5"><span className="text-ink-3">─</span> Futuro</span>
                  </div>
                </div>
              )}
            </div>

            {yearFetched && (() => {
              let water = 0, steps = 0, pages = 0, gym = 0, creatine = 0, study = 0, meditation = 0;
              for (const [k, d] of Object.entries({ ...yearData, [today]: todayData })) {
                if (k.startsWith(String(year)) && k <= today) {
                  water += d.water_ml;
                  steps += d.steps;
                  pages += d.reading_pages;
                  if (d.gym_done) gym++;
                  if (d.creatine_done) creatine++;
                  study += d.study_minutes;
                  meditation += d.meditation_minutes;
                }
              }
              return (
                <div className="panel">
                  <p className="label mb-4">Totais do ano</p>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {[
                      { label: 'Água consumida', icon: Droplet, value: `${fmtNum(Math.round(water / 1000))} litros` },
                      { label: 'Passos dados', icon: Footprints, value: fmtNum(steps) },
                      { label: 'Páginas lidas', icon: BookOpen, value: `${pages} páginas` },
                      { label: 'Dias de treino', icon: Dumbbell, value: `${gym} dias` },
                      { label: 'Creatina tomada', icon: Pill, value: `${creatine} dias` },
                      { label: 'Horas de estudo', icon: GraduationCap, value: fmtStudy(study) },
                      { label: 'Meditação total', icon: Wind, value: fmtStudy(meditation) },
                    ].map(item => (
                      <StatTile key={item.label} label={item.label} value={item.value} icon={item.icon} />
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        );
      })()}
    </AppShell>
  );
}
