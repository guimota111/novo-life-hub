'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Activity, ArrowDown, ArrowUp, Eye, EyeOff, Minus, Swords, Trophy } from 'lucide-react';
import { Empty, Panel, PanelTitle, Seg, cx } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { authedFetch } from '@/lib/authedFetch';
import { useTapToggle } from '@/lib/useTapToggle';
import {
  HABIT_METRICS, formatHabit, type HabitDay, type HabitKey, type HabitsFeed,
} from '@/lib/social';

// Hábitos com os amigos: ranking do período, comparação com o período anterior
// e um duelo dia a dia com uma pessoa. Só entra quem ativou "Mostrar meus
// hábitos"; você sempre vê os seus.

type Period = '7' | '28';

interface Row {
  uid: string;
  name: string;
  isMe: boolean;
  total: number;
  prev: number;
  daily: number[];
}

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

function fmtDay(iso: string) {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

function Delta({ now, prev }: { now: number; prev: number }) {
  if (prev === 0 && now === 0) return <span className="text-[11px] font-bold text-ink-3">—</span>;
  if (prev === 0) return <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-done"><ArrowUp size={11} />novo</span>;
  const pct = Math.round(((now - prev) / prev) * 100);
  if (pct === 0) return <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-ink-3"><Minus size={11} />igual</span>;
  const up = pct > 0;
  return (
    <span className={cx('inline-flex items-center gap-0.5 text-[11px] font-extrabold', up ? 'text-done' : 'text-low')}>
      {up ? <ArrowUp size={11} /> : <ArrowDown size={11} />}{Math.abs(pct)}%
    </span>
  );
}

export default function HabitsCompare() {
  const { user } = useAuth();
  const [feed, setFeed] = useState<HabitsFeed | null>(null);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState<Period>('7');
  const [metric, setMetric] = useState<HabitKey>('goals');
  const [rivalId, setRivalId] = useState<string | null>(null);
  const [savingShare, setSavingShare] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await authedFetch('/api/social/habitos');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Algo deu errado.');
      setFeed(data as HabitsFeed);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { if (user) load(); }, [user, load]);

  const toggleShare = async () => {
    if (!user || !feed) return;
    const next = !feed.me.sharing;
    setSavingShare(true);
    try {
      await setDoc(doc(db, 'users', user.uid, 'settings', 'sharing'), { habitos: next, updatedAt: serverTimestamp() }, { merge: true });
      setFeed({ ...feed, me: { ...feed.me, sharing: next } });
    } catch {
      setError('Não deu para salvar sua escolha. Tente de novo.');
    } finally {
      setSavingShare(false);
    }
  };

  const n = Number(period);
  const days = useMemo(() => feed?.days.slice(-n) ?? [], [feed, n]);

  const rows: Row[] = useMemo(() => {
    if (!feed) return [];
    const pick = (daily: HabitDay[]) => daily.map(d => d[metric] ?? 0);
    const build = (uid: string, name: string, isMe: boolean, daily: HabitDay[]): Row => {
      const vals = pick(daily);
      const cur = vals.slice(-n);
      const prev = vals.slice(-2 * n, -n);
      return { uid, name, isMe, total: sum(cur), prev: sum(prev), daily: cur };
    };
    return [
      build('me', 'Você', true, feed.me.daily),
      ...feed.people.map(p => build(p.uid, p.displayName, false, p.daily)),
    ].sort((a, b) => b.total - a.total || (a.isMe ? -1 : b.isMe ? 1 : a.name.localeCompare(b.name, 'pt-BR')));
  }, [feed, metric, n]);

  const max = Math.max(1, ...rows.map(r => r.total));
  const me = rows.find(r => r.isMe);
  const others = rows.filter(r => !r.isMe);
  const rival = others.find(r => r.uid === rivalId) ?? others[0] ?? null;
  const metricDef = HABIT_METRICS.find(m => m.key === metric)!;

  return (
    <div className="space-y-4 sm:space-y-5">
      <Panel>
        <div className="flex flex-wrap items-center gap-3">
          <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl', feed?.me.sharing ? 'bg-done-soft text-done' : 'bg-paper-2 text-ink-3')}>
            {feed?.me.sharing ? <Eye size={18} /> : <EyeOff size={18} />}
          </span>
          <div className="min-w-0 flex-1 basis-56">
            <p className="font-extrabold text-ink">
              {feed?.me.sharing ? 'Seus hábitos aparecem para os amigos' : 'Seus hábitos estão só com você'}
            </p>
            <p className="text-xs font-bold text-ink-3">
              Quem aparece aqui vê só os números de cada dia (passos, água, páginas, minutos, academia e quantas metas você bateu). Suas metas e anotações não saem da conta.
            </p>
          </div>
          <button type="button" onClick={toggleShare} disabled={!feed || savingShare}
            className={cx(feed?.me.sharing ? 'btn' : 'btn-solid', 'shrink-0')}>
            {savingShare ? 'Salvando…' : feed?.me.sharing ? 'Parar de mostrar' : 'Mostrar meus hábitos'}
          </button>
        </div>
      </Panel>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Seg<Period> className="self-start" value={period} onChange={setPeriod} options={[
          { value: '7', label: '7 dias' },
          { value: '28', label: '4 semanas' },
        ]} />
        <div className="flex flex-wrap gap-1.5">
          {HABIT_METRICS.map(m => (
            <button key={m.key} type="button" onClick={() => setMetric(m.key)}
              className={cx(metric === m.key ? 'tag-solid' : 'tag', 'cursor-pointer')}>
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm font-bold text-low">{error}</p>}

      {!feed ? (
        <Panel><p className="label-muted">{error ? 'Não carregou.' : 'Carregando…'}</p></Panel>
      ) : (
        <div className="grid items-start gap-4 sm:gap-5 2xl:grid-cols-2">
          <Panel>
            <PanelTitle icon={Trophy} right={`${fmtDay(days[0])} a ${fmtDay(days[days.length - 1])}`}>
              {metricDef.label}
            </PanelTitle>
            <ol className="space-y-2.5">
              {rows.map((r, i) => (
                <li key={r.uid} className={cx('rounded-2xl px-3 py-2.5', r.isMe ? 'bg-done-soft' : 'bg-paper-2')}>
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-black',
                      i === 0 && r.total > 0 ? 'bg-hi text-ink' : 'bg-paper text-ink-2')}>{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate font-extrabold text-ink">{r.name}</span>
                    <span className="num shrink-0 text-sm text-ink">{formatHabit(metric, r.total)}</span>
                    <span className="w-12 shrink-0 text-right"><Delta now={r.total} prev={r.prev} /></span>
                  </div>
                  <div className="track">
                    <span className={cx('bar', r.isMe ? 'bar-done' : 'bar-part')} style={{ width: `${(r.total / max) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs font-bold text-ink-3">
              A seta compara com os {n} dias anteriores.
              {metric === 'goals' && ' Metas batidas usa as metas de cada pessoa (até 7 por dia).'}
            </p>
          </Panel>

          {others.length === 0 ? (
            <Panel>
              <Empty>
                Ninguém está mostrando os hábitos ainda. Quando seus amigos tocarem em “Mostrar meus hábitos”, eles entram no ranking e no duelo.
              </Empty>
            </Panel>
          ) : me && rival && (
            <Duel me={me} rival={rival} others={others} onPick={setRivalId} days={days} metric={metric} />
          )}
        </div>
      )}
    </div>
  );
}

// ── Duelo: você x um amigo, dia a dia ────────────────────────────────────────

function Duel({ me, rival, others, onPick, days, metric }: {
  me: Row; rival: Row; others: Row[]; onPick: (uid: string) => void; days: string[]; metric: HabitKey;
}) {
  const tap = useTapToggle<number>();
  const max = Math.max(1, ...me.daily, ...rival.daily);
  let won = 0, lost = 0, tied = 0;
  me.daily.forEach((v, i) => {
    const o = rival.daily[i] ?? 0;
    if (v === 0 && o === 0) return;
    if (v > o) won++; else if (v < o) lost++; else tied++;
  });
  const dense = days.length > 14;
  const H = 96;

  return (
    <Panel>
      <PanelTitle icon={Swords}>Duelo dia a dia</PanelTitle>
      {others.length > 1 && (
        <div className="-mt-1 mb-3 flex flex-wrap gap-1.5">
          {others.map(p => (
            <button key={p.uid} type="button" onClick={() => onPick(p.uid)}
              className={cx(p.uid === rival.uid ? 'tag-solid' : 'tag', 'cursor-pointer')}>
              {p.name}
            </button>
          ))}
        </div>
      )}

      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-done-soft px-2 py-2">
          <p className="num text-xl leading-none text-ink">{won}</p>
          <p className="mt-1 text-[11px] font-extrabold text-ink-2">dias seus</p>
        </div>
        <div className="rounded-2xl bg-paper-2 px-2 py-2">
          <p className="num text-xl leading-none text-ink">{tied}</p>
          <p className="mt-1 text-[11px] font-extrabold text-ink-2">empates</p>
        </div>
        <div className="rounded-2xl bg-part-soft px-2 py-2">
          <p className="num text-xl leading-none text-ink">{lost}</p>
          <p className="mt-1 truncate text-[11px] font-extrabold text-ink-2">dias de {rival.name}</p>
        </div>
      </div>

      <div ref={tap.ref} className="relative">
        <div className={cx('flex items-end border-b-2 border-ink', dense ? 'gap-px' : 'gap-1')} style={{ height: H }}>
          {days.map((day, i) => {
            const a = me.daily[i] ?? 0, b = rival.daily[i] ?? 0;
            const h = (v: number) => (v > 0 ? Math.max((v / max) * H, 3) : 0);
            const open = tap.active === i;
            return (
              <div key={day} className="group/d relative flex h-full flex-1 cursor-pointer items-end justify-center gap-px"
                onClick={() => tap.toggle(i)}>
                <div className="bar bar-done w-1/2" style={{ height: h(a) }} />
                <div className="bar bar-part w-1/2" style={{ height: h(b) }} />
                {(a > 0 || b > 0) && (
                  <div className={cx('pointer-events-none absolute bottom-full z-20 mb-1',
                    open ? 'block' : 'hidden group-hover/d:block',
                    i < 3 ? 'left-0' : i >= days.length - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2')}>
                    <div className="dialog whitespace-nowrap px-2 py-1 font-mono text-[10px] font-semibold text-ink shadow-hard-sm">
                      <p className="text-ink-3">{fmtDay(day)}</p>
                      <p>Você: {formatHabit(metric, a)}</p>
                      <p>{rival.name}: {formatHabit(metric, b)}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-1 flex justify-between font-mono text-[9px] font-semibold uppercase text-ink-3">
          <span>{fmtDay(days[0])}</span>
          <span>hoje</span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-[12px] font-extrabold text-ink-2">
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bar-done" />Você · {formatHabit(metric, me.total)}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bar-part" />{rival.name} · {formatHabit(metric, rival.total)}</span>
        <span className="inline-flex items-center gap-1 text-ink-3"><Activity size={12} />toque numa barra para ver o dia</span>
      </div>
    </Panel>
  );
}
