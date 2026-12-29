'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useTapToggle } from '@/lib/useTapToggle';
import { collection, doc, getDocs, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { Panel, PanelTitle, Score, Seg, StatTile, Track, barState, level, LEVEL_CLASS, cx } from '@/components/ui';
import {
  Footprints, Ruler, Flame, Trophy, Copy, Check, Wifi,
  ChevronLeft, ChevronRight, Upload, RefreshCw,
} from 'lucide-react';
import { copyText, randomId } from '@/lib/platform';

const MONTHS_PT = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const MONTHS_SHORT = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const WEEKDAYS = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const CHART_H = 100;

interface DayData { steps?: number; walking_distance_km?: number; }
type ViewPeriod = 'week' | 'month' | 'year';

interface BarData {
  key: string; label: string; steps: number; km: number;
  isToday?: boolean; isFuture?: boolean;
}

function toDateStr(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function getTodayStr() {
  const t = new Date();
  return toDateStr(t.getFullYear(), t.getMonth(), t.getDate());
}
function getWeekDates(offset = 0): string[] {
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1) + offset * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return toDateStr(d.getFullYear(), d.getMonth(), d.getDate());
  });
}
function fmtSteps(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}
function calcStreak(allData: Record<string, DayData>, goal: number, today: string): number {
  let count = 0;
  const d = new Date(today + 'T12:00:00');
  while (true) {
    const str = toDateStr(d.getFullYear(), d.getMonth(), d.getDate());
    if ((allData[str]?.steps ?? 0) >= goal) { count++; d.setDate(d.getDate() - 1); }
    else break;
  }
  return count;
}
function getFirstDayOffset(year: number, month: number) {
  const dow = new Date(year, month, 1).getDay();
  return dow === 0 ? 6 : dow - 1;
}
// Célula do calendário: nível de heatmap (lv0 … lv4) pela % da meta.
function stepsCell(steps: number, goal: number) {
  if (steps === 0) return LEVEL_CLASS[0];
  return LEVEL_CLASS[level((steps / goal) * 100)];
}
// Barra do gráfico: meta batida = done, parcial (>= 50%) = part, pouco = low.
function barColor(steps: number, goal: number) {
  const p = steps / goal;
  if (p >= 1) return 'bar-done';
  if (p >= 0.5) return 'bar-part';
  return 'bar-low';
}
function getWeekLabel(dates: string[]) {
  if (!dates.length) return '';
  const first = new Date(dates[0] + 'T12:00:00');
  const last  = new Date(dates[6] + 'T12:00:00');
  if (first.getMonth() === last.getMonth())
    return `${first.getDate()}–${last.getDate()} ${MONTHS_SHORT[first.getMonth()]} ${first.getFullYear()}`;
  if (first.getFullYear() === last.getFullYear())
    return `${first.getDate()} ${MONTHS_SHORT[first.getMonth()]} – ${last.getDate()} ${MONTHS_SHORT[last.getMonth()]} ${first.getFullYear()}`;
  return `${first.getDate()} ${MONTHS_SHORT[first.getMonth()]} ${first.getFullYear()} – ${last.getDate()} ${MONTHS_SHORT[last.getMonth()]} ${last.getFullYear()}`;
}

function BarChart({ bars, maxVal, goalSteps, showGoalLine = false }: {
  bars: BarData[]; maxVal: number; goalSteps: number; showGoalLine?: boolean;
}) {
  const goalBottom = showGoalLine && maxVal > 0 && goalSteps <= maxVal
    ? (goalSteps / maxVal) * CHART_H : null;

  const tap = useTapToggle<string>();
  return (
    <div ref={tap.ref}>
      <div className="relative flex items-end gap-px border-b-2 border-ink" style={{ height: CHART_H, overflow: 'visible' }}>
        {goalBottom !== null && (
          <div className="pointer-events-none absolute left-0 right-0 z-10 border-t-2 border-dashed border-ink"
            style={{ bottom: goalBottom }} />
        )}
        {bars.map(({ key, label, steps, km, isToday, isFuture }, i) => {
          const h = maxVal > 0 && steps > 0 && !isFuture
            ? Math.max((steps / maxVal) * CHART_H, 2) : 0;
          return (
            <div key={key}
              style={{ flex: 1, height: CHART_H, display: 'flex', alignItems: 'flex-end', position: 'relative' }}
              className="group/bar" onClick={() => tap.toggle(key)}>
              {steps > 0 && !isFuture && (
                <div className={cx('pointer-events-none absolute bottom-full z-30 mb-1.5',
                  tap.active === key ? 'block' : 'hidden group-hover/bar:block',
                  i < 3 ? 'left-0' : i >= bars.length - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2')}>
                  <div className="dialog px-2.5 py-1.5 font-mono shadow-hard-sm" style={{ minWidth: 76 }}>
                    <p className="whitespace-nowrap text-center text-[10px] font-semibold text-ink">{steps.toLocaleString('pt-BR')} passos</p>
                    {km > 0 && <p className="text-center text-[9px] text-ink-2">{km.toFixed(2)} km</p>}
                    <p className="text-center text-[9px] uppercase text-ink-3">{label}</p>
                  </div>
                </div>
              )}
              <div
                style={{ width: '100%', height: Math.max(h, 2) }}
                className={cx(
                  'transition-all duration-500',
                  steps > 0 && !isFuture
                    ? cx('bar', barColor(steps, goalSteps), isToday && 'today-ring')
                    : isFuture ? 'bg-transparent' : 'border border-rule-soft bg-paper-2',
                )}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-px">
        {bars.map(({ key, label, isToday }) => (
          <div key={key} style={{ flex: 1 }}
            className={cx(
              'truncate text-center font-mono text-[9px] font-semibold uppercase leading-none',
              isToday ? 'text-ink' : 'text-ink-2',
            )}>
            {label}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PassosStats() {
  const { user } = useAuth();
  const todayStr = getTodayStr();

  const [allData, setAllData]       = useState<Record<string, DayData>>({});
  const [loading, setLoading]       = useState(true);
  const [goalSteps, setGoalSteps]   = useState(10000);
  const [currentYear, setCurrentYear]   = useState(new Date().getFullYear());
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth());
  const [healthToken, setHealthToken]   = useState<string | null>(null);
  const [copied, setCopied]         = useState(false);
  const [origin, setOrigin]         = useState('');
  const [importing, setImporting]   = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [viewPeriod, setViewPeriod] = useState<ViewPeriod>('week');
  const [weekOffset, setWeekOffset] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setOrigin(window.location.origin); }, []);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [logsSnap, goalsSnap, tokenSnap] = await Promise.all([
        getDocs(collection(db, 'users', user.uid, 'daily_logs')),
        getDoc(doc(db, 'users', user.uid, 'settings', 'goals')),
        getDoc(doc(db, 'health_tokens', user.uid)),
      ]);
      const data: Record<string, DayData> = {};
      logsSnap.docs.forEach(d => { data[d.id] = d.data() as DayData; });
      setAllData(data);
      if (goalsSnap.exists()) setGoalSteps(goalsSnap.data().steps ?? 10000);
      if (tokenSnap.exists()) {
        setHealthToken(tokenSnap.data().token);
      } else {
        const token = randomId();
        await setDoc(doc(db, 'health_tokens', user.uid), { token, userId: user.uid });
        setHealthToken(token);
      }
    } catch (e) {
      console.error('Erro ao carregar dados de passos:', e);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid, 'daily_logs', getTodayStr()),
      snap => {
        if (snap.exists()) {
          setAllData(prev => ({ ...prev, [getTodayStr()]: snap.data() as DayData }));
        }
      }
    );
    return () => unsub();
  }, [user]);

  // ── today ──────────────────────────────────────────────────────────────────
  const todaySteps = allData[todayStr]?.steps ?? 0;
  const todayKm    = allData[todayStr]?.walking_distance_km ?? 0;
  const stepsPct   = Math.min((todaySteps / goalSteps) * 100, 100);

  const streak  = useMemo(() => calcStreak(allData, goalSteps, todayStr), [allData, goalSteps, todayStr]);
  const bestDay = useMemo(() => {
    let best = { date: '', steps: 0 };
    for (const [date, d] of Object.entries(allData))
      if ((d.steps ?? 0) > best.steps) best = { date, steps: d.steps! };
    return best;
  }, [allData]);
  const totalKmAllTime = useMemo(
    () => Object.values(allData).reduce((a, d) => a + (d.walking_distance_km ?? 0), 0),
    [allData]
  );

  // ── month days (shared by calendar + month chart) ──────────────────────────
  const monthDays = useMemo(() => {
    const days = new Date(currentYear, currentMonth + 1, 0).getDate();
    return Array.from({ length: days }, (_, i) => {
      const date = toDateStr(currentYear, currentMonth, i + 1);
      return { date, day: i + 1, data: allData[date] ?? {} as DayData };
    });
  }, [allData, currentYear, currentMonth]);

  const firstDayOffset = useMemo(
    () => getFirstDayOffset(currentYear, currentMonth),
    [currentYear, currentMonth]
  );

  // ── chart bars ─────────────────────────────────────────────────────────────
  const weekDates = useMemo(() => getWeekDates(weekOffset), [weekOffset]);

  const weekBars = useMemo((): BarData[] =>
    weekDates.map((date, i) => ({
      key: date, label: WEEKDAYS[i],
      steps: allData[date]?.steps ?? 0,
      km:    allData[date]?.walking_distance_km ?? 0,
      isToday: date === todayStr, isFuture: date > todayStr,
    })), [weekDates, allData, todayStr]);

  const monthBars = useMemo((): BarData[] =>
    monthDays.map(({ date, day, data }) => ({
      key: date,
      label: day % 10 === 0 || day === 1 ? String(day) : '',
      steps: data.steps ?? 0,
      km:    data.walking_distance_km ?? 0,
      isToday: date === todayStr, isFuture: date > todayStr,
    })), [monthDays, todayStr]);

  const yearBars = useMemo((): BarData[] => {
    const now = new Date();
    return Array.from({ length: 12 }, (_, m) => {
      const prefix  = `${currentYear}-${String(m + 1).padStart(2, '0')}`;
      const entries = Object.entries(allData).filter(([d]) => d.startsWith(prefix));
      const steps   = entries.reduce((s, [, d]) => s + (d.steps ?? 0), 0);
      const km      = entries.reduce((s, [, d]) => s + (d.walking_distance_km ?? 0), 0);
      const isFuture = currentYear > now.getFullYear() ||
        (currentYear === now.getFullYear() && m > now.getMonth());
      return { key: String(m), label: MONTHS_SHORT[m], steps, km, isFuture };
    });
  }, [allData, currentYear]);

  const chartBars = viewPeriod === 'week' ? weekBars : viewPeriod === 'month' ? monthBars : yearBars;
  const chartMax  = useMemo(
    () => Math.max(...chartBars.map(b => b.steps), goalSteps),
    [chartBars, goalSteps]
  );

  // ── period stats ───────────────────────────────────────────────────────────
  const periodStats = useMemo(() => {
    const active = chartBars.filter(b => !b.isFuture && b.steps > 0);
    const totalSteps = active.reduce((s, b) => s + b.steps, 0);
    const totalKm    = active.reduce((s, b) => s + b.km, 0);
    const n = active.length;
    return {
      totalSteps, totalKm, n,
      avgSteps: n > 0 ? Math.round(totalSteps / n) : 0,
      avgKm:    n > 0 ? totalKm / n : 0,
    };
  }, [chartBars]);

  // ── period navigation ──────────────────────────────────────────────────────
  const periodLabel = useMemo(() => {
    if (viewPeriod === 'week')  return getWeekLabel(weekDates);
    if (viewPeriod === 'month') return `${MONTHS_PT[currentMonth]} ${currentYear}`;
    return String(currentYear);
  }, [viewPeriod, weekDates, currentMonth, currentYear]);

  const now = new Date();
  const isAtCurrentPeriod =
    viewPeriod === 'week'  ? weekOffset >= 0 :
    viewPeriod === 'month' ? currentYear === now.getFullYear() && currentMonth === now.getMonth() :
    currentYear >= now.getFullYear();

  const prevPeriod = () => {
    if (viewPeriod === 'week') { setWeekOffset(o => o - 1); return; }
    if (viewPeriod === 'month') {
      if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(y => y - 1); }
      else setCurrentMonth(m => m - 1);
    } else setCurrentYear(y => y - 1);
  };
  const nextPeriod = () => {
    if (isAtCurrentPeriod) return;
    if (viewPeriod === 'week') { setWeekOffset(o => o + 1); return; }
    if (viewPeriod === 'month') {
      if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(y => y + 1); }
      else setCurrentMonth(m => m + 1);
    } else setCurrentYear(y => y + 1);
  };

  // calendar-only navigation (always navigates months)
  const prevMonth = () => {
    if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(y => y - 1); }
    else setCurrentMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (currentYear === now.getFullYear() && currentMonth === now.getMonth()) return;
    if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(y => y + 1); }
    else setCurrentMonth(m => m + 1);
  };

  const copyUrl = () => {
    if (!healthToken || !origin) return;
    void copyText(`${origin}/api/health/import?token=${healthToken}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !healthToken) return;
    setImporting(true);
    setImportResult(null);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res  = await fetch(`/api/health/import?token=${healthToken}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(json),
      });
      const data = await res.json();
      if (res.ok) {
        setImportResult(data.message ?? `✅ ${data.datesProcessed} dias importados`);
        await loadData();
      } else {
        setImportResult(`❌ ${data.error ?? 'Erro ao importar'}`);
      }
    } catch (err) {
      setImportResult(`❌ Erro: ${String(err)}`);
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  if (loading) {
    return <div className="label-muted flex h-48 items-center justify-center">Carregando dados...</div>;
  }

  const avgLabel = viewPeriod === 'year' ? 'Méd./mês' : 'Méd./dia';

  return (
    <div className="space-y-4 sm:space-y-5">

      {/* Refresh */}
      <div className="flex justify-end">
        <button type="button" onClick={loadData} disabled={loading} className="btn btn-sm">
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </div>

      {/* Today */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Panel className="sm:col-span-2">
          <PanelTitle icon={Footprints} right={<Score size="sm">{Math.round(stepsPct)}%</Score>}>Passos hoje</PanelTitle>
          <p className="num mb-3 text-4xl leading-none text-ink">
            {todaySteps.toLocaleString('pt-BR')}
            <span className="ml-2 font-mono text-base font-medium text-ink-2">/ {goalSteps.toLocaleString('pt-BR')}</span>
          </p>
          <Track pct={stepsPct} state={barState(stepsPct)} size="lg" />
          <p className="mt-2 font-mono text-[11px] text-ink-2">
            {todaySteps >= goalSteps ? '🎉 Meta batida hoje!' : `Faltam ${(goalSteps - todaySteps).toLocaleString('pt-BR')} passos`}
          </p>
        </Panel>
        <Panel>
          <PanelTitle icon={Ruler}>Distância</PanelTitle>
          <p className="num text-3xl leading-none text-ink lg:text-4xl">
            {todayKm.toFixed(2)}<span className="ml-1 font-mono text-base font-medium text-ink-2">km</span>
          </p>
          <p className="label-muted mt-2">hoje</p>
        </Panel>
      </div>

      {/* Records */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <StatTile label="Sequência atual" value={streak} sub="dias com meta" icon={Flame} tone={streak > 0 ? 'done' : undefined} />
        <StatTile
          label="Melhor dia"
          value={bestDay.steps.toLocaleString('pt-BR')}
          sub={bestDay.date
            ? `passos · ${new Date(bestDay.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}`
            : 'passos'}
          icon={Trophy}
        />
        <StatTile label="Total percorrido" value={`${totalKmAllTime.toFixed(0)} km`} sub="desde o início" icon={Ruler} />
      </div>

      <div className="grid gap-4 sm:gap-5 2xl:grid-cols-2">
      {/* Period analysis */}
      <Panel>
        {/* Tabs */}
        <Seg
          grow
          className="mb-4"
          value={viewPeriod}
          onChange={setViewPeriod}
          options={[
            { value: 'week',  label: 'Semana' },
            { value: 'month', label: 'Mês' },
            { value: 'year',  label: 'Ano' },
          ]}
        />

        {/* Navigation */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <button type="button" onClick={prevPeriod} className="btn btn-icon" aria-label="Período anterior">
            <ChevronLeft size={16} />
          </button>
          <span className="label truncate">{periodLabel}</span>
          <button type="button" onClick={nextPeriod} disabled={isAtCurrentPeriod} className="btn btn-icon" aria-label="Próximo período">
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Bar chart */}
        <BarChart bars={chartBars} maxVal={chartMax} goalSteps={goalSteps}
          showGoalLine={viewPeriod !== 'year'} />

        {/* Stats */}
        <div className="rule mt-5 grid grid-cols-2 gap-2 pt-4 sm:gap-3">
          <StatTile label="Total Passos"        value={periodStats.totalSteps.toLocaleString('pt-BR')} />
          <StatTile label="Distância Total"     value={<>{periodStats.totalKm.toFixed(1)}<span className="ml-1 text-sm font-medium text-ink-2">km</span></>} />
          <StatTile label={`${avgLabel} Passos`} value={periodStats.avgSteps.toLocaleString('pt-BR')} />
          <StatTile label={`${avgLabel} Dist.`}  value={<>{periodStats.avgKm.toFixed(1)}<span className="ml-1 text-sm font-medium text-ink-2">km</span></>} />
        </div>
        <p className="label-muted mt-2 text-right">
          Média sobre {periodStats.n} {viewPeriod === 'year' ? 'meses' : 'dias'} com dados
        </p>
      </Panel>

      {/* Calendar */}
      <Panel>
        <div className="mb-4 flex items-center justify-between gap-2">
          <button type="button" onClick={prevMonth} className="btn btn-icon" aria-label="Mês anterior">
            <ChevronLeft size={16} />
          </button>
          <h3 className="label truncate">{MONTHS_PT[currentMonth]} {currentYear}</h3>
          <button type="button" onClick={nextMonth}
            disabled={currentYear === now.getFullYear() && currentMonth === now.getMonth()}
            className="btn btn-icon" aria-label="Próximo mês">
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="mb-1.5 grid grid-cols-7 gap-1">
          {WEEKDAYS.map(d => (
            <div key={d} className="text-center font-mono text-[10px] font-semibold uppercase tracking-label text-ink-2">{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: firstDayOffset }).map((_, i) => <div key={i} className="h-14" />)}
          {monthDays.map(({ date, day, data }) => {
            const steps    = data.steps ?? 0;
            const km       = data.walking_distance_km ?? 0;
            const isFuture = date > todayStr;
            const isToday  = date === todayStr;
            return (
              <div key={date}
                title={steps > 0 ? `${steps.toLocaleString('pt-BR')} passos · ${km.toFixed(2)} km` : undefined}
                className={cx(
                  'cell relative flex h-14 w-full items-center justify-center p-0.5 font-mono',
                  isFuture ? 'lv-future' : stepsCell(steps, goalSteps),
                  isToday && 'today-ring',
                )}>
                {/* conteúdo sobre um chip de papel, pra ler em cima da hachura / cor */}
                <div className={cx(
                  'flex min-w-0 max-w-full flex-col items-center gap-px px-0.5 py-0.5 leading-none',
                  isFuture ? 'text-ink-3' : 'bg-paper text-ink',
                )}>
                  <span className="text-xs font-semibold">{day}</span>
                  {steps > 0 && !isFuture && (
                    <span className="text-[9px] font-semibold">{fmtSteps(steps)}</span>
                  )}
                  {km > 0 && !isFuture && (
                    <span className="hidden text-[8px] text-ink-2 min-[400px]:inline">{km.toFixed(1)}km</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="rule-soft mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 font-mono text-[10px] font-semibold uppercase tracking-label text-ink-2">
          <span className="flex items-center gap-1.5"><span className="cell lv4 h-3 w-3" /> Meta</span>
          <span className="flex items-center gap-1.5"><span className="cell lv3 h-3 w-3" /> Parcial</span>
          <span className="flex items-center gap-1.5"><span className="cell lv1 h-3 w-3" /> Pouco</span>
          <span className="flex items-center gap-1.5"><span className="cell lv0 h-3 w-3" /> Sem dados</span>
        </div>
      </Panel>

      </div>

      {/* Health Auto Export setup */}
      <Panel>
        <PanelTitle icon={Wifi}>Health Auto Export Pro</PanelTitle>
        <p className="mb-3 text-xs text-ink-2">
          Sincronize automaticamente com o Apple Saúde. O app enviará os dados para este endpoint a cada sync.
        </p>

        {healthToken ? (
          <>
            <div className="inset break-all font-mono text-[10px] leading-relaxed text-ink-2">
              {origin}/api/health/import?token=<span className="font-semibold text-ink">{healthToken.slice(0, 12)}…</span>
            </div>
            <button type="button" onClick={copyUrl} className="btn btn-sm mt-3 w-full">
              {copied ? <><Check size={13} /> Copiado!</> : <><Copy size={13} /> Copiar URL</>}
            </button>
            <div className="rule-soft mt-3 pt-3">
              <p className="label-muted mb-2">Importar histórico</p>
              <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
              <button type="button" onClick={() => fileRef.current?.click()} disabled={importing} className="btn btn-sm w-full">
                {importing
                  ? <><span className="h-3 w-3 animate-spin border-2 border-ink border-t-transparent" /> Importando...</>
                  : <><Upload size={13} /> Selecionar JSON exportado</>}
              </button>
              {importResult && <p className="mt-2 text-center font-mono text-xs text-ink-2">{importResult}</p>}
            </div>
          </>
        ) : (
          <div className="hatch h-10 animate-pulse border border-ink" />
        )}

        <div className="rule-soft mt-4 space-y-2 pt-4">
          <p className="label-muted mb-2">Como configurar</p>
          {[
            'Abra o Health Auto Export Pro',
            'Vá em Export Destinations → Add Destination → REST API',
            'Cole a URL acima · Method: POST',
            'Em Metrics, selecione Steps e Walking + Running Distance',
            'Ative Auto Export e defina frequência (ex: a cada hora)',
            'Para importar histórico: toque em Export Now → All Data',
          ].map((step, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-px flex h-4 w-4 shrink-0 items-center justify-center bg-ink font-mono text-[9px] font-bold text-paper">{i + 1}</span>
              <span className="font-mono text-[11px] leading-snug text-ink-2">{step}</span>
            </div>
          ))}
        </div>
      </Panel>

    </div>
  );
}
