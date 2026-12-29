'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import AppShell from '@/components/AppShell';
import TreinosTab from '@/components/TreinosTab';
import { Panel, PanelTitle, Seg, StatTile, Empty, Field, IconBox, cx } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import {
  collection, doc, setDoc, addDoc, getDocs, deleteDoc,
  query, where, documentId, orderBy,
} from 'firebase/firestore';
import {
  Dumbbell, Flame, Check, Plus, X, Loader2, ChevronLeft, ChevronRight,
  Activity, Zap, TrendingUp, Trash2, Footprints, Bike,
} from 'lucide-react';

// ── Types ─────────────────────────────────────────────────────────────────────

type AerobicType = 'corrida_rua' | 'corrida_esteira' | 'bike_outdoor' | 'bike_indoor';

interface AerobicSession {
  id: string;
  type: AerobicType;
  date: string;
  duration_min: number;
  distance_km: number;
  avg_speed_kmh: number;
}

// ── Constants ─────────────────────────────────────────────────────────────────

// O ícone identifica o tipo de atividade.
const AEROBIC_TYPES = [
  { id: 'corrida_rua'     as AerobicType, label: 'Corrida de Rua',  icon: Footprints },
  { id: 'corrida_esteira' as AerobicType, label: 'Corrida Esteira', icon: Activity },
  { id: 'bike_outdoor'    as AerobicType, label: 'Bike Outdoor',    icon: Bike },
  { id: 'bike_indoor'     as AerobicType, label: 'Bike Indoor',     icon: Zap },
] as const;

const DAY_PT       = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MONTH_PT_FULL = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

// ── Helpers ───────────────────────────────────────────────────────────────────

const dateStr = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const todayKey = () => dateStr(new Date());

const fmtSpeed = (s: number) => `${s.toFixed(1)} km/h`;
const fmtDist  = (d: number) => `${d.toFixed(1)} km`;
const fmtDur   = (m: number) =>
  m >= 60 ? `${Math.floor(m / 60)}h${m % 60 > 0 ? ` ${m % 60}min` : ''}` : `${m}min`;

function calcStreak(logs: Record<string, boolean>): number {
  const t = todayKey();
  const cur = new Date(t + 'T12:00:00');
  if (!logs[t]) cur.setDate(cur.getDate() - 1);
  let count = 0;
  for (let i = 0; i < 400; i++) {
    const k = dateStr(cur);
    if (logs[k]) { count++; cur.setDate(cur.getDate() - 1); }
    else break;
  }
  return count;
}

function monthCount(logs: Record<string, boolean>, year: number, month: number): number {
  const days = new Date(year, month + 1, 0).getDate();
  let n = 0;
  for (let d = 1; d <= days; d++) if (logs[dateStr(new Date(year, month, d))]) n++;
  return n;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ExerciciosPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'academia' | 'treinos' | 'aerobico'>('academia');

  // ── Academia ──────────────────────────────────────────────────────────────

  const [viewDate, setViewDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [gymLogs, setGymLogs] = useState<Record<string, boolean>>({});
  const [gymLoading, setGymLoading] = useState(false);
  const [savingDay, setSavingDay] = useState<string | null>(null);

  const loadGymData = useCallback(async (year: number, month: number) => {
    if (!user) return;
    setGymLoading(true);
    try {
      const start = dateStr(new Date(year, month - 3, 1));
      const end   = dateStr(new Date(year, month + 1, 0));
      const snap = await getDocs(query(
        collection(db, 'users', user.uid, 'daily_logs'),
        where(documentId(), '>=', start),
        where(documentId(), '<=', end),
      ));
      const result: Record<string, boolean> = {};
      snap.docs.forEach(d => { result[d.id] = d.data().gym_done === true; });
      setGymLogs(prev => ({ ...prev, ...result }));
    } finally {
      setGymLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadGymData(viewDate.getFullYear(), viewDate.getMonth());
  }, [loadGymData, viewDate]);

  const toggleGymDay = async (key: string) => {
    if (!user || savingDay) return;
    const newVal = !gymLogs[key];
    setSavingDay(key);
    setGymLogs(prev => ({ ...prev, [key]: newVal }));
    try {
      await setDoc(doc(db, 'users', user.uid, 'daily_logs', key), { gym_done: newVal, updatedAt: new Date() }, { merge: true });
    } catch {
      setGymLogs(prev => ({ ...prev, [key]: !newVal }));
    } finally {
      setSavingDay(null);
    }
  };

  const today = todayKey();

  const gymStreak    = useMemo(() => calcStreak(gymLogs), [gymLogs]);
  const thisMonthCnt = useMemo(() => monthCount(gymLogs, viewDate.getFullYear(), viewDate.getMonth()), [gymLogs, viewDate]);
  const prevMonthCnt = useMemo(() => {
    const p = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1);
    return monthCount(gymLogs, p.getFullYear(), p.getMonth());
  }, [gymLogs, viewDate]);

  const cal = useMemo(() => {
    const y = viewDate.getFullYear();
    const m = viewDate.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const firstDow = new Date(y, m, 1).getDay();
    const offset = firstDow === 0 ? 6 : firstDow - 1;
    return { y, m, daysInMonth, offset };
  }, [viewDate]);

  const isCurrentMonth = viewDate.getMonth() === new Date().getMonth() && viewDate.getFullYear() === new Date().getFullYear();

  // ── Aeróbico ──────────────────────────────────────────────────────────────

  const [sessions, setSessions]       = useState<AerobicSession[]>([]);
  const [sessLoading, setSessLoading] = useState(false);
  const [showForm, setShowForm]       = useState(false);
  const [formData, setFormData]       = useState({ type: 'corrida_rua' as AerobicType, date: todayKey(), duration: '', distance: '' });
  const [formSaving, setFormSaving]   = useState(false);
  const [deletingId, setDeletingId]   = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    if (!user) return;
    setSessLoading(true);
    try {
      const snap = await getDocs(query(
        collection(db, 'users', user.uid, 'aerobic_sessions'),
        orderBy('date', 'desc'),
      ));
      setSessions(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<AerobicSession, 'id'>) })));
    } finally {
      setSessLoading(false);
    }
  }, [user]);

  useEffect(() => { if (user) loadSessions(); }, [user, loadSessions]);

  const saveSession = async () => {
    if (!user) return;
    const dur = Number(formData.duration);
    const dist = Number(formData.distance);
    if (!dur || !dist || !formData.date) return;
    const avg_speed_kmh = +(dist * 60 / dur).toFixed(2);
    setFormSaving(true);
    try {
      const payload = { type: formData.type, date: formData.date, duration_min: dur, distance_km: dist, avg_speed_kmh, created_at: new Date() };
      const ref = await addDoc(collection(db, 'users', user.uid, 'aerobic_sessions'), payload);
      const newSession: AerobicSession = { id: ref.id, type: payload.type, date: payload.date, duration_min: payload.duration_min, distance_km: payload.distance_km, avg_speed_kmh: payload.avg_speed_kmh };
      setSessions(prev => [newSession, ...prev].sort((a, b) => b.date.localeCompare(a.date)));
      setShowForm(false);
      setFormData({ type: 'corrida_rua', date: todayKey(), duration: '', distance: '' });
    } finally {
      setFormSaving(false);
    }
  };

  const deleteSession = async (id: string) => {
    if (!user) return;
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'aerobic_sessions', id));
      setSessions(prev => prev.filter(s => s.id !== id));
    } finally {
      setDeletingId(null);
    }
  };

  const aerobicStats = useMemo(() =>
    AEROBIC_TYPES.map(t => {
      const typed = sessions.filter(s => s.type === t.id);
      if (!typed.length) return { ...t, count: 0, avgSpeed: 0, avgDist: 0, bestSpeed: 0, bestDist: 0, recent: [] as AerobicSession[] };
      const avgSpeed  = +(typed.reduce((s, x) => s + x.avg_speed_kmh, 0) / typed.length).toFixed(1);
      const avgDist   = +(typed.reduce((s, x) => s + x.distance_km,  0) / typed.length).toFixed(1);
      const bestSpeed = +Math.max(...typed.map(x => x.avg_speed_kmh)).toFixed(1);
      const bestDist  = +Math.max(...typed.map(x => x.distance_km)).toFixed(1);
      const recent    = [...typed].reverse().slice(-8);
      return { ...t, count: typed.length, avgSpeed, avgDist, bestSpeed, bestDist, recent };
    }),
  [sessions]);

  const speedPreview = formData.duration && formData.distance && Number(formData.duration) > 0
    ? (Number(formData.distance) * 60 / Number(formData.duration)).toFixed(1)
    : null;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <AppShell title="Exercícios" subtitle="Academia e atividades aeróbicas" icon={Dumbbell}>

      {/* Tab bar */}
      <Seg
        grow
        value={tab}
        onChange={setTab}
        options={[
          { value: 'academia', label: 'Academia' },
          { value: 'treinos',  label: 'Treinos' },
          { value: 'aerobico', label: 'Aeróbico' },
        ]}
      />

      {/* ── TREINOS ──────────────────────────────────────────────────── */}
      {tab === 'treinos' && (
        <TreinosTab
          onGymDaysChanged={dates => setGymLogs(prev => ({ ...prev, ...Object.fromEntries(dates.map(d => [d, true])) }))}
        />
      )}

      {/* ── ACADEMIA ─────────────────────────────────────────────────── */}
      {tab === 'academia' && (
        <div className="space-y-4">

          {/* Stats row */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            <StatTile label="Sequência atual" value={gymStreak > 0 ? `${gymStreak} dias` : '—'} icon={Flame} tone={gymStreak > 0 ? 'done' : undefined} />
            <StatTile label={MONTH_PT_FULL[viewDate.getMonth()]} value={`${thisMonthCnt} dias`} icon={Dumbbell} />
            <StatTile label={MONTH_PT_FULL[(viewDate.getMonth() + 11) % 12]} value={`${prevMonthCnt} dias`} icon={Check} />
          </div>

          <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {/* Calendar */}
          <Panel>
            {/* Month navigator */}
            <div className="mb-5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setViewDate(d => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                className="btn btn-icon"
                aria-label="Mês anterior"
              >
                <ChevronLeft size={16} />
              </button>
              <div className="min-w-0 text-center">
                <p className="truncate font-mono text-sm font-bold uppercase tracking-label text-ink">
                  {MONTH_PT_FULL[viewDate.getMonth()]} {viewDate.getFullYear()}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-2">Toque em um dia para marcar ou desmarcar</p>
              </div>
              <button
                type="button"
                onClick={() => setViewDate(d => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
                disabled={isCurrentMonth}
                className="btn btn-icon"
                aria-label="Próximo mês"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Day headers */}
            <div className="mb-1.5 grid grid-cols-7 gap-1">
              {DAY_PT.map(d => (
                <div key={d} className="text-center font-mono text-[10px] font-semibold uppercase tracking-label text-ink-2">{d}</div>
              ))}
            </div>

            {gymLoading ? (
              <div className="flex h-40 items-center justify-center">
                <Loader2 size={24} className="animate-spin text-ink" />
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: cal.offset }).map((_, i) => <div key={`e-${i}`} />)}
                {Array.from({ length: cal.daysInMonth }, (_, i) => {
                  const dayNum = i + 1;
                  const k = dateStr(new Date(cal.y, cal.m, dayNum));
                  const isFuture = k > today;
                  const done     = gymLogs[k] ?? false;
                  const isToday  = k === today;
                  const isSaving = savingDay === k;

                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => !isFuture && toggleGymDay(k)}
                      disabled={isFuture || !!savingDay}
                      className={cx(
                        'relative flex h-11 flex-col items-center justify-center font-mono text-sm font-semibold transition-colors',
                        isFuture ? 'cell lv-future cursor-default text-ink-3' :
                        done     ? 'bg-done text-paper hover:bg-ink cursor-pointer' :
                                   'bg-paper border border-ink text-ink hover:bg-paper-2 cursor-pointer',
                        isToday && 'today-ring',
                      )}
                    >
                      {isSaving ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <>
                          {done && !isFuture && (
                            <Check size={10} strokeWidth={3} className="absolute right-1 top-1" />
                          )}
                          <span>{dayNum}</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </Panel>

          {/* NFC / API info */}
          <Panel>
            <div className="flex items-start gap-3">
              <IconBox icon={Zap} />
              <div className="min-w-0">
                <p className="font-bold text-ink">Marcar treino via NFC ou Atalho</p>
                <p className="mt-1.5 text-sm text-ink-2">
                  Acesse{' '}
                  <code className="break-all border border-rule-soft bg-paper-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                    /api/gym/toggle?token=SEU_TOKEN
                  </code>{' '}
                  para marcar o treino de hoje automaticamente. Mesmo sistema da creatina — cadastre um token na coleção{' '}
                  <code className="border border-rule-soft bg-paper-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">nfc_tokens</code>{' '}
                  no Firestore com os campos <code className="font-mono text-[11px] text-ink">token</code> e <code className="font-mono text-[11px] text-ink">userId</code>.
                </p>
              </div>
            </div>
          </Panel>
          </div>
        </div>
      )}

      {/* ── AERÓBICO ─────────────────────────────────────────────────── */}
      {tab === 'aerobico' && (
        <div className="space-y-4">

          {/* Add button */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowForm(v => !v)}
              className={showForm ? 'btn' : 'btn-solid'}
            >
              {showForm ? <><X size={14} /> Cancelar</> : <><Plus size={14} /> Nova sessão</>}
            </button>
          </div>

          {/* Add form */}
          {showForm && (
            <Panel>
              <PanelTitle>Registrar sessão aeróbica</PanelTitle>

              {/* Type selector */}
              <div className="mb-5">
                <p className="field-label">Tipo de atividade</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {AEROBIC_TYPES.map(t => {
                    const Icon = t.icon;
                    const active = formData.type === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setFormData(f => ({ ...f, type: t.id }))}
                        className={cx(
                          'flex flex-col items-center gap-2 border-2 border-ink p-3 font-mono text-[10px] font-semibold uppercase tracking-label transition-colors',
                          active ? 'bg-ink text-paper' : 'bg-paper text-ink hover:bg-paper-2',
                        )}
                      >
                        <Icon size={20} strokeWidth={2.2} />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Fields */}
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { label: 'Data', type: 'date', max: todayKey(), val: formData.date,     set: (v: string) => setFormData(f => ({ ...f, date: v })),     placeholder: '' },
                  { label: 'Duração (min)',  type: 'number', max: '600', val: formData.duration, set: (v: string) => setFormData(f => ({ ...f, duration: v })), placeholder: 'ex: 45' },
                  { label: 'Distância (km)', type: 'number', max: '500', val: formData.distance, set: (v: string) => setFormData(f => ({ ...f, distance: v })), placeholder: 'ex: 8.5' },
                ].map(field => (
                  <Field key={field.label} label={field.label}>
                    <input
                      type={field.type}
                      max={field.max}
                      min={field.type === 'number' ? '0.1' : undefined}
                      step={field.label.includes('km') ? '0.1' : undefined}
                      value={field.val}
                      onChange={e => field.set(e.target.value)}
                      placeholder={field.placeholder}
                      className="input"
                    />
                  </Field>
                ))}
              </div>

              {/* Speed preview */}
              {speedPreview && (
                <div className="inset mt-3 flex items-center gap-2 text-sm">
                  <Zap size={14} className="text-ink" />
                  <span className="label-muted">Velocidade média:</span>
                  <span className="num text-ink">{speedPreview} km/h</span>
                </div>
              )}

              <button
                type="button"
                onClick={saveSession}
                disabled={!formData.duration || !formData.distance || !formData.date || formSaving}
                className="btn-solid mt-4"
              >
                {formSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                Salvar sessão
              </button>
            </Panel>
          )}

          {/* Stats per type */}
          {sessLoading ? (
            <div className="flex h-32 items-center justify-center">
              <Loader2 size={24} className="animate-spin text-ink" />
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
              {aerobicStats.map(stat => {
                const Icon = stat.icon;
                if (stat.count === 0) return (
                  <Panel key={stat.id} soft>
                    <div className="flex items-center gap-2">
                      <Icon size={16} className="text-ink-3" />
                      <span className="label-muted">{stat.label}</span>
                    </div>
                    <p className="mt-2 text-xs text-ink-3">Nenhuma sessão ainda</p>
                  </Panel>
                );

                const maxSpeed = Math.max(...stat.recent.map(s => s.avg_speed_kmh), 1);

                return (
                  <Panel key={stat.id}>
                    <PanelTitle icon={Icon} right={<span className="num text-ink">{stat.count} sessões</span>}>
                      {stat.label}
                    </PanelTitle>

                    <div className="mb-4 grid grid-cols-2 gap-2">
                      {[
                        { label: 'Vel. média',  value: fmtSpeed(stat.avgSpeed) },
                        { label: 'Dist. média', value: fmtDist(stat.avgDist) },
                        { label: 'Melhor vel.', value: fmtSpeed(stat.bestSpeed) },
                        { label: 'Maior dist.', value: fmtDist(stat.bestDist) },
                      ].map(m => (
                        <div key={m.label} className="inset px-3 py-2">
                          <p className="label-muted">{m.label}</p>
                          <p className="num text-sm text-ink">{m.value}</p>
                        </div>
                      ))}
                    </div>

                    {/* Mini sparkline — speed over last sessions */}
                    {stat.recent.length > 1 && (
                      <div>
                        <p className="label-muted mb-1.5 flex items-center gap-1">
                          <TrendingUp size={10} />
                          Velocidade — últimas {stat.recent.length} sessões
                        </p>
                        <div className="flex h-10 items-end gap-0.5 border-b-2 border-ink">
                          {stat.recent.map(s => (
                            <div
                              key={s.id}
                              title={`${s.date}: ${fmtSpeed(s.avg_speed_kmh)}`}
                              className={cx('flex-1 transition-all', s.avg_speed_kmh >= maxSpeed ? 'bg-done' : 'bg-ink')}
                              style={{ height: `${Math.max((s.avg_speed_kmh / maxSpeed) * 40, 2)}px` }}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </Panel>
                );
              })}
            </div>
          )}

          {/* Session history */}
          {sessions.length > 0 && (
            <Panel>
              <PanelTitle>Histórico de sessões</PanelTitle>
              <div className="divide-y divide-rule-soft">
                {sessions.slice(0, 30).map(s => {
                  const t = AEROBIC_TYPES.find(x => x.id === s.type)!;
                  const Icon = t.icon;
                  return (
                    <div
                      key={s.id}
                      className="flex items-center gap-3 py-2.5"
                    >
                      <IconBox icon={Icon} size={15} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-ink">{t.label}</p>
                        <p className="font-mono text-[11px] text-ink-2">
                          {s.date.split('-').reverse().join('/')} · {fmtDur(s.duration_min)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="num text-sm text-ink">{fmtDist(s.distance_km)}</p>
                        <p className="font-mono text-[11px] text-ink-2">{fmtSpeed(s.avg_speed_kmh)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteSession(s.id)}
                        disabled={deletingId === s.id}
                        className="btn-low btn-icon ml-1"
                        aria-label="Apagar sessão"
                      >
                        {deletingId === s.id
                          ? <Loader2 size={14} className="animate-spin" />
                          : <Trash2 size={14} />
                        }
                      </button>
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}

          {!sessLoading && sessions.length === 0 && !showForm && (
            <Panel>
              <div className="flex flex-col items-center gap-3 py-4 text-center">
                <IconBox icon={Activity} size={18} />
                <Empty className="w-full">Nenhuma sessão registrada ainda</Empty>
                <p className="text-xs text-ink-2">Clique em &ldquo;Nova sessão&rdquo; para começar</p>
              </div>
            </Panel>
          )}
        </div>
      )}

    </AppShell>
  );
}
