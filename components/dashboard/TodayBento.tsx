'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { ElementType, ReactNode } from 'react';
import {
  Droplet, Footprints, BookOpen, Dumbbell, Pill, GraduationCap, Wind, Check,
  Flame, Minus, Plus, ListChecks, Target, Smile, PenLine, Brain, X, Repeat,
  Radar, CalendarDays, Sparkles, Lightbulb, TrendingUp, TrendingDown, ChevronRight,
} from 'lucide-react';
import TamagochiCompanion from '@/components/TamagochiCompanion';
import { Track, barState, cx, level, LEVEL_CLASS } from '@/components/ui';
import { useDayNotes, useBrainDump, EMPTY_TOP3, type Top3Item } from '@/lib/dayNotes';

// Aba "Hoje" do dashboard em grade bento: cartões menores, cada um com um
// desenho próprio (copo que enche, anéis, barras da semana, radar, heatmap)
// e ações diretas. Cores e tokens são os do Stepal (ver DESIGN.md). Os dados
// de hábitos chegam prontos de app/page.tsx; este arquivo só desenha e chama
// as mesmas ações que a página já tinha.

// ── Tipos compartilhados com app/page.tsx ────────────────────────────────────

export interface Goals {
  water_ml: number;
  steps: number;
  reading_pages: number;
  gym_days_per_week: number;
  study_minutes: number;
  meditation_minutes: number;
}

export interface DailyData {
  water_ml: number;
  steps: number;
  reading_pages: number;
  gym_done: boolean;
  creatine_done: boolean;
  study_minutes: number;
  meditation_minutes: number;
}

export type Streak = { count: number; capped: boolean };
export type HabitKey = 'water' | 'steps' | 'reading' | 'gym' | 'creatine' | 'study' | 'meditation';

export interface TodayBentoProps {
  uid?: string;
  today: string;
  goals: Goals;
  todayData: DailyData;
  yesterdayData: DailyData;
  /** Dia qualquer já carregado (mês atual + 5 anteriores), com hoje ao vivo. */
  getDay: (key: string) => DailyData;
  /** Primeiro dia que tem dado carregado (para o heatmap não mostrar furo falso). */
  dataStart: string;
  streaks: Record<HabitKey, Streak>;
  overallScore: number;
  yesterdayScore: number;
  completedToday: number;
  bestHabitStreak: number;
  busy: boolean;
  addWater: (ml: number) => void;
  subtractWater: () => void;
  toggleGym: () => void;
  toggleCreatine: () => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const pct = (val: number, goal: number) => Math.min((val / (goal || 1)) * 100, 100);
const fmtNum = (n: number) => n.toLocaleString('pt-BR');
const fmtMin = (min: number) => {
  if (min === 0) return '0 min';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h > 0 && m > 0) return `${h}h ${m}min`;
  if (h > 0) return `${h}h`;
  return `${m}min`;
};
const fmtLiters = (ml: number) =>
  (ml / 1000).toLocaleString('pt-BR', { minimumFractionDigits: ml % 1000 === 0 ? 0 : 1, maximumFractionDigits: 2 });

const dateStr = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shiftDay = (key: string, delta: number) => {
  const d = new Date(key + 'T12:00:00');
  d.setDate(d.getDate() + delta);
  return dateStr(d);
};
const DOW_LETTER = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dowOf = (key: string) => new Date(key + 'T12:00:00').getDay();

function dayScore(d: DailyData, g: Goals) {
  return Math.round((
    pct(d.water_ml, g.water_ml) + pct(d.steps, g.steps) + pct(d.reading_pages, g.reading_pages) +
    (d.gym_done ? 100 : 0) + (d.creatine_done ? 100 : 0) +
    pct(d.study_minutes, g.study_minutes) + pct(d.meditation_minutes, g.meditation_minutes)
  ) / 7);
}

const RING_CLASS = { done: 'ring-done', part: 'ring-part', low: 'ring-low', ink: 'ring-done', hi: 'ring-done' } as const;

// ── Peças pequenas ───────────────────────────────────────────────────────────

function CardHead({ icon: Icon, title, meta }: { icon: ElementType; title: ReactNode; meta?: ReactNode }) {
  return (
    <div className="card-head">
      <span className="card-chip"><Icon size={15} strokeWidth={2.4} /></span>
      <span className="label text-ink">{title}</span>
      {meta && <span className="card-meta">{meta}</span>}
    </div>
  );
}

function Ring({ value, size = 120, stroke = 12, children }: { value: number; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  // Começa vazio e anima até o valor depois de montar.
  const [shown, setShown] = useState(0);
  useEffect(() => { const id = requestAnimationFrame(() => setShown(v)); return () => cancelAnimationFrame(id); }, [v]);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="ring-track" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
          className={RING_CLASS[barState(v)]} strokeDasharray={c} strokeDashoffset={c * (1 - shown / 100)} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

function Delta({ cur, prev, fmt, vs = 'ontem' }: { cur: number; prev: number; fmt: (n: number) => string; vs?: string }) {
  const diff = cur - prev;
  if (diff === 0) {
    return <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-bold text-ink-2"><Minus size={11} /> igual a {vs}</span>;
  }
  const up = diff > 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-bold', up ? 'text-done' : 'text-low')}>
      <Icon size={11} /> {up ? '+' : '−'}{fmt(Math.abs(diff))} vs {vs}
    </span>
  );
}

function Dots({ values }: { values: number[] }) {
  // values: % da meta em cada um dos últimos 7 dias; o último é hoje.
  const hit = values.filter(v => v >= 100).length;
  return (
    <span className="inline-flex items-center gap-[5px]" title={`Meta batida em ${hit} dos últimos 7 dias`}>
      {values.map((v, i) => (
        <span key={i} className={cx('dot', v >= 100 ? 'dot-done' : v > 0 && 'dot-part', i === values.length - 1 && 'dot-today')} />
      ))}
      <span className="sr-only">Meta batida em {hit} dos últimos 7 dias</span>
    </span>
  );
}

// ── Cartão principal: progresso do dia + mascote ─────────────────────────────

function HeroCard(p: TodayBentoProps) {
  return (
    <section className="bento-card sm:col-span-2" style={{ animationDelay: '0ms' }}>
      <CardHead icon={Sparkles} title="Progresso de hoje" meta={<Delta cur={p.overallScore} prev={p.yesterdayScore} fmt={v => `${v}%`} />} />
      <div className="flex items-center gap-4 sm:gap-6">
        <Ring value={p.overallScore} size={124} stroke={13}>
          <span className="num text-[34px] leading-none text-ink">{p.overallScore}<span className="text-lg">%</span></span>
          <span className="label mt-1">do dia</span>
        </Ring>
        <div className="min-w-0 flex-1">
          <p className="big-num">{p.completedToday}<span className="text-xl text-ink-2">/7</span></p>
          <p className="mt-1 text-sm font-bold text-ink-2">hábitos completos</p>
          <Track className="mt-3" pct={p.overallScore} state={barState(p.overallScore)} size="lg" />
        </div>
      </div>
      <div className="inset mt-4">
        <TamagochiCompanion
          compact
          progress={p.overallScore}
          completed={p.completedToday}
          total={7}
          signals={{
            waterProgress: pct(p.todayData.water_ml, p.goals.water_ml),
            readingDone: p.todayData.reading_pages >= p.goals.reading_pages,
            studyDone: p.todayData.study_minutes >= p.goals.study_minutes,
            meditationDone: p.todayData.meditation_minutes >= p.goals.meditation_minutes,
            gymDone: p.todayData.gym_done,
            stepsDone: p.todayData.steps >= p.goals.steps,
            bestStreak: p.bestHabitStreak,
          }}
        />
      </div>
    </section>
  );
}

// ── Água: copo que enche ─────────────────────────────────────────────────────

function WaterCard(p: TodayBentoProps) {
  const ml = p.todayData.water_ml;
  const goal = p.goals.water_ml;
  const fill = pct(ml, goal);
  // Marcadores: um por meio litro da meta (no máximo 12).
  const segments = Math.max(4, Math.min(12, Math.round(goal / 500)));
  const perSeg = goal / segments;
  const filledSegs = Math.min(segments, Math.floor(ml / perSeg + 1e-6));
  const [drops, setDrops] = useState<number[]>([]);
  const add = (v: number) => {
    p.addWater(v);
    const id = Date.now();
    setDrops(d => [...d, id]);
    window.setTimeout(() => setDrops(d => d.filter(x => x !== id)), 750);
  };

  // Copo em SVG: 64×96, área de água dentro de um trapézio arredondado.
  const H = 84; const top = 8;
  const waterH = (fill / 100) * H;
  return (
    <section className="bento-card" style={{ animationDelay: '40ms' }}>
      <CardHead icon={Droplet} title="Água" meta={<Link href="/hidratacao" className="hover:text-ink">ver mais</Link>} />
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <svg width="64" height="100" viewBox="0 0 64 100" aria-hidden>
            <defs>
              <clipPath id="glass-clip"><path d="M6 6 H58 L52 94 Q51.5 97 48 97 H16 Q12.5 97 12 94 Z" /></clipPath>
            </defs>
            <path d="M6 6 H58 L52 94 Q51.5 97 48 97 H16 Q12.5 97 12 94 Z" fill="var(--paper-2)" />
            <g clipPath="url(#glass-clip)">
              <rect className="glass-fill" x="0" width="64" y={top + H - waterH + 6} height={waterH + 6} fill="var(--c-done)" />
              {fill > 0 && fill < 100 && (
                <path className="wave" fill="var(--c-done)"
                  d={`M0 ${top + H - waterH + 7} q10 -5 20 0 t20 0 t20 0 t20 0 t20 0 v8 h-100 z`} />
              )}
              <rect x="14" y="14" width="5" height="70" rx="2.5" fill="#ffffff" opacity="0.45" />
            </g>
            <path d="M6 6 H58 L52 94 Q51.5 97 48 97 H16 Q12.5 97 12 94 Z" fill="none" stroke="var(--line)" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
          {drops.map(id => (
            <span key={id} className="drop-fall pointer-events-none absolute left-1/2 top-0 -ml-1.5 text-done" aria-hidden>
              <Droplet size={12} fill="currentColor" />
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <p className="big-num">{fmtLiters(ml)}<span className="text-lg text-ink-2"> / {fmtLiters(goal)} L</span></p>
          <div className="mt-2 flex flex-wrap gap-[5px]" aria-label={`${filledSegs} de ${segments} marcadores`}>
            {Array.from({ length: segments }, (_, i) => (
              <span key={i} className={cx('dot h-2.5 w-2.5', i < filledSegs && 'dot-done')} />
            ))}
          </div>
          <p className="mt-2 text-[11px] font-bold text-ink-2">
            {Math.round(fill)}% · {ml >= goal ? 'meta batida' : `faltam ${fmtNum(goal - ml)} ml`}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn-round" onClick={p.subtractWater} disabled={p.busy || ml === 0} aria-label="Tirar 250 ml">
          <Minus size={16} strokeWidth={2.6} />
        </button>
        <button type="button" className="btn-round-solid" onClick={() => add(250)} disabled={p.busy} aria-label="Adicionar 250 ml">
          <Plus size={16} strokeWidth={2.6} />
        </button>
        <div className="grid min-w-0 flex-1 grid-cols-3 gap-1.5">
          {[500, 750, 1000].map(v => (
            <button key={v} type="button" className="btn btn-sm px-1" onClick={() => add(v)} disabled={p.busy}>
              +{v === 1000 ? '1L' : `${v}`}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-2"><Flame size={11} /> {p.streaks.water.count}{p.streaks.water.capped ? '+' : ''} dias</span>
        <Delta cur={ml} prev={p.yesterdayData.water_ml} fmt={v => `${fmtNum(v)} ml`} />
      </div>
    </section>
  );
}

// ── Top 3 do dia ─────────────────────────────────────────────────────────────

const TOP3_HINT = ['A coisa mais importante', 'Depois esta', 'E esta'];

function Top3Card({ items, onSave }: { items: Top3Item[]; onSave: (next: Top3Item[]) => void }) {
  const [draft, setDraft] = useState<Top3Item[]>(items);
  const editing = useRef(false);
  useEffect(() => { if (!editing.current) setDraft(items); }, [items]);
  const done = draft.filter(i => i.t.trim() && i.d).length;
  const filled = draft.filter(i => i.t.trim()).length;

  const commit = (next: Top3Item[]) => { setDraft(next); onSave(next); };

  return (
    <section className="bento-card" style={{ animationDelay: '80ms' }}>
      <CardHead icon={Target} title="Top 3 do dia" meta={filled ? `${done}/${filled} feitas` : 'o que importa hoje'} />
      <ul className="divide-y divide-rule-soft">
        {draft.map((it, i) => (
          <li key={i} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
            <button
              type="button"
              className={cx('check-circle', it.d && 'is-done')}
              aria-pressed={it.d}
              aria-label={it.d ? 'Desmarcar' : 'Marcar como feita'}
              disabled={!it.t.trim()}
              onClick={() => commit(draft.map((x, j) => (j === i ? { ...x, d: !x.d } : x)))}
            >
              {it.d && <Check size={14} strokeWidth={3.2} />}
            </button>
            <input
              className={cx('line-input', it.d && 'text-ink-2 line-through')}
              value={it.t}
              maxLength={80}
              placeholder={TOP3_HINT[i]}
              aria-label={`Prioridade ${i + 1}`}
              onFocus={() => { editing.current = true; }}
              onChange={e => setDraft(draft.map((x, j) => (j === i ? { ...x, t: e.target.value } : x)))}
              onBlur={() => {
                editing.current = false;
                if (draft[i].t !== items[i]?.t) commit(draft.map((x, j) => (j === i ? { ...x, t: x.t.trim(), d: x.t.trim() ? x.d : false } : x)));
              }}
              onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Lista de hábitos ─────────────────────────────────────────────────────────

type HabitLine = {
  key: HabitKey;
  icon: ElementType;
  label: string;
  href: string;
  value: ReactNode;
  pct: number;
  week: number[];
  delta: ReactNode;
  toggle?: () => void;
};

function HabitsCard({ lines, streaks, busy }: { lines: HabitLine[]; streaks: Record<HabitKey, Streak>; busy: boolean }) {
  const doneCount = lines.filter(l => l.pct >= 100).length;
  return (
    <section className="bento-card sm:col-span-2 lg:row-span-2" style={{ animationDelay: '120ms' }}>
      <CardHead icon={ListChecks} title="Hábitos" meta={`${doneCount} de ${lines.length} hoje`} />
      <ul className="flex flex-1 flex-col justify-between divide-y divide-rule-soft">
        {lines.map(l => {
          const done = l.pct >= 100;
          const st = streaks[l.key];
          const Icon = l.icon;
          return (
            <li key={l.key} className="py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-center gap-3">
                {l.toggle ? (
                  <button type="button" onClick={l.toggle} disabled={busy}
                    className={cx('check-circle', done && 'is-done')} aria-pressed={done}
                    aria-label={done ? `Desmarcar ${l.label}` : `Marcar ${l.label}`}>
                    {done && <Check size={14} strokeWidth={3.2} />}
                  </button>
                ) : (
                  <span className={cx('check-circle', done && 'is-done')} aria-hidden>
                    {done && <Check size={14} strokeWidth={3.2} />}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <Link href={l.href} className="inline-flex min-w-0 items-center gap-1.5 font-extrabold text-ink hover:underline">
                      <Icon size={14} strokeWidth={2.4} className="shrink-0 text-ink-2" />
                      <span className="truncate">{l.label}</span>
                    </Link>
                    <span className="text-[13px] font-extrabold text-ink-2">{l.value}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-3">
                    <Track className="h-1.5 flex-1" pct={l.pct} state={barState(l.pct)} />
                    <Dots values={l.week} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                    <span className={cx('inline-flex items-center gap-1 text-[11px] font-bold', st.count > 0 ? 'text-ink-2' : 'text-ink-2')}>
                      <Flame size={11} /> {st.count}{st.capped ? '+' : ''} {st.count === 1 ? 'dia' : 'dias'}
                    </span>
                    {l.delta}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ── Barrinhas dos últimos 7 dias (passos, leitura) ───────────────────────────

function MiniBars({ keys, vals, goal, fmt, unit, H = 60 }: {
  keys: string[]; vals: number[]; goal: number; fmt: (n: number) => string; unit: string; H?: number;
}) {
  const max = Math.max(goal, ...vals, 1);
  return (
    <div className="relative" style={{ height: H + 18 }}>
      <div className="pointer-events-none absolute left-0 right-0 border-t-2 border-dashed border-rule"
        style={{ bottom: 18 + (goal / max) * H, borderRadius: 0 }} aria-hidden />
      <div className="absolute inset-x-0 bottom-0 flex items-end gap-1.5">
        {keys.map((k, i) => {
          const v = vals[i];
          const isToday = i === keys.length - 1;
          return (
            <div key={k} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div className={cx('w-full transition-all', v ? `bar ${v >= goal ? 'bar-done' : 'bar-part'}` : 'bg-paper-2', isToday && 'today-ring')}
                style={{ height: Math.max(4, (v / max) * H), borderRadius: 6 }} title={`${fmt(v)} ${unit}`} />
              <span className={cx('text-[10px] font-extrabold', isToday ? 'text-ink' : 'text-ink-2')}>{DOW_LETTER[dowOf(k)]}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Passos ───────────────────────────────────────────────────────────────────

function StepsCard({ p, keys }: { p: TodayBentoProps; keys: string[] }) {
  const vals = keys.map(k => p.getDay(k).steps);
  const goal = p.goals.steps;
  const avg = Math.round(vals.reduce((a, v) => a + v, 0) / vals.length);
  return (
    <section className="bento-card" style={{ animationDelay: '160ms' }}>
      <CardHead icon={Footprints} title="Passos" meta={`média 7d ${fmtNum(avg)}`} />
      <p className="big-num">{fmtNum(p.todayData.steps)}</p>
      <p className="mt-1 text-[11px] font-bold text-ink-2">de {fmtNum(goal)} · {Math.round(pct(p.todayData.steps, goal))}%</p>
      <div className="mt-auto pt-4"><MiniBars keys={keys} vals={vals} goal={goal} fmt={fmtNum} unit="passos" /></div>
      <div className="mt-2 flex justify-end"><Delta cur={p.todayData.steps} prev={p.yesterdayData.steps} fmt={fmtNum} /></div>
    </section>
  );
}

// ── Leitura ──────────────────────────────────────────────────────────────────

function ReadingCard({ p, keys }: { p: TodayBentoProps; keys: string[] }) {
  const pages = p.todayData.reading_pages;
  const goal = p.goals.reading_pages;
  const vals = keys.map(k => p.getDay(k).reading_pages);
  const week = vals.reduce((a, v) => a + v, 0);
  return (
    <section className="bento-card" style={{ animationDelay: '200ms' }}>
      <CardHead icon={BookOpen} title="Leitura" meta={`${week} págs em 7d`} />
      <p className="big-num">{pages}<span className="text-lg text-ink-2"> / {goal} páginas</span></p>
      <Track className="mt-3" pct={pct(pages, goal)} state={barState(pct(pages, goal))} />
      <p className="mt-2 text-[11px] font-bold text-ink-2">{pages >= goal ? 'meta batida hoje' : `faltam ${goal - pages} hoje`}</p>
      <div className="mt-auto pt-4"><MiniBars keys={keys} vals={vals} goal={goal} fmt={String} unit="páginas" H={44} /></div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <Delta cur={pages} prev={p.yesterdayData.reading_pages} fmt={v => `${v} págs`} />
        <Link href="/leitura" className="btn btn-sm">Registrar <ChevronRight size={13} /></Link>
      </div>
    </section>
  );
}

// ── Semana do corpo: academia e creatina, segunda a domingo ──────────────────

function BodyWeekCard({ p }: { p: TodayBentoProps }) {
  const dow = dowOf(p.today);
  const monday = shiftDay(p.today, -(dow === 0 ? 6 : dow - 1));
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
  const gymDays = days.filter(k => k <= p.today && p.getDay(k).gym_done).length;
  const creaDays = days.filter(k => k <= p.today && p.getDay(k).creatine_done).length;
  const goal = p.goals.gym_days_per_week;
  const strip = (title: string, icon: ElementType, get: (d: DailyData) => boolean, right: ReactNode) => {
    const Icon = icon;
    return (
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-ink"><Icon size={13} /> {title}</span>
          <span className="text-[11px] font-bold text-ink-2">{right}</span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {days.map(k => {
            const future = k > p.today;
            const done = !future && get(p.getDay(k));
            return (
              <div key={k} className="flex flex-col items-center gap-1">
                <span className={cx('flex h-9 w-full items-center justify-center rounded-xl transition',
                  future ? 'lv-future' : done ? 'bg-done text-white' : 'hatch', k === p.today && 'today-ring')}>
                  {done && <Check size={14} strokeWidth={3} />}
                </span>
                <span className={cx('text-[10px] font-extrabold', k === p.today ? 'text-ink' : 'text-ink-2')}>{DOW_LETTER[dowOf(k)]}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };
  return (
    <section className="bento-card sm:col-span-2" style={{ animationDelay: '440ms' }}>
      <CardHead icon={Dumbbell} title="Semana do corpo" meta="segunda a domingo" />
      <div className="mb-3 flex items-end gap-3">
        <p className="big-num">{gymDays}<span className="text-lg text-ink-2"> / {goal} treinos</span></p>
        <span className={cx('mb-1', gymDays >= goal ? 'tag-done' : 'tag-part')}>
          {gymDays >= goal ? 'meta da semana batida' : `faltam ${goal - gymDays}`}
        </span>
      </div>
      <div className="space-y-3">
        {strip('Academia', Dumbbell, d => d.gym_done, `${gymDays} de ${goal}`)}
        {strip('Creatina', Pill, d => d.creatine_done, `${creaDays} de 7`)}
      </div>
    </section>
  );
}

// ── Foco: estudo e meditação em anéis ────────────────────────────────────────

function FocusCard(p: TodayBentoProps) {
  const items = [
    { label: 'Estudo', href: '/estudo', icon: GraduationCap, v: p.todayData.study_minutes, g: p.goals.study_minutes, y: p.yesterdayData.study_minutes },
    { label: 'Meditação', href: '/meditacao', icon: Wind, v: p.todayData.meditation_minutes, g: p.goals.meditation_minutes, y: p.yesterdayData.meditation_minutes },
  ];
  return (
    <section className="bento-card" style={{ animationDelay: '240ms' }}>
      <CardHead icon={Brain} title="Foco" meta="estudo e meditação" />
      <div className="grid flex-1 grid-cols-2 gap-2">
        {items.map(it => {
          const Icon = it.icon;
          return (
            <Link key={it.label} href={it.href} className="flex flex-col items-center gap-2 rounded-2xl p-1 transition hover:bg-paper-2">
              <Ring value={pct(it.v, it.g)} size={88} stroke={9}>
                <span className="num text-xl leading-none text-ink">{it.v}</span>
                <span className="text-[10px] font-extrabold text-ink-2">min</span>
              </Ring>
              <span className="inline-flex items-center gap-1 text-[13px] font-extrabold text-ink"><Icon size={13} /> {it.label}</span>
              <span className="text-[11px] font-bold text-ink-2">meta {fmtMin(it.g)}</span>
              <Delta cur={it.v} prev={it.y} fmt={fmtMin} />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

// ── Check-in de humor e energia ──────────────────────────────────────────────

const MOOD = ['Mal', 'Baixo', 'Ok', 'Bom', 'Ótimo'];
const ENERGY = ['Zero', 'Baixa', 'Média', 'Alta', 'Cheia'];

function Bars({ n }: { n: number }) {
  return (
    <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden>
      {[0, 1, 2, 3, 4].map(i => (
        <rect key={i} x={i * 4.5} y={12 - (i + 1) * 2.4} width="3" height={(i + 1) * 2.4 + 2} rx="1.2"
          fill="currentColor" opacity={i < n ? 1 : 0.22} />
      ))}
    </svg>
  );
}

function CheckInCard({ mood, energy, onSave }: { mood?: number; energy?: number; onSave: (f: { mood?: number; energy?: number }) => void }) {
  const row = (title: string, names: string[], value: number | undefined, key: 'mood' | 'energy') => (
    <div>
      <p className="field-label mb-1.5">{title}</p>
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={title}>
        {names.map((n, i) => (
          <button key={n} type="button" role="radio" aria-checked={value === i + 1}
            className={cx('mood-opt', value === i + 1 && 'active')}
            onClick={() => onSave({ [key]: value === i + 1 ? 0 : i + 1 })}>
            <Bars n={i + 1} />
            <span className="w-full truncate text-center">{n}</span>
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <section className="bento-card" style={{ animationDelay: '280ms' }}>
      <CardHead icon={Smile} title="Check-in" meta="como você está" />
      <div className="flex flex-1 flex-col justify-center gap-3">
        {row('Humor', MOOD, mood, 'mood')}
        {row('Energia', ENERGY, energy, 'energy')}
      </div>
    </section>
  );
}

// ── Sequências ───────────────────────────────────────────────────────────────

const MILESTONES = [3, 7, 14, 21, 30, 60, 90, 180, 365];

function StreaksCard({ lines, streaks }: { lines: HabitLine[]; streaks: Record<HabitKey, Streak> }) {
  const sorted = [...lines].sort((a, b) => streaks[b.key].count - streaks[a.key].count).slice(0, 6);
  return (
    <section className="bento-card sm:col-span-2" style={{ animationDelay: '320ms' }}>
      <CardHead icon={Repeat} title="Sequências" meta="dias seguidos" />
      <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {sorted.map(l => {
          const s = streaks[l.key];
          const next = MILESTONES.find(m => m > s.count) ?? s.count + 30;
          const prevM = [...MILESTONES].reverse().find(m => m <= s.count) ?? 0;
          const prog = ((s.count - prevM) / (next - prevM || 1)) * 100;
          return (
            <li key={l.key} className="flex items-center gap-3">
              <div className="w-12 shrink-0 text-center">
                <p className="num text-[30px] leading-none text-ink">{s.count}{s.capped ? '+' : ''}</p>
                <p className="text-[10px] font-extrabold uppercase tracking-label text-ink-2">{s.count === 1 ? 'dia' : 'dias'}</p>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-extrabold text-ink">{l.label}</p>
                <Track className="mt-1.5 h-1.5" pct={prog} state={s.count > 0 ? 'done' : 'low'} />
                <p className="mt-1 text-[11px] font-bold text-ink-2">
                  {s.capped ? 'mais do que os meses carregados' : `faltam ${next - s.count} para ${next}`}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ── Equilíbrio da semana (radar) ─────────────────────────────────────────────

function BalanceCard({ lines }: { lines: HabitLine[] }) {
  const axes = lines.map(l => ({ label: l.label, v: Math.round(l.week.reduce((a, x) => a + Math.min(100, x), 0) / l.week.length) }));
  const S = 300; const C = S / 2; const R = 82;
  const pt = (i: number, r: number) => {
    const a = (Math.PI * 2 * i) / axes.length - Math.PI / 2;
    return [C + Math.cos(a) * r, C + Math.sin(a) * r] as const;
  };
  const poly = axes.map((ax, i) => pt(i, (Math.max(4, ax.v) / 100) * R).join(',')).join(' ');
  const lowest = [...axes].sort((a, b) => a.v - b.v)[0];
  const avg = Math.round(axes.reduce((a, x) => a + x.v, 0) / axes.length);
  return (
    <section className="bento-card sm:col-span-2" style={{ animationDelay: '360ms' }}>
      <CardHead icon={Radar} title="Equilíbrio da semana" meta={`média ${avg}%`} />
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center">
        <svg viewBox={`-56 0 ${S + 112} ${S}`} className="h-auto w-full max-w-[360px] shrink-0" role="img"
          aria-label={axes.map(a => `${a.label} ${a.v}%`).join(', ')}>
          {[0.25, 0.5, 0.75, 1].map(f => (
            <polygon key={f} points={axes.map((_, i) => pt(i, R * f).join(',')).join(' ')}
              fill="none" stroke="var(--line)" strokeWidth={f === 1 ? 1.5 : 1} />
          ))}
          {axes.map((_, i) => { const [x, y] = pt(i, R); return <line key={i} x1={C} y1={C} x2={x} y2={y} stroke="var(--line-soft)" />; })}
          <g className="radar-shape">
            <polygon points={poly} fill="var(--c-done)" fillOpacity="0.22" stroke="var(--c-done)" strokeWidth="2.5" strokeLinejoin="round" />
            {axes.map((ax, i) => { const [x, y] = pt(i, (Math.max(4, ax.v) / 100) * R); return <circle key={i} cx={x} cy={y} r="3.6" fill="var(--paper)" stroke="var(--c-done)" strokeWidth="2.2" />; })}
          </g>
          {axes.map((ax, i) => {
            const [x, y] = pt(i, R + 16);
            const anchor = Math.abs(x - C) < 8 ? 'middle' : x > C ? 'start' : 'end';
            return (
              <text key={i} x={x} y={y} textAnchor={anchor} dominantBaseline="middle"
                style={{ fontSize: 11, fontWeight: 800, fill: 'var(--ink-2)', letterSpacing: '0.04em' }}>
                {ax.label.toUpperCase()} <tspan style={{ fill: 'var(--ink)' }}>{ax.v}</tspan>
              </text>
            );
          })}
        </svg>
        <div className="min-w-0 flex-1 space-y-2 self-stretch sm:self-center">
          <p className="text-sm font-bold text-ink-2">
            Média de cada hábito nos últimos 7 dias, em % da meta.
          </p>
          {lowest && (
            <p className="inset text-sm font-bold text-ink">
              Mais baixo agora: <span className="text-low">{lowest.label}</span> ({lowest.v}%). Dá para começar por aí.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

// ── Uma linha por dia ────────────────────────────────────────────────────────

function OneLineCard({ value, recent, onSave }: { value: string; recent: { key: string; line: string }[]; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (!editing.current) setDraft(value); }, [value]);
  const fmtKey = (k: string) => { const d = new Date(k + 'T12:00:00'); return `${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][d.getDay()]} ${d.getDate()}`; };
  return (
    <section className="bento-card sm:col-span-2" style={{ animationDelay: '520ms' }}>
      <CardHead icon={PenLine} title="Uma linha por dia" meta={saved ? 'salvo' : undefined} />
      <textarea
        className="input min-h-[64px] resize-none"
        rows={2}
        maxLength={240}
        placeholder="O que vale lembrar de hoje?"
        value={draft}
        onFocus={() => { editing.current = true; setSaved(false); }}
        onChange={e => setDraft(e.target.value)}
        onBlur={() => {
          editing.current = false;
          const v = draft.trim();
          if (v !== value) { onSave(v); setSaved(true); }
        }}
      />
      {recent.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {recent.map(r => (
            <li key={r.key} className="flex gap-3 text-[13px] font-semibold text-ink-2">
              <span className="w-12 shrink-0 font-extrabold capitalize text-ink-2">{fmtKey(r.key)}</span>
              <span className="min-w-0">{r.line}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ── Esvaziar a cabeça ────────────────────────────────────────────────────────

function BrainDumpCard({ text, onSave }: { text: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState('');
  const items = text.split('\n').map(s => s.trim()).filter(Boolean);
  const addLines = () => {
    const extra = draft.split('\n').map(s => s.trim()).filter(Boolean);
    if (!extra.length) return;
    onSave([...items, ...extra].join('\n'));
    setDraft('');
  };
  const remove = (i: number) => onSave(items.filter((_, j) => j !== i).join('\n'));
  return (
    <section className="bento-card sm:col-span-2" style={{ animationDelay: '560ms' }}>
      <CardHead icon={Lightbulb} title="Esvaziar a cabeça" meta="uma ideia por linha" />
      <div className="flex items-end gap-2">
        <textarea
          className="input min-h-[44px] flex-1 resize-none"
          rows={1}
          maxLength={500}
          placeholder="ligar para o contador…"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addLines(); } }}
        />
        <button type="button" className="btn-round-solid" onClick={addLines} disabled={!draft.trim()} aria-label="Guardar ideia">
          <Plus size={16} strokeWidth={2.6} />
        </button>
      </div>
      {items.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {items.map((it, i) => (
            <li key={`${i}-${it}`} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-dashed border-rule bg-paper-2 py-1 pl-3 pr-1 text-[13px] font-bold text-ink"
              style={{ borderRadius: 9999 }}>
              <span className="truncate">{it}</span>
              <button type="button" onClick={() => remove(i)} aria-label={`Riscar "${it}"`}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-paper-3 hover:text-ink">
                <X size={12} strokeWidth={2.6} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-[13px] font-bold text-ink-2">Nada guardado. Escreva o que está ocupando a cabeça e tire daqui quando resolver.</p>
      )}
    </section>
  );
}

// ── Heatmap dos últimos meses ────────────────────────────────────────────────

function HeatmapCard({ p }: { p: TodayBentoProps }) {
  // 22 semanas cabem no que a página já carrega (mês atual + 5 anteriores).
  const WEEKS = 22;
  const { cells, hits, good, months } = useMemo(() => {
    // Termina no sábado desta semana; colunas = semanas (domingo no topo).
    const end = shiftDay(p.today, 6 - dowOf(p.today));
    const start = shiftDay(end, -(WEEKS * 7 - 1));
    const cells: { key: string; lv: number | null; today: boolean; score: number; col: number; row: number }[] = [];
    const months: { col: number; label: string }[] = [];
    let hits = 0, good = 0, lastMonth = -1;
    for (let w = 0; w < WEEKS; w++) {
      for (let d = 0; d < 7; d++) {
        const key = shiftDay(start, w * 7 + d);
        const out = key > p.today || key < p.dataStart;
        const score = out ? 0 : dayScore(p.getDay(key), p.goals);
        if (!out && score >= 100) hits++;
        if (!out && score >= 60) good++;
        cells.push({ key, lv: out ? null : level(score), today: key === p.today, score, col: w, row: d });
        if (d === 0) {
          const m = new Date(key + 'T12:00:00').getMonth();
          if (m !== lastMonth) {
            const prev = months[months.length - 1];
            if (w < WEEKS - 2 && (!prev || w - prev.col >= 3)) months.push({ col: w, label: MONTH_SHORT[m] });
            lastMonth = m;
          }
        }
      }
    }
    return { cells, hits, good, months };
  }, [p]);

  const grid = { gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` };
  return (
    <section className="bento-card sm:col-span-2" style={{ animationDelay: '480ms' }}>
      <CardHead icon={CalendarDays} title="Constância" meta={`${WEEKS} semanas`} />
      <div className="mb-1 grid gap-[3px]" style={grid} aria-hidden>
        {months.map(m => (
          <span key={m.col} className="whitespace-nowrap text-[10px] font-extrabold uppercase tracking-label text-ink-2"
            style={{ gridColumn: `${m.col + 1}`, gridRow: 1 }}>{m.label}</span>
        ))}
      </div>
      <div className="grid grid-flow-col gap-[3px]" style={{ ...grid, gridTemplateRows: 'repeat(7, auto)' }}
        role="img" aria-label={`${good} dias acima de 60% nas últimas ${WEEKS} semanas`}>
        {cells.map(c => (
          <span key={c.key}
            className={cx('cell block aspect-square w-full', c.lv === null ? 'lv-future' : LEVEL_CLASS[c.lv], c.today && 'today-ring')}
            title={c.lv === null ? c.key : `${c.key}: ${c.score}%`} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-ink-2">
        <span><span className="text-ink">{good}</span> dias acima de 60% · <span className="text-ink">{hits}</span> com tudo feito</span>
        <span className="inline-flex items-center gap-1">menos {LEVEL_CLASS.map(c => <span key={c} className={cx('cell inline-block h-[10px] w-[10px]', c)} />)} mais</span>
      </div>
    </section>
  );
}

// ── Montagem ─────────────────────────────────────────────────────────────────

export default function TodayBento(p: TodayBentoProps) {
  const { todayData: t, goals: g, yesterdayData: y } = p;

  // Últimos 7 dias, terminando hoje.
  const last7 = useMemo(() => Array.from({ length: 7 }, (_, i) => shiftDay(p.today, i - 6)), [p.today]);
  const prev3 = useMemo(() => [shiftDay(p.today, -3), shiftDay(p.today, -1)], [p.today]);

  const { notes, recent, save } = useDayNotes(p.uid, p.today, prev3);
  const brain = useBrainDump(p.uid);

  const week = (get: (d: DailyData) => number, goal: number) => last7.map(k => pct(get(p.getDay(k)), goal));
  const yesterdayBool = (done: boolean) => (
    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-2">
      ontem {done ? <Check size={11} className="text-done" /> : <X size={11} className="text-low" />}
    </span>
  );
  const val = (cur: string, goal: string) => <><span className="text-ink">{cur}</span> / {goal}</>;

  const lines: HabitLine[] = [
    { key: 'water', icon: Droplet, label: 'Água', href: '/hidratacao', pct: pct(t.water_ml, g.water_ml),
      value: val(fmtNum(t.water_ml), `${fmtNum(g.water_ml)} ml`), week: week(d => d.water_ml, g.water_ml),
      delta: <Delta cur={t.water_ml} prev={y.water_ml} fmt={v => `${fmtNum(v)} ml`} /> },
    { key: 'steps', icon: Footprints, label: 'Passos', href: '/passos', pct: pct(t.steps, g.steps),
      value: val(fmtNum(t.steps), fmtNum(g.steps)), week: week(d => d.steps, g.steps),
      delta: <Delta cur={t.steps} prev={y.steps} fmt={fmtNum} /> },
    { key: 'reading', icon: BookOpen, label: 'Leitura', href: '/leitura', pct: pct(t.reading_pages, g.reading_pages),
      value: val(String(t.reading_pages), `${g.reading_pages} págs`), week: week(d => d.reading_pages, g.reading_pages),
      delta: <Delta cur={t.reading_pages} prev={y.reading_pages} fmt={v => `${v} págs`} /> },
    { key: 'gym', icon: Dumbbell, label: 'Academia', href: '/exercicios', pct: t.gym_done ? 100 : 0,
      value: <span className={t.gym_done ? 'text-done' : 'text-ink-2'}>{t.gym_done ? 'Fui hoje' : 'Ainda não fui'}</span>,
      week: week(d => (d.gym_done ? 1 : 0), 1), delta: yesterdayBool(y.gym_done), toggle: p.toggleGym },
    { key: 'creatine', icon: Pill, label: 'Creatina', href: '/creatina', pct: t.creatine_done ? 100 : 0,
      value: <span className={t.creatine_done ? 'text-done' : 'text-ink-2'}>{t.creatine_done ? 'Tomei hoje' : 'Ainda não tomei'}</span>,
      week: week(d => (d.creatine_done ? 1 : 0), 1), delta: yesterdayBool(y.creatine_done), toggle: p.toggleCreatine },
    { key: 'study', icon: GraduationCap, label: 'Estudo', href: '/estudo', pct: pct(t.study_minutes, g.study_minutes),
      value: val(fmtMin(t.study_minutes), fmtMin(g.study_minutes)), week: week(d => d.study_minutes, g.study_minutes),
      delta: <Delta cur={t.study_minutes} prev={y.study_minutes} fmt={fmtMin} /> },
    { key: 'meditation', icon: Wind, label: 'Meditação', href: '/meditacao', pct: pct(t.meditation_minutes, g.meditation_minutes),
      value: val(fmtMin(t.meditation_minutes), fmtMin(g.meditation_minutes)), week: week(d => d.meditation_minutes, g.meditation_minutes),
      delta: <Delta cur={t.meditation_minutes} prev={y.meditation_minutes} fmt={fmtMin} /> },
  ];

  const top3 = (notes.top3 && notes.top3.length === 3 ? notes.top3 : EMPTY_TOP3);
  // Busca de [hoje-3, ontem]: mostra as linhas dos três dias anteriores.
  const recentLines = Object.keys(recent).filter(k => k < p.today && recent[k]?.line).sort().reverse().slice(0, 3)
    .map(k => ({ key: k, line: recent[k]!.line! }));

  return (
    <div className="bento">
      <HeroCard {...p} />
      <WaterCard {...p} />
      <Top3Card items={top3} onSave={next => save({ top3: next })} />
      <HabitsCard lines={lines} streaks={p.streaks} busy={p.busy} />
      <StepsCard p={p} keys={last7} />
      <ReadingCard p={p} keys={last7} />
      <FocusCard {...p} />
      <CheckInCard mood={notes.mood} energy={notes.energy} onSave={f => save(f)} />
      <StreaksCard lines={lines} streaks={p.streaks} />
      <BalanceCard lines={lines} />
      <BodyWeekCard p={p} />
      <HeatmapCard p={p} />
      <OneLineCard value={notes.line ?? ''} recent={recentLines} onSave={v => save({ line: v })} />
      <BrainDumpCard text={brain.text} onSave={brain.save} />
    </div>
  );
}
