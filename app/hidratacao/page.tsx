'use client';

import AppShell from '@/components/AppShell';
import { Panel, PanelTitle, Score, Track, Field, inputCls } from '@/components/ui';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { collection, doc, setDoc, increment, onSnapshot, getDocs } from 'firebase/firestore';
import { Droplet, History, ChevronDown } from 'lucide-react';
import { useTapToggle } from '@/lib/useTapToggle';

// ─── constants ────────────────────────────────────────────────────────────────

const META = 4000;
const DAYS_SHORT   = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

// ─── helpers ──────────────────────────────────────────────────────────────────

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function dStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function fmtMl(ml: number) {
  if (ml === 0) return '0ml';
  return ml >= 1000 ? `${(ml / 1000).toFixed(ml % 1000 === 0 ? 0 : 1)}L` : `${ml}ml`;
}

// ─── Bar chart component ──────────────────────────────────────────────────────

interface BarDatum {
  key: string;
  label: string;
  sublabel?: string;
  value: number;
  isHighlight?: boolean;
  isFuture?: boolean;
  isEmpty?: boolean;
}

function BarChart({
  data, maxVal, goalVal, height = 100, gapClass = 'gap-1',
}: {
  data: BarDatum[];
  maxVal: number;
  goalVal: number;
  height?: number;
  gapClass?: string;
}) {
  const goalPct = maxVal > 0 ? Math.min(goalVal / maxVal * 100, 97) : 50;
  const tap = useTapToggle<string>();

  return (
    <div ref={tap.ref} className="relative" style={{ height }}>
      {/* Goal dashed line */}
      {maxVal > 0 && (
        <div className="pointer-events-none absolute left-0 right-0 flex items-center z-10"
          style={{ bottom: `${goalPct}%` }}>
          <div className="flex-1 border-t border-dashed border-ink" />
          <span className="shrink-0 pl-1 font-mono text-[8px] font-semibold uppercase tracking-label text-ink-2">meta</span>
        </div>
      )}

      {/* Bars */}
      <div className={`absolute inset-0 flex items-end ${gapClass}`}>
        {data.map(d => {
          const h = d.isFuture || d.isEmpty
            ? 2
            : d.value > 0
              ? Math.max(d.value / maxVal * 100, 3)
              : 2;
          const metGoal = d.value >= goalVal;

          let barCls: string;
          if (d.isEmpty || d.value === 0) {
            barCls = 'border border-rule-soft bg-paper-2';
          } else if (metGoal) {
            barCls = 'bar-done';
          } else if (d.value / goalVal < 0.39) {
            barCls = 'bar-low';
          } else {
            barCls = 'bar-part';
          }

          return (
            <div key={d.key}
              style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', position: 'relative' }}
              className="group/bar" onClick={() => tap.toggle(d.key)}>
              {/* Tooltip (passar o mouse ou tocar na barra) */}
              {!d.isFuture && d.value > 0 && (
                <div className={`pointer-events-none absolute bottom-full mb-1 left-1/2 -translate-x-1/2 z-20 transition-opacity ${tap.active === d.key ? 'opacity-100' : 'opacity-0 group-hover/bar:opacity-100'}`}>
                  <div className="dialog px-2 py-1 shadow-hard-sm whitespace-nowrap">
                    <p className="font-mono text-[9px] font-semibold text-ink">{fmtMl(d.value)}</p>
                    {d.sublabel && <p className="font-mono text-[8px] text-ink-2">{d.sublabel}</p>}
                  </div>
                </div>
              )}
              <div
                style={{ width: '85%', height: `${h}%` }}
                className={`transition-all duration-500 ${barCls} ${d.isHighlight && d.value > 0 && gapClass !== 'gap-px' ? 'today-ring' : ''}`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HidratacaoPage() {
  const { user } = useAuth();

  const [loading,     setLoading]     = useState(false);
  const [mensagem,    setMensagem]    = useState('');
  const [showPassado, setShowPassado] = useState(false);

  const [waterToday, setWaterToday] = useState(0);
  const [allLogs,    setAllLogs]    = useState<Record<string, number>>({});

  const [mlPassado,   setMlPassado]   = useState('500');
  const [dataPassada, setDataPassada] = useState('');

  // ── Real-time today ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!user) return;
    const ref = doc(db, 'users', user.uid, 'daily_logs', todayStr());
    const unsub = onSnapshot(ref, snap => {
      setWaterToday(snap.exists() ? snap.data().water_ml || 0 : 0);
    });
    return () => unsub();
  }, [user]);

  // ── Historical logs ────────────────────────────────────────────────────────
  const loadLogs = useCallback(async () => {
    if (!user) return;
    const snap = await getDocs(collection(db, 'users', user.uid, 'daily_logs'));
    const logs: Record<string, number> = {};
    snap.docs.forEach(d => { if (d.data().water_ml) logs[d.id] = d.data().water_ml; });
    setAllLogs(logs);
  }, [user]);

  useEffect(() => { loadLogs(); }, [loadLogs]);

  // ── Add water ──────────────────────────────────────────────────────────────
  const addWater = async (ml: number, targetDate: string) => {
    if (!user) return;
    setLoading(true);
    setMensagem('');
    try {
      await setDoc(
        doc(db, 'users', user.uid, 'daily_logs', targetDate),
        { water_ml: increment(ml), updatedAt: new Date() },
        { merge: true }
      );
      if (targetDate !== todayStr()) {
        setAllLogs(prev => ({ ...prev, [targetDate]: (prev[targetDate] ?? 0) + ml }));
        setMensagem(`+${ml}ml adicionados para ${targetDate.split('-').reverse().join('/')}`);
        setDataPassada('');
        setMlPassado('500');
        setShowPassado(false);
        setTimeout(() => setMensagem(''), 4000);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  // ── Combined log map (today from real-time) ────────────────────────────────
  const logs = useMemo(() => ({ ...allLogs, [todayStr()]: waterToday }), [allLogs, waterToday]);

  // ── Week data ──────────────────────────────────────────────────────────────
  const weekData = useMemo<BarDatum[]>(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const str = dStr(d);
      return {
        key: str,
        label: DAYS_SHORT[d.getDay()],
        value: logs[str] ?? 0,
        isHighlight: i === 6,
      };
    });
  }, [logs]);

  const weekMax       = Math.max(...weekData.map(d => d.value), META);
  const weekTotal     = weekData.reduce((s, d) => s + d.value, 0);
  const weekGoalDays  = weekData.filter(d => d.value >= META).length;

  // ── Month data ─────────────────────────────────────────────────────────────
  const monthData = useMemo<BarDatum[]>(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const today = todayStr();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const d = i + 1;
      const str = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const isFuture = str > today;
      return {
        key: str,
        label: String(d),
        sublabel: `dia ${d}`,
        value: isFuture ? 0 : (logs[str] ?? 0),
        isHighlight: str === today,
        isFuture,
      };
    });
  }, [logs]);

  const monthMax       = Math.max(...monthData.filter(d => !d.isFuture).map(d => d.value), META);
  const monthTotal     = monthData.filter(d => !d.isFuture).reduce((s, d) => s + d.value, 0);
  const monthGoalDays  = monthData.filter(d => !d.isFuture && d.value >= META).length;
  const monthActiveDays = monthData.filter(d => !d.isFuture && d.value > 0).length;

  // ── Year data (avg/dia por mês) ────────────────────────────────────────────
  const yearData = useMemo<BarDatum[]>(() => {
    const year = new Date().getFullYear();
    const today = todayStr();
    const curMonth = new Date().getMonth();
    return Array.from({ length: 12 }, (_, m) => {
      const prefix = `${year}-${String(m+1).padStart(2,'0')}`;
      const daysInMonth = new Date(year, m + 1, 0).getDate();
      let total = 0; let active = 0;
      for (let d = 1; d <= daysInMonth; d++) {
        const str = `${prefix}-${String(d).padStart(2,'0')}`;
        if (str > today) break;
        const ml = logs[str] ?? 0;
        if (ml > 0) { total += ml; active++; }
      }
      const avg = active > 0 ? Math.round(total / active) : 0;
      return {
        key: String(m),
        label: MONTHS_SHORT[m],
        sublabel: active > 0 ? `${active} dias` : undefined,
        value: avg,
        isHighlight: m === curMonth,
        isEmpty: m > curMonth || active === 0,
      };
    });
  }, [logs]);

  const yearMax = Math.max(...yearData.map(d => d.value), META);
  const curMonth = new Date().getMonth();

  // ── Today progress ─────────────────────────────────────────────────────────
  const pct       = Math.min((waterToday / META) * 100, 100);
  const remaining = Math.max(META - waterToday, 0);

  return (
    <AppShell title="Hidratação" subtitle={`Meta diária de ${fmtMl(META)}.`} icon={Droplet} right={<Score>{Math.round(pct)}%</Score>}>

      {/* ── Header + quick-add ── */}
      <Panel>
        <PanelTitle icon={Droplet} right={`de ${fmtMl(META)}`}>Hoje</PanelTitle>
        <div className="mb-3 flex items-end justify-between gap-4">
          <p className="num text-4xl leading-none text-ink sm:text-5xl">{fmtMl(waterToday)}</p>
          <p className="label-muted text-right">
            {remaining > 0 ? `faltam ${fmtMl(remaining)}` : 'meta atingida hoje'}
          </p>
        </div>

        {/* Progress bar */}
        <Track pct={pct} size="lg" className="mb-5" />

        {/* Quick-add buttons */}
        <div className="flex flex-wrap gap-2">
          {[100, 250, 500, 750, 1000].map(ml => (
            <button key={ml}
              onClick={() => addWater(ml, todayStr())}
              disabled={loading}
              className="btn">
              <Droplet size={12} />
              +{ml >= 1000 ? '1L' : `${ml}ml`}
            </button>
          ))}
        </div>

        {/* Success message */}
        {mensagem && (
          <div className="mt-3 flex items-center gap-2 border-2 border-done px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-label text-done">
            <Droplet size={12} /> {mensagem}
          </div>
        )}
      </Panel>

      {/* ── Week + Month charts ── */}
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-2 2xl:grid-cols-3">

        {/* Week */}
        <Panel>
          <PanelTitle right={<><span className="num text-ink">{fmtMl(weekTotal)}</span> · {weekGoalDays}/7 metas</>}>Semana</PanelTitle>
          <p className="mb-4 label-muted">Últimos 7 dias</p>

          <BarChart data={weekData} maxVal={weekMax} goalVal={META} height={90} />

          <div className="mt-2 flex gap-1">
            {weekData.map(d => (
              <div key={d.key} style={{ flex: 1 }}
                className={`text-center font-mono text-[9px] font-semibold uppercase ${d.isHighlight ? 'text-ink' : 'text-ink-2'}`}>
                {d.label}
              </div>
            ))}
          </div>
        </Panel>

        {/* Month */}
        <Panel>
          <PanelTitle right={<><span className="num text-ink">{fmtMl(monthTotal)}</span> · {monthGoalDays} metas</>}>
            {MONTHS_SHORT[new Date().getMonth()]}
          </PanelTitle>
          <p className="mb-4 label-muted">{monthActiveDays} dias com registro</p>

          <BarChart data={monthData} maxVal={monthMax} goalVal={META} height={90} gapClass="gap-px" />

          <div className="mt-2 flex gap-px">
            {monthData.map(d => (
              <div key={d.key} style={{ flex: 1 }}
                className={`text-center font-mono text-[8px] font-semibold ${
                  d.isHighlight
                    ? 'text-ink'
                    : d.isFuture
                      ? 'text-transparent'
                      : Number(d.label) % 5 === 0
                        ? 'text-ink-2'
                        : 'text-transparent'
                }`}>
                {Number(d.label) % 5 === 0 || d.isHighlight ? d.label : '.'}
              </div>
            ))}
          </div>
        </Panel>

      {/* ── Year chart ── */}
      <Panel className="lg:col-span-2 2xl:col-span-1">
        <PanelTitle right={`média diária por mês · meta ${fmtMl(META)}/dia`}>
          {new Date().getFullYear()}
        </PanelTitle>
        <p className="mb-4 label-muted">
          Média de {fmtMl(yearData[curMonth]?.value ?? 0)}/dia este mês
        </p>

        <BarChart data={yearData} maxVal={yearMax} goalVal={META} height={90} />

        <div className="mt-2 flex gap-1">
          {yearData.map(d => (
            <div key={d.key} style={{ flex: 1 }}
              className={`text-center font-mono text-[9px] font-semibold uppercase ${
                Number(d.key) === curMonth ? 'text-ink' : 'text-ink-2'
              }`}>
              {d.label}
            </div>
          ))}
        </div>
      </Panel>
      </div>

      {/* ── Retroactive form ── */}
      <div className="panel p-0 sm:p-0">
        <button onClick={() => setShowPassado(!showPassado)}
          className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-paper-2 sm:p-5">
          <div className="flex items-center gap-3">
            <History className="shrink-0 text-ink" size={17} />
            <div>
              <p className="label">Registro retroativo</p>
              <p className="mt-0.5 text-xs font-medium text-ink-2">Adicione água a um dia anterior</p>
            </div>
          </div>
          <ChevronDown
            className={`shrink-0 text-ink transition-transform ${showPassado ? 'rotate-180' : ''}`}
            size={17}
          />
        </button>

        {showPassado && (
          <form
            onSubmit={e => { e.preventDefault(); if (dataPassada && mlPassado) addWater(Number(mlPassado), dataPassada); }}
            className="border-t-2 border-ink px-4 pb-4 pt-4 sm:px-5 sm:pb-5">
            <div className="mb-4 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
              <Field label="Data">
                <input type="date" required max={todayStr()} value={dataPassada}
                  onChange={e => setDataPassada(e.target.value)}
                  className={inputCls} />
              </Field>
              <Field label="Quantidade (ml)">
                <input type="number" required min="50" step="50" value={mlPassado}
                  onChange={e => setMlPassado(e.target.value)}
                  className={inputCls} />
              </Field>
            </div>
            <button type="submit" disabled={loading} className="btn-solid w-full">
              <History size={14} /> Salvar no histórico
            </button>
          </form>
        )}
      </div>

    </AppShell>
  );
}
