'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, LogIn, Plus, Swords, Trophy, Users } from 'lucide-react';
import AppShell from '@/components/AppShell';
import { Empty, Panel, PanelTitle, Tag } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { RIVALRY_METRICS, getRivalryMetric, RivalryMetric, RivalrySummary, MAX_RIVALRY_DAYS } from '@/lib/rivalry';
import { addDays, fmtDate, rivalryApi, STATUS_LABEL, STATUS_TONE, todaySP } from '@/lib/rivalryClient';

const PRESETS = [
  { days: 7, label: '1 semana' },
  { days: 14, label: '2 semanas' },
  { days: 30, label: '30 dias' },
];

export default function RivalidadePage() {
  const { user } = useAuth();
  const router = useRouter();

  const [list, setList] = useState<RivalrySummary[] | null>(null);
  const [listError, setListError] = useState('');

  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [createError, setCreateError] = useState('');
  const [name, setName] = useState('');
  const [metric, setMetric] = useState<RivalryMetric>('goals_hit');
  const [startDate, setStartDate] = useState(todaySP());
  const [endDate, setEndDate] = useState(addDays(todaySP(), 6));

  const load = useCallback(async () => {
    try {
      const data = await rivalryApi<{ rivalries: RivalrySummary[] }>('/api/rivalries');
      setList(data.rivalries);
    } catch (e) {
      setListError((e as Error).message);
      setList([]);
    }
  }, []);

  useEffect(() => { if (user) load(); }, [user, load]);

  // Link de convite: /rivalidade?entrar=CODIGO
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('entrar');
    if (code) setJoinCode(code.toUpperCase());
  }, []);

  const join = async () => {
    setJoining(true);
    setJoinError('');
    try {
      const { id } = await rivalryApi<{ id: string }>('/api/rivalries/join', {
        method: 'POST', body: JSON.stringify({ code: joinCode }),
      });
      router.push(`/rivalidade/${id}`);
    } catch (e) {
      setJoinError((e as Error).message);
    } finally {
      setJoining(false);
    }
  };

  const create = async () => {
    setCreating(true);
    setCreateError('');
    try {
      const { id } = await rivalryApi<{ id: string }>('/api/rivalries', {
        method: 'POST', body: JSON.stringify({ name, metric, startDate, endDate }),
      });
      router.push(`/rivalidade/${id}`);
    } catch (e) {
      setCreateError((e as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const metricDef = getRivalryMetric(metric)!;

  return (
    <AppShell title="Rivalidade" subtitle="Compita com seus amigos nos hábitos" icon={Swords}>
      <div className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel>
            <PanelTitle icon={LogIn}>Entrar numa competição</PanelTitle>
            <p className="mb-3 text-sm font-medium text-ink-2">Cole o código que seu amigo mandou.</p>
            <div className="flex gap-2">
              <input value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} placeholder="CÓDIGO" maxLength={12}
                className="input min-w-0 flex-1 py-2.5 font-mono tracking-widest" />
              <button onClick={join} disabled={joining || joinCode.trim().length < 8} className="btn-solid px-5 py-2.5">
                {joining ? 'Entrando…' : 'Entrar'}
              </button>
            </div>
            {joinError && <p className="mt-2 text-sm font-bold text-low">{joinError}</p>}
          </Panel>

          <Panel>
            <PanelTitle icon={Plus}>Nova competição</PanelTitle>
            {!showCreate ? (
              <>
                <p className="mb-3 text-sm font-medium text-ink-2">Escolha o hábito e o período, depois chame os amigos com o link.</p>
                <button onClick={() => setShowCreate(true)} className="btn-solid py-2.5"><Plus size={14} /> Criar competição</button>
              </>
            ) : (
              <div className="space-y-3">
                <input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Nome (ex.: Desafio de dezembro)" className="input py-2.5" />
                <div>
                  <label className="field-label" htmlFor="metric">Quem vence?</label>
                  <select id="metric" value={metric} onChange={e => setMetric(e.target.value as RivalryMetric)} className="input py-2.5">
                    {RIVALRY_METRICS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
                  </select>
                  <p className="mt-1 text-xs font-medium text-ink-3">{metricDef.description}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map(p => (
                    <button key={p.days} type="button" className="btn btn-sm"
                      onClick={() => { const s = todaySP(); setStartDate(s); setEndDate(addDays(s, p.days - 1)); }}>
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="field-label" htmlFor="start">Início</label>
                    <input id="start" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="input py-2" />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="end">Fim</label>
                    <input id="end" type="date" value={endDate} min={startDate} max={addDays(startDate, MAX_RIVALRY_DAYS - 1)} onChange={e => setEndDate(e.target.value)} className="input py-2" />
                  </div>
                </div>
                {createError && <p className="text-sm font-bold text-low">{createError}</p>}
                <div className="flex gap-2">
                  <button onClick={create} disabled={creating || name.trim().length < 2} className="btn-solid flex-1 py-2.5">
                    {creating ? 'Criando…' : 'Criar e convidar'}
                  </button>
                  <button onClick={() => setShowCreate(false)} className="btn py-2.5">Cancelar</button>
                </div>
              </div>
            )}
          </Panel>
        </div>

        <Panel>
          <PanelTitle icon={Trophy}>Suas competições</PanelTitle>
          {listError && <p className="mb-2 text-sm font-bold text-low">{listError}</p>}
          {list === null ? (
            <p className="label-muted">Carregando…</p>
          ) : list.length === 0 ? (
            <Empty>Nenhuma competição ainda. Crie uma ou entre com um código.</Empty>
          ) : (
            <ul className="space-y-2">
              {list.map(r => (
                <li key={r.id}>
                  <Link href={`/rivalidade/${r.id}`} className="flex items-center gap-3 rounded-2xl bg-paper-2 px-4 py-3 transition hover:opacity-80">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-extrabold text-ink">{r.name}</span>
                        <Tag tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Tag>
                      </div>
                      <p className="mt-0.5 text-xs font-bold text-ink-3">
                        {getRivalryMetric(r.metric)?.label} · {fmtDate(r.startDate)} a {fmtDate(r.endDate)} · <Users size={11} className="inline" /> {r.memberCount}
                      </p>
                    </div>
                    {r.myRank && r.status !== 'upcoming' && (
                      <span className="num text-xl text-ink">{r.myRank}º</span>
                    )}
                    <ChevronRight size={16} className="text-ink-3" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </AppShell>
  );
}
