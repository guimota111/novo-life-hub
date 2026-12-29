'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Check, Crown, LogOut, Share2, Swords, Trash2, TrendingUp } from 'lucide-react';
import AppShell from '@/components/AppShell';
import { Empty, Panel, PanelTitle, Tag, Track } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { formatMetricValue, getRivalryMetric, RivalryDetail } from '@/lib/rivalry';
import { fmtDate, rivalryApi, shareRivalry, STATUS_LABEL, STATUS_TONE } from '@/lib/rivalryClient';

// Cores das linhas do gráfico. Você sempre em verde; os outros nesta ordem.
const RIVAL_COLORS = ['#f5a83b', '#ef6b5b', '#5b8def', '#a66cd9', '#2bb3b1', '#d9738f', '#8a7a66', '#e0b100', '#4f6b3a', '#c75b1a', '#6f655b'];
const ME_COLOR = '#2fbf6c';

export default function RivalryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const router = useRouter();

  const [data, setData] = useState<RivalryDetail | null>(null);
  const [error, setError] = useState('');
  const [shareState, setShareState] = useState<'idle' | 'copied'>('idle');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await rivalryApi<RivalryDetail>(`/api/rivalries/${id}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => { if (user) load(); }, [user, load]);

  const colors = useMemo(() => {
    const out: Record<string, string> = {};
    let i = 0;
    data?.standings.forEach(s => { out[s.uid] = s.isMe ? ME_COLOR : RIVAL_COLORS[i++ % RIVAL_COLORS.length]; });
    return out;
  }, [data]);

  const share = async () => {
    if (!data) return;
    if ((await shareRivalry(data.code, data.name)) === 'copied') {
      setShareState('copied');
      setTimeout(() => setShareState('idle'), 2000);
    }
  };

  const leaveOrDelete = async () => {
    if (!data) return;
    if (!confirming) { setConfirming(true); return; }
    setBusy(true);
    try {
      if (data.isOwner) await rivalryApi(`/api/rivalries/${id}`, { method: 'DELETE' });
      else await rivalryApi(`/api/rivalries/${id}/leave`, { method: 'POST' });
      router.push('/rivalidade');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const metric = data ? getRivalryMetric(data.metric) : undefined;
  const leaderTotal = data?.standings[0]?.total ?? 0;

  return (
    <AppShell
      title={data?.name ?? 'Rivalidade'}
      subtitle={data && metric ? `${metric.label} · ${fmtDate(data.startDate)} a ${fmtDate(data.endDate)}` : 'Carregando…'}
      icon={Swords}
      right={data && <Tag tone={STATUS_TONE[data.status]}>{STATUS_LABEL[data.status]}</Tag>}
    >
      <div className="space-y-4">
        <Link href="/rivalidade" className="inline-flex items-center gap-1 text-sm font-bold text-ink-2 hover:text-ink">
          <ArrowLeft size={14} /> Todas as competições
        </Link>

        {error && <p className="rounded-xl bg-low-soft px-3 py-2 text-sm font-bold text-low">{error}</p>}

        {data && metric && (
          <>
            <div className="grid items-start gap-4 2xl:grid-cols-2 2xl:[&>:only-child]:col-span-2">
            <Panel>
              <PanelTitle icon={Crown} right={`${data.memberCount} participante${data.memberCount > 1 ? 's' : ''}`}>Ranking</PanelTitle>
              <p className="mb-3 text-xs font-medium text-ink-3">{metric.description}</p>
              {data.status === 'upcoming' ? (
                <Empty>Começa em {fmtDate(data.startDate)}. Chame mais gente enquanto isso!</Empty>
              ) : (
                <ol className="space-y-2">
                  {data.standings.map((s, i) => (
                    <li key={s.uid} className={`rounded-2xl px-3 py-2.5 ${s.isMe ? 'bg-done-soft' : 'bg-paper-2'}`}>
                      <div className="flex items-center gap-3">
                        <span className="num w-7 text-center text-lg text-ink">{i === 0 && s.total > 0 ? <Crown size={18} className="mx-auto text-hi" /> : `${i + 1}º`}</span>
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colors[s.uid] }} />
                        <span className="min-w-0 flex-1 truncate font-extrabold text-ink">{s.displayName}{s.isMe && <span className="ml-1 text-xs font-bold text-ink-3">(você)</span>}</span>
                        <span className="num text-lg text-ink">{formatMetricValue(data.metric, s.total)}</span>
                      </div>
                      <Track pct={leaderTotal > 0 ? Math.round((s.total / leaderTotal) * 100) : 0} state={s.isMe ? 'done' : 'ink'} className="mt-2" />
                    </li>
                  ))}
                </ol>
              )}
            </Panel>

            {data.days.length > 1 && (
              <Panel>
                <PanelTitle icon={TrendingUp}>Evolução (acumulado)</PanelTitle>
                <CumulativeChart data={data} colors={colors} />
              </Panel>
            )}
            </div>

            <div className="flex flex-wrap gap-2">
              {data.status !== 'finished' && (
                <button onClick={share} className="btn-solid py-2.5">
                  {shareState === 'copied' ? <><Check size={14} /> Link copiado</> : <><Share2 size={14} /> Convidar amigos</>}
                </button>
              )}
              <span className="inline-flex items-center rounded-full bg-paper-2 px-3 font-mono text-sm font-bold tracking-widest text-ink-2">{data.code}</span>
              <button onClick={leaveOrDelete} disabled={busy} className="btn-low ml-auto py-2.5">
                {data.isOwner ? <Trash2 size={14} /> : <LogOut size={14} />}
                {confirming ? 'Confirmar?' : data.isOwner ? 'Apagar competição' : 'Sair'}
              </button>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

function CumulativeChart({ data, colors }: { data: RivalryDetail; colors: Record<string, string> }) {
  const W = 640, H = 220, padL = 8, padR = 8, padT = 10, padB = 22;
  const series = data.standings.map(s => {
    let acc = 0;
    return { s, points: s.daily.map(v => (acc += v)) };
  });
  const max = Math.max(1, ...series.map(x => x.points[x.points.length - 1] ?? 0));
  const n = data.days.length;
  const x = (i: number) => padL + (i / Math.max(1, n - 1)) * (W - padL - padR);
  const y = (v: number) => padT + (1 - v / max) * (H - padT - padB);
  const labelEvery = Math.ceil(n / 7);

  // Você por último, para a sua linha ficar por cima.
  const ordered = [...series].sort((a, b) => Number(a.s.isMe) - Number(b.s.isMe));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Total acumulado por dia de cada participante">
      {[0.25, 0.5, 0.75, 1].map(f => (
        <line key={f} x1={padL} x2={W - padR} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" strokeWidth={1} />
      ))}
      <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke="var(--ink-3)" strokeWidth={1} />
      {data.days.map((d, i) => (i % labelEvery === 0 || i === n - 1) && (
        <text key={d} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} fontSize={11} fontWeight={700} fill="var(--ink-3)">{fmtDate(d)}</text>
      ))}
      {ordered.map(({ s, points }) => (
        <g key={s.uid}>
          <polyline fill="none" stroke={colors[s.uid]} strokeWidth={s.isMe ? 3.5 : 2} strokeLinejoin="round" strokeLinecap="round"
            points={points.map((v, i) => `${x(i)},${y(v)}`).join(' ')}>
            <title>{s.displayName}</title>
          </polyline>
          <circle cx={x(points.length - 1)} cy={y(points[points.length - 1] ?? 0)} r={s.isMe ? 4.5 : 3} fill={colors[s.uid]} />
        </g>
      ))}
    </svg>
  );
}
