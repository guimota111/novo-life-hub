'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { ElementType } from 'react';
import {
  BookOpen, CalendarRange, Droplet, Dumbbell, Footprints, GraduationCap, Pencil, Pill, Save, Wind,
} from 'lucide-react';
import AppShell from '@/components/AppShell';
import AnnualMascot from '@/components/AnnualMascot';
import { BAR_CLASS, IconBox, Seg, Tag, cx, type TagTone } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useToday } from '@/lib/useToday';
import { useAnnualTargets, useDailyGoals, useLogsRange } from '@/lib/useAnnualGoals';
import {
  ANNUAL_HABITS, DEFAULT_TARGET, MIN_TARGET, STATUS_LABEL, STATUS_TONE, TARGET_STEP,
  allProgress, buildInsights, daysInYear, defaultTargets, neededUnits, pastRates, projectedText, requiredText,
  type AnnualDailyGoals, type AnnualHabitKey, type AnnualProgress, type AnnualTargets,
} from '@/lib/annualGoals';

const ICONS: Record<AnnualHabitKey, ElementType> = {
  water: Droplet, steps: Footprints, reading: BookOpen, gym: Dumbbell,
  creatine: Pill, study: GraduationCap, meditation: Wind,
};
const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

const fmt = (n: number) => n.toLocaleString('pt-BR');

/** O que conta como dia cumprido, com a meta diária atual. */
function unitText(key: AnnualHabitKey, g: AnnualDailyGoals): string {
  switch (key) {
    case 'water': return `dias com ${fmt(g.water_ml)} ml`;
    case 'steps': return `dias com ${fmt(g.steps)} passos`;
    case 'reading': return `dias com ${fmt(g.reading_pages)} páginas`;
    case 'gym': return `dos treinos, com ${g.gym_days_per_week} por semana`;
    case 'creatine': return 'dias com creatina';
    case 'study': return `dias com ${fmt(g.study_minutes)} min de estudo`;
    case 'meditation': return `dias com ${fmt(g.meditation_minutes)} min de meditação`;
  }
}

// ── Escolha das metas ────────────────────────────────────────────────────────

function TargetsEditor({ year, initial, goals, past, onSave, onCancel }: {
  year: number;
  initial: AnnualTargets;
  goals: AnnualDailyGoals;
  past: Partial<Record<AnnualHabitKey, number>>;
  onSave: (t: AnnualTargets) => Promise<void>;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState<AnnualTargets>(initial);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const set = (key: AnnualHabitKey, v: number | null) => setDraft(d => ({ ...d, [key]: v }));
  const none = Object.values(draft).every(v => v === null);

  const submit = async () => {
    setSaving(true);
    setFailed(false);
    try { await onSave(draft); } catch { setFailed(true); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        {ANNUAL_HABITS.map(({ key, label }) => {
          const v = draft[key];
          const needed = v === null ? 0 : neededUnits(key, v, year, goals);
          return (
            <div key={key} className="panel">
              <div className="flex items-center gap-3">
                <IconBox icon={ICONS[key]} size={18} className="h-11 w-11" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink">{label}</p>
                  <p className="text-[13px] font-medium text-ink-2">
                    {unitText(key, goals)}{past[key] !== undefined && ` · ${year - 1}: ${past[key]}%`}
                  </p>
                </div>
                {v !== null && <p className="num shrink-0 text-3xl leading-none text-ink">{v}%</p>}
              </div>
              {v !== null && (
                <>
                  <input
                    type="range" min={MIN_TARGET} max={100} step={TARGET_STEP} value={v}
                    onChange={e => set(key, Number(e.target.value))}
                    className="mt-4 w-full accent-ink"
                    aria-label={`Porcentagem do ano para ${label}`}
                  />
                  <p className="mt-1 text-[13px] font-medium text-ink-2">
                    {key === 'gym'
                      ? `${needed} treinos no ano`
                      : needed >= daysInYear(year)
                        ? 'Todos os dias do ano, sem nenhuma falha'
                        : `${needed} dias no ano, pode falhar ${daysInYear(year) - needed}`}
                  </p>
                </>
              )}
              <button type="button" className="btn-ghost btn-sm -ml-3 mt-1" onClick={() => set(key, v === null ? DEFAULT_TARGET : null)}>
                {v === null ? 'Incluir nas metas do ano' : 'Deixar de fora'}
              </button>
            </div>
          );
        })}
      </div>

      {failed && <p className="text-sm font-bold text-low" role="alert">Não consegui salvar. Confira a conexão e tente de novo.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-solid flex-1 py-3" onClick={submit} disabled={saving || none}>
          <Save size={16} /> {saving ? 'Salvando…' : `Salvar metas de ${year}`}
        </button>
        {onCancel && <button type="button" className="btn py-3" onClick={onCancel} disabled={saving}>Cancelar</button>}
      </div>
      <p className="text-[13px] font-medium text-ink-2">
        O que conta como dia cumprido vem das suas <Link href="/metas" className="font-bold text-ink underline">metas diárias</Link>. Se você mudar uma delas, o ano todo é recalculado.
      </p>
    </div>
  );
}

// ── Acompanhamento de um hábito ──────────────────────────────────────────────

function detail(p: AnnualProgress): string {
  switch (p.status) {
    case 'waiting': return p.key === 'gym' ? `${p.needed} treinos no ano` : `${p.needed} dias no ano, pode falhar ${p.slack}`;
    case 'achieved': return 'Meta do ano garantida';
    case 'missed': return 'O ano terminou abaixo da meta';
    case 'impossible': return `O máximo possível agora é ${Math.floor(p.best)}%`;
    default: return p.key === 'gym'
      ? `Daqui para a frente: ${requiredText(p)}`
      : `Daqui para a frente: ${requiredText(p)} · pode falhar ${p.slack} ${p.slack === 1 ? 'dia' : 'dias'}`;
  }
}

function HabitCard({ p }: { p: AnnualProgress }) {
  const tone = STATUS_TONE[p.status];
  const showProjection = p.projected !== null && !['early', 'waiting', 'missed'].includes(p.status);
  return (
    <section className="panel">
      <div className="flex items-center gap-3">
        <IconBox icon={ICONS[p.key]} size={18} className="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-ink">{p.label}</p>
          <p className="text-[13px] font-medium text-ink-2">{p.done} de {p.needed} {p.key === 'gym' ? 'treinos' : 'dias'}</p>
        </div>
        <Tag tone={tone as TagTone}>{STATUS_LABEL[p.status]}</Tag>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          { label: 'Até agora', value: p.rate === null ? '–' : `${Math.round(p.rate)}%` },
          { label: 'Projeção', value: showProjection ? projectedText(p) : '–' },
          { label: 'Meta', value: `${p.target}%` },
        ].map(s => (
          <div key={s.label} className="inset">
            <p className="text-[11px] font-bold text-ink-2">{s.label}</p>
            <p className="num mt-1 text-xl leading-none text-ink">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Um mês por barra; a linha tracejada é a meta do ano. */}
      <div className="relative mt-4 h-16" role="img"
        aria-label={`Por mês: ${p.months.map((m, i) => (m === null ? null : `mês ${i + 1}, ${Math.round(m)}%`)).filter(Boolean).join('; ') || 'sem dados ainda'}`}>
        <div className="absolute inset-0 flex items-end gap-1">
          {p.months.map((m, i) => (
            <div key={i} title={m === null ? undefined : `${Math.round(m)}%`}
              className={cx('flex-1 rounded-t-md rounded-b-sm', m === null ? 'bg-paper-2' : m >= p.target ? BAR_CLASS.done : BAR_CLASS.part)}
              style={{ height: m === null ? '4px' : `${Math.max(m, 5)}%` }} />
          ))}
        </div>
        <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-ink-3" style={{ bottom: `${p.target}%` }} />
      </div>
      <div className="mt-1 flex gap-1 text-center text-[10px] font-bold text-ink-2" aria-hidden>
        {MONTH_INITIALS.map((m, i) => <span key={i} className="flex-1">{m}</span>)}
      </div>

      <p className="mt-3 text-[13px] font-bold text-ink-2">{detail(p)}</p>
    </section>
  );
}

// ── Página ───────────────────────────────────────────────────────────────────

export default function MetasAnuaisPage() {
  const { user } = useAuth();
  const today = useToday();
  const thisYear = Number(today.slice(0, 4));
  const isDecember = today.slice(5, 7) === '12';

  const [picked, setPicked] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);

  // Em dezembro dá para planejar o ano seguinte. Quem já tem metas no ano
  // atual continua vendo o ano atual primeiro.
  const current = useAnnualTargets(user?.uid, thisYear);
  const next = useAnnualTargets(isDecember ? user?.uid : undefined, thisYear + 1);
  const year = picked ?? (isDecember && current.targets === null ? thisYear + 1 : thisYear);
  const { targets, error, save } = year === thisYear ? current : next;

  const goals = useDailyGoals(user?.uid);
  const started = today >= `${year}-01-01`;
  const yearLogs = useLogsRange(user?.uid, `${year}-01-01`, started ? today : `${year - 1}-12-31`);
  // O ano anterior só serve de referência antes de começar ou ao escolher.
  const choosing = editing || targets === null;
  const needPast = choosing || !started;
  const pastLogs = useLogsRange(needPast ? user?.uid : undefined, `${year - 1}-01-01`, today < `${year - 1}-12-31` ? today : `${year - 1}-12-31`);

  const past = useMemo(
    () => (needPast && pastLogs.logs && goals ? pastRates(pastLogs.logs, goals, year - 1, today) : {}),
    [needPast, pastLogs.logs, goals, year, today],
  );
  const progress = useMemo(
    () => (targets && goals && yearLogs.logs ? allProgress(targets, yearLogs.logs, goals, year, today) : null),
    [targets, goals, yearLogs.logs, year, today],
  );
  const insights = useMemo(
    () => (progress ? buildInsights(progress, year, today, past) : []),
    [progress, year, today, past],
  );

  const failed = error || yearLogs.error;

  return (
    <AppShell
      title={`Metas de ${year}`}
      subtitle="Quanto de cada hábito você quer cumprir no ano"
      icon={CalendarRange}
      right={targets && !editing && (
        <button type="button" className="btn" onClick={() => setEditing(true)}><Pencil size={14} /> Editar metas</button>
      )}
    >
      {isDecember && (
        <Seg<string>
          value={String(year)}
          onChange={v => { setPicked(Number(v)); setEditing(false); }}
          options={[thisYear, thisYear + 1].map(y => ({ value: String(y), label: String(y) }))}
        />
      )}

      {failed ? (
        <div className="panel text-center text-sm font-bold text-ink-2">Não consegui carregar suas metas do ano. Recarregue a página para tentar de novo.</div>
      ) : targets === undefined || !goals ? (
        <div className="panel text-center text-sm font-bold text-ink-2">Carregando metas do ano…</div>
      ) : choosing ? (
        <TargetsEditor
          key={year}
          year={year}
          initial={targets ?? defaultTargets()}
          goals={goals}
          past={past}
          onSave={async t => { await save(t); setEditing(false); }}
          onCancel={editing ? () => setEditing(false) : undefined}
        />
      ) : !progress ? (
        <div className="panel text-center text-sm font-bold text-ink-2">Calculando seu ano…</div>
      ) : (
        <>
          <section className="panel"><AnnualMascot insights={insights} plain /></section>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
            {progress.map(p => <HabitCard key={p.key} p={p} />)}
          </div>
          <p className="text-[13px] font-medium text-ink-2">
            A projeção mistura a sua média do ano com o ritmo dos últimos 28 dias. Hoje só entra na conta depois de cumprido.
          </p>
        </>
      )}
    </AppShell>
  );
}
