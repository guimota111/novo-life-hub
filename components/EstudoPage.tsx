'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useTapToggle } from '@/lib/useTapToggle';
import {
  collection, doc, getDocs, addDoc, deleteDoc, setDoc, increment, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import {
  Plus, ChevronLeft, ChevronRight, Check, Clock,
  RefreshCw, Trash2, GraduationCap, Settings, AlertTriangle,
} from 'lucide-react';
import CalendarHeatmap, { HeatmapLegend } from '@/components/CalendarHeatmap';
import StudyTimer, { FinishPayload } from '@/components/StudyTimer';
import {
  Panel, PanelTitle, Seg, StatTile, Field, inputCls, Modal, Button, Empty, cx,
} from '@/components/ui';

// ─── Padrões por área ─────────────────────────────────────────────────────────
// A chave de cor fica salva no Firestore; cada uma tem um tom próprio.

const COLORS = [
  { key: 'cyan',    swatch: 'bg-[#3cc6d8]' },
  { key: 'sky',     swatch: 'bg-[#5aa9f0]' },
  { key: 'emerald', swatch: 'bg-[#2fbf6c]' },
  { key: 'violet',  swatch: 'bg-[#9a7cf0]' },
  { key: 'amber',   swatch: 'bg-[#f5a83b]' },
  { key: 'rose',    swatch: 'bg-[#ef6b8a]' },
  { key: 'orange',  swatch: 'bg-[#f2814a]' },
  { key: 'pink',    swatch: 'bg-[#e77fd0]' },
] as const;

type ColorKey = typeof COLORS[number]['key'];

function getColor(key: string) {
  return COLORS.find(c => c.key === key) ?? COLORS[0];
}

/** Quadradinho com o padrão da área (sem matiz, só tinta/hachura/cor semântica). */
function AreaSwatch({ colorKey, className }: { colorKey: string; className?: string }) {
  return <span aria-hidden className={cx('inline-block h-2.5 w-2.5 shrink-0 rounded-full', getColor(colorKey).swatch, className)} />;
}

// ─── types ────────────────────────────────────────────────────────────────────

interface StudyArea {
  id: string;
  name: string;
  colorKey: ColorKey;
}

interface SessionTopic {
  name: string;
  minutes: number;
}

interface StudySession {
  id: string;
  areaId: string;
  subArea: string;
  topic: string;
  date: string;            // YYYY-MM-DD
  durationMinutes: number;
  notes?: string;
  topics?: SessionTopic[]; // sessoes cronometradas: um item por topico anotado
  needsReview?: boolean;   // encerrada pelo atalho sem area definida
}

type ModalType = null | 'addArea' | 'addSession' | 'manageAreas' | 'sessionDetail';
type TlScale   = 'month' | 'quarter' | 'year' | 'all';
type StatView  = 'week' | 'month' | 'year';

// ─── helpers ──────────────────────────────────────────────────────────────────

const MONTHS_PT    = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const MONTHS_SHORT = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function dateToStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function parseDate(s: string) { return new Date(s + 'T12:00:00'); }
function fmtDuration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h${m > 0 ? ` ${m}min` : ''}` : `${m}min`;
}

function getTimelineRange(scale: TlScale, tlYear: number, tlMonth: number, allSessions: StudySession[]): { start: Date; end: Date } {
  const now = new Date();
  if (scale === 'month') return { start: new Date(tlYear, tlMonth, 1), end: new Date(tlYear, tlMonth + 1, 0) };
  if (scale === 'quarter') {
    const q = Math.floor(tlMonth / 3);
    return { start: new Date(tlYear, q * 3, 1), end: new Date(tlYear, q * 3 + 3, 0) };
  }
  if (scale === 'year') return { start: new Date(tlYear, 0, 1), end: new Date(tlYear, 11, 31) };
  const dates = allSessions.map(s => parseDate(s.date));
  const earliest = dates.length ? new Date(Math.min(...dates.map(d => d.getTime()))) : now;
  return { start: earliest, end: now };
}

function periodDates(view: StatView): { start: string; end: string } {
  const now = new Date();
  const today = todayStr();
  if (view === 'week') {
    const dow = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (dow === 0 ? 6 : dow - 1));
    return { start: dateToStr(monday), end: today };
  }
  if (view === 'month') {
    return { start: `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`, end: today };
  }
  return { start: `${now.getFullYear()}-01-01`, end: today };
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function EstudoPage() {
  const { user } = useAuth();
  const monthTap = useTapToggle<number>();

  const [areas,    setAreas]    = useState<StudyArea[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [loading,  setLoading]  = useState(true);

  const [modal,             setModal]             = useState<ModalType>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  // timeline
  const [tlScale, setTlScale] = useState<TlScale>('month');
  const [tlYear,  setTlYear]  = useState(new Date().getFullYear());
  const [tlMonth, setTlMonth] = useState(new Date().getMonth());

  // stats & history
  const [statView,   setStatView]   = useState<StatView>('month');
  const [filterArea, setFilterArea] = useState<string | null>(null);

  // add area form
  const [arName,   setArName]   = useState('');
  const [arColor,  setArColor]  = useState<ColorKey>('cyan');
  const [arSaving, setArSaving] = useState(false);

  // add session form
  const [ssArea,     setSsArea]     = useState('');
  const [ssSubArea,  setSsSubArea]  = useState('');
  const [ssTopic,    setSsTopic]    = useState('');
  const [ssDate,     setSsDate]     = useState(todayStr());
  const [ssDuration, setSsDuration] = useState('');
  const [ssNotes,    setSsNotes]    = useState('');
  const [ssSaving,   setSsSaving]   = useState(false);

  // ── load ──────────────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [aSnap, sSnap] = await Promise.all([
        getDocs(collection(db, 'users', user.uid, 'study_areas')),
        getDocs(collection(db, 'users', user.uid, 'study_sessions')),
      ]);
      setAreas(aSnap.docs.map(d => ({ id: d.id, ...d.data() } as StudyArea)));
      setSessions(sSnap.docs.map(d => ({ id: d.id, ...d.data() } as StudySession)));
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  // ── derived ───────────────────────────────────────────────────────────────
  const selectedSession = useMemo(
    () => sessions.find(s => s.id === selectedSessionId) ?? null,
    [sessions, selectedSessionId]
  );

  // autocomplete suggestions for subArea field (based on selected area's past sessions)
  const subAreaSuggestions = useMemo(() => {
    if (!ssArea) return [];
    const seen = new Set<string>();
    return sessions
      .filter(s => s.areaId === ssArea && s.subArea)
      .map(s => s.subArea)
      .filter(v => { if (seen.has(v)) return false; seen.add(v); return true; });
  }, [sessions, ssArea]);

  const subAreasFor = useCallback((areaId: string) => {
    if (!areaId) return [];
    const seen = new Set<string>();
    return sessions
      .filter(s => s.areaId === areaId && s.subArea)
      .map(s => s.subArea)
      .filter(v => { if (seen.has(v)) return false; seen.add(v); return true; });
  }, [sessions]);

  // timeline
  const tlRange = useMemo(
    () => getTimelineRange(tlScale, tlYear, tlMonth, sessions),
    [tlScale, tlYear, tlMonth, sessions]
  );

  const sessionsByDate = useMemo(() => {
    const map: Record<string, StudySession[]> = {};
    sessions.forEach(s => { (map[s.date] ??= []).push(s); });
    return map;
  }, [sessions]);

  // area-level stats (all time)
  const areaStats = useMemo(() => {
    const map: Record<string, { totalMin: number; sessionCount: number }> = {};
    sessions.forEach(s => {
      if (!map[s.areaId]) map[s.areaId] = { totalMin: 0, sessionCount: 0 };
      map[s.areaId].totalMin     += s.durationMinutes;
      map[s.areaId].sessionCount += 1;
    });
    return map;
  }, [sessions]);

  // period stats
  const statPeriod = useMemo(() => periodDates(statView), [statView]);

  const statData = useMemo(() => {
    const inPeriod = sessions.filter(s => s.date >= statPeriod.start && s.date <= statPeriod.end);
    const count      = inPeriod.length;
    const totalMin   = inPeriod.reduce((s, ss) => s + ss.durationMinutes, 0);
    const activeDays = new Set(inPeriod.map(s => s.date)).size;
    const avgMin     = activeDays > 0 ? Math.round(totalMin / activeDays) : 0;
    const byArea: Record<string, number> = {};
    inPeriod.forEach(s => { byArea[s.areaId] = (byArea[s.areaId] ?? 0) + s.durationMinutes; });
    const topAreaEntry = Object.entries(byArea).sort((a, b) => b[1] - a[1])[0];
    const topArea      = topAreaEntry ? areas.find(a => a.id === topAreaEntry[0]) : null;
    const topAreaMin   = topAreaEntry?.[1] ?? 0;
    return { count, totalMin, activeDays, avgMin, topArea, topAreaMin };
  }, [sessions, statPeriod, areas]);

  // monthly hours (current year)
  const monthlyHours = useMemo(() => {
    return Array.from({ length: 12 }, (_, m) => {
      const prefix = `${new Date().getFullYear()}-${String(m+1).padStart(2,'0')}`;
      const mins   = sessions.filter(s => s.date.startsWith(prefix)).reduce((sum, s) => sum + s.durationMinutes, 0);
      return { month: m, mins, hours: Math.round(mins / 60 * 10) / 10 };
    });
  }, [sessions]);

  const monthlyMax = Math.max(...monthlyHours.map(m => m.mins), 1);

  // sessoes que o atalho encerrou sem area — aparecem em destaque para completar
  const pendingReview = useMemo(
    () => sessions.filter(s => s.needsReview && !s.areaId)
      .sort((a, b) => b.date.localeCompare(a.date)),
    [sessions],
  );

  // history (last 30, filterable)
  const historySessions = useMemo(() => {
    return [...sessions]
      .filter(s => !filterArea || s.areaId === filterArea)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 30);
  }, [sessions, filterArea]);

  // ── timeline navigation ───────────────────────────────────────────────────
  const now = new Date();
  const tlAtPresent =
    tlScale === 'all' ? true :
    tlScale === 'month'   ? tlYear === now.getFullYear() && tlMonth === now.getMonth() :
    tlScale === 'quarter' ? tlYear === now.getFullYear() && Math.floor(tlMonth/3) === Math.floor(now.getMonth()/3) :
    tlYear >= now.getFullYear();

  function tlPrev() {
    if (tlScale === 'month') {
      if (tlMonth === 0) { setTlMonth(11); setTlYear(y => y - 1); } else setTlMonth(m => m - 1);
    } else if (tlScale === 'quarter') {
      const q = Math.floor(tlMonth / 3);
      if (q === 0) { setTlMonth(9); setTlYear(y => y - 1); } else setTlMonth((q - 1) * 3);
    } else if (tlScale === 'year') {
      setTlYear(y => y - 1);
    }
  }
  function tlNext() {
    if (tlAtPresent) return;
    if (tlScale === 'month') {
      if (tlMonth === 11) { setTlMonth(0); setTlYear(y => y + 1); } else setTlMonth(m => m + 1);
    } else if (tlScale === 'quarter') {
      const q = Math.floor(tlMonth / 3);
      if (q === 3) { setTlMonth(0); setTlYear(y => y + 1); } else setTlMonth((q + 1) * 3);
    } else if (tlScale === 'year') {
      setTlYear(y => y + 1);
    }
  }

  const tlLabel = useMemo(() => {
    if (tlScale === 'month')   return `${MONTHS_PT[tlMonth]} ${tlYear}`;
    if (tlScale === 'quarter') return `T${Math.floor(tlMonth/3)+1} ${tlYear}`;
    if (tlScale === 'year')    return String(tlYear);
    return 'Todo o período';
  }, [tlScale, tlMonth, tlYear]);

  // ── actions ───────────────────────────────────────────────────────────────
  async function handleAddArea() {
    if (!user || !arName) return;
    setArSaving(true);
    try {
      const ref = await addDoc(collection(db, 'users', user.uid, 'study_areas'), {
        name: arName, colorKey: arColor, createdAt: Timestamp.now(),
      });
      setAreas(prev => [...prev, { id: ref.id, name: arName, colorKey: arColor }]);
      setArName(''); setArColor('cyan');
      setModal(null);
    } finally { setArSaving(false); }
  }

  async function handleAddSession() {
    if (!user || !ssArea || !ssTopic || !ssDuration) return;
    setSsSaving(true);
    try {
      const ref = await addDoc(collection(db, 'users', user.uid, 'study_sessions'), {
        areaId: ssArea, subArea: ssSubArea, topic: ssTopic,
        date: ssDate, durationMinutes: Number(ssDuration),
        notes: ssNotes || null, createdAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'users', user.uid, 'daily_logs', ssDate), {
        study_minutes: increment(Number(ssDuration)), updatedAt: new Date(),
      }, { merge: true });
      setSessions(prev => [...prev, {
        id: ref.id, areaId: ssArea, subArea: ssSubArea, topic: ssTopic,
        date: ssDate, durationMinutes: Number(ssDuration),
        notes: ssNotes || undefined,
      }]);
      setModal(null);
      setSsArea(''); setSsSubArea(''); setSsTopic('');
      setSsDate(todayStr()); setSsDuration(''); setSsNotes('');
    } finally { setSsSaving(false); }
  }

  // Chamado pelo cronometro ao confirmar o resumo. Grava a sessao e soma o
  // total do dia — mesma escrita do registro manual, so que com os topicos.
  async function handleTimerFinish(p: FinishPayload) {
    if (!user) return;
    const topic = p.topics.map(t => t.name).join(' · ');
    const ref = await addDoc(collection(db, 'users', user.uid, 'study_sessions'), {
      areaId: p.areaId ?? '', subArea: p.subArea, topic,
      topics: p.topics, date: p.date, durationMinutes: p.durationMinutes,
      notes: p.notes || null, startedAt: p.startedAt, endedAt: p.endedAt,
      source: 'timer', needsReview: !p.areaId, createdAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'users', user.uid, 'daily_logs', p.date), {
      study_minutes: increment(p.durationMinutes), updatedAt: new Date(),
    }, { merge: true });
    setSessions(prev => [...prev, {
      id: ref.id, areaId: p.areaId ?? '', subArea: p.subArea, topic,
      topics: p.topics, date: p.date, durationMinutes: p.durationMinutes,
      notes: p.notes || undefined, needsReview: !p.areaId,
    }]);
  }

  // Completa uma sessao que o atalho encerrou sem area definida.
  async function handleReviewSession(sessionId: string, areaId: string) {
    if (!user || !areaId) return;
    await setDoc(doc(db, 'users', user.uid, 'study_sessions', sessionId),
      { areaId, needsReview: false }, { merge: true });
    setSessions(prev => prev.map(s =>
      s.id === sessionId ? { ...s, areaId, needsReview: false } : s));
  }

  async function handleDeleteSession(sessionId: string) {
    if (!user) return;
    await deleteDoc(doc(db, 'users', user.uid, 'study_sessions', sessionId));
    setSessions(prev => prev.filter(s => s.id !== sessionId));
    setModal(null);
  }

  async function handleDeleteArea(areaId: string) {
    if (!user) return;
    await deleteDoc(doc(db, 'users', user.uid, 'study_areas', areaId));
    setAreas(prev => prev.filter(a => a.id !== areaId));
  }

  // ── loading ───────────────────────────────────────────────────────────────
  const wideTimeline = tlScale === 'year' || tlScale === 'all';

  if (loading) {
    return <div className="flex h-48 items-center justify-center font-mono text-sm font-semibold text-ink-2">Carregando...</div>;
  }

  return (
    <div className="space-y-4 sm:space-y-5">

      {/* Cronometro da sessao em andamento */}
      <StudyTimer
        areas={areas}
        subAreaSuggestions={subAreasFor}
        onFinish={handleTimerFinish}
      />

      {/* Sessoes encerradas pelo atalho sem area definida */}
      {pendingReview.length > 0 && areas.length > 0 && (
        <Panel className="border-low">
          <p className="label flex items-center gap-2 text-low">
            <AlertTriangle size={14} strokeWidth={2.4} />
            {pendingReview.length} sess{pendingReview.length !== 1 ? 'ões' : 'ão'} sem grande área
          </p>
          <div className="mt-3 space-y-2">
            {pendingReview.map(s => (
              <div key={s.id} className="inset flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{s.topic || 'Sem tópico'}</p>
                  <p className="font-mono text-[10px] font-semibold text-ink-2">
                    {new Date(s.date + 'T12:00:00').toLocaleDateString('pt-BR')} · {fmtDuration(s.durationMinutes)}
                  </p>
                </div>
                <select className={cx(inputCls, 'w-full py-1.5 sm:w-auto sm:max-w-[220px] sm:text-xs')}
                  defaultValue=""
                  onChange={e => handleReviewSession(s.id, e.target.value)}>
                  <option value="">Definir área...</option>
                  {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* Actions row */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <Button variant="solid" onClick={() => { setSsArea(areas[0]?.id ?? ''); setModal('addSession'); }}>
          <Plus size={14} /> Registrar Estudo
        </Button>
        <Button onClick={() => setModal('addArea')}>
          <Plus size={14} /> Nova Área
        </Button>
        <Button size="sm" onClick={() => setModal('manageAreas')} className="py-2">
          <Settings size={12} /> Gerenciar Áreas
        </Button>
        <Button size="sm" onClick={loadData} className="ml-auto py-2" title="Atualizar" aria-label="Atualizar">
          <RefreshCw size={12} /> <span className="hidden sm:inline">Atualizar</span>
        </Button>
      </div>

      {/* Area summary cards */}
      {areas.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 3xl:grid-cols-6">
          {areas.map(area => {
            const stats = areaStats[area.id] ?? { totalMin: 0, sessionCount: 0 };
            const active = filterArea === area.id;
            return (
              <button key={area.id} type="button"
                onClick={() => setFilterArea(f => f === area.id ? null : area.id)}
                aria-pressed={active}
                className={cx('p-3 text-left transition-shadow',
                  active ? 'border-2 border-ink bg-paper shadow-hard-sm' : 'inset hover:shadow-hard-sm')}>
                <div className="mb-2 flex items-center gap-2">
                  <AreaSwatch colorKey={area.colorKey} />
                  <span className="label truncate">{area.name}</span>
                </div>
                <p className="num text-lg leading-none text-ink">{fmtDuration(stats.totalMin)}</p>
                <p className="mt-1 text-[11px] text-ink-2">
                  {stats.sessionCount} sess{stats.sessionCount !== 1 ? 'ões' : 'ão'}
                </p>
              </button>
            );
          })}
        </div>
      ) : (
        <Panel className="text-center">
          <GraduationCap size={32} className="mx-auto mb-3 text-ink" strokeWidth={2} />
          <p className="label-muted mb-3">Nenhuma área de estudo criada ainda.</p>
          <Button variant="solid" onClick={() => setModal('addArea')}>
            <Plus size={14} /> Criar primeira área
          </Button>
        </Panel>
      )}

      {/* Tela larga: o ano precisa da linha toda; mês e trimestre dividem com as estatísticas */}
      <div className="grid items-start gap-4 sm:gap-5 2xl:grid-cols-2">
      {/* Timeline */}
      {areas.length > 0 && (
        <Panel className={cx('min-w-0', wideTimeline && '2xl:col-span-2')}>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Seg<TlScale>
              value={tlScale}
              onChange={setTlScale}
              options={[
                { value: 'month',   label: 'Mês' },
                { value: 'quarter', label: 'Trim.' },
                { value: 'year',    label: 'Ano' },
                { value: 'all',     label: 'Tudo' },
              ]}
            />

            {tlScale !== 'all' && (
              <div className="ml-auto flex items-center gap-2">
                <Button size="icon" onClick={tlPrev} aria-label="Período anterior">
                  <ChevronLeft size={15} />
                </Button>
                <span className="min-w-[92px] text-center font-mono text-xs font-bold uppercase tracking-label text-ink sm:min-w-[120px]">{tlLabel}</span>
                <Button size="icon" onClick={tlNext} disabled={tlAtPresent} aria-label="Próximo período">
                  <ChevronRight size={15} />
                </Button>
              </div>
            )}
            {tlScale === 'all' && (
              <span className="label ml-auto">{tlLabel}</span>
            )}
          </div>

          {!Object.keys(sessionsByDate).some(k => { const d = parseDate(k); return d >= tlRange.start && d <= tlRange.end; }) ? (
            <Empty>Nenhuma sessão de estudo neste período.</Empty>
          ) : (
            <div>
              <CalendarHeatmap
                start={tlRange.start}
                end={tlRange.end}
                today={todayStr()}
                getCell={key => {
                  const list = sessionsByDate[key];
                  if (!list || list.length === 0) return null;
                  const totalMin = list.reduce((sum, s) => sum + s.durationMinutes, 0);
                  const level = totalMin >= 120 ? 4 : totalMin >= 60 ? 3 : totalMin >= 30 ? 2 : 1;
                  return {
                    colorClass: `lv${level}`,
                    tooltip: (
                      <div>
                        <p className="whitespace-nowrap text-center font-mono text-[10px] font-bold text-ink">
                          {parseDate(key).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                          {' · '}{fmtDuration(totalMin)}
                        </p>
                        <div className="mt-1 space-y-0.5">
                          {list.map(session => {
                            const a = areas.find(ar => ar.id === session.areaId);
                            return (
                              <button key={session.id} type="button"
                                onClick={() => { setSelectedSessionId(session.id); setModal('sessionDetail'); }}
                                className="flex w-full max-w-[160px] items-center gap-1.5 text-left font-mono text-[9px] font-semibold text-ink-2 hover:text-ink hover:underline">
                                <AreaSwatch colorKey={a?.colorKey ?? 'cyan'} className="h-2 w-2" />
                                <span className="truncate">{a?.name ?? '?'} · {session.topic} ({fmtDuration(session.durationMinutes)})</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ),
                  };
                }}
              />

              {/* Legend */}
              <div className="rule-soft mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-4">
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {areas
                    .filter(a => Object.values(sessionsByDate).some(list => list.some(s => s.areaId === a.id)))
                    .map(area => (
                      <span key={area.id} className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-label text-ink-2">
                        <AreaSwatch colorKey={area.colorKey} />
                        {area.name}
                      </span>
                    ))}
                </div>
                <HeatmapLegend />
              </div>
            </div>
          )}
        </Panel>
      )}

      {/* Statistics */}
      <Panel>
        <PanelTitle>Estatísticas</PanelTitle>

        <Seg<StatView>
          grow
          className="mb-5"
          value={statView}
          onChange={setStatView}
          options={[
            { value: 'week',  label: 'Semana' },
            { value: 'month', label: 'Mês' },
            { value: 'year',  label: 'Ano' },
          ]}
        />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 2xl:grid-cols-2 3xl:grid-cols-4">
          {[
            { label: 'Sessões',         value: String(statData.count) },
            { label: 'Horas estudadas', value: fmtDuration(statData.totalMin) },
            { label: 'Média/dia ativo', value: fmtDuration(statData.avgMin) },
            {
              label: 'Área top',
              value: statData.topArea?.name ?? '–',
              sub: statData.topArea ? fmtDuration(statData.topAreaMin) : '',
            },
          ].map(({ label, value, sub }) => (
            <StatTile key={label} label={label} value={<span title={value}>{value}</span>} sub={sub || undefined} />
          ))}
        </div>

        {/* Monthly hours bar chart */}
        <div className="rule-soft mt-5 pt-5">
          <p className="label-muted mb-3">Horas por mês ({new Date().getFullYear()})</p>
          <div ref={monthTap.ref} className="flex items-end gap-px border-b-2 border-ink" style={{ height: 80 }}>
            {monthlyHours.map(({ month, mins, hours }) => {
              const h = monthlyMax > 0 ? Math.max(mins / monthlyMax * 80, mins > 0 ? 2 : 0) : 0;
              const isCur = month === new Date().getMonth();
              return (
                <div key={month}
                  style={{ flex: 1, height: 80, display: 'flex', alignItems: 'flex-end', position: 'relative' }}
                  className="group/mb" onClick={() => monthTap.toggle(month)}>
                  {mins > 0 && (
                    <div className={cx('pointer-events-none absolute bottom-full z-10 mb-1',
                      monthTap.active === month ? 'block' : 'hidden group-hover/mb:block',
                      month < 2 ? 'left-0' : month > 9 ? 'right-0' : 'left-1/2 -translate-x-1/2')}>
                      <div className="dialog whitespace-nowrap px-2 py-1 font-mono text-[9px] font-semibold text-ink shadow-hard-sm">
                        {hours}h
                      </div>
                    </div>
                  )}
                  <div style={{ width: '100%', height: Math.max(h, 2) }}
                    className={cx('transition-all duration-500',
                      mins > 0 ? (isCur ? 'bar-ink' : 'bar-part border border-ink') : 'border border-rule-soft bg-paper-2')} />
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex gap-px">
            {monthlyHours.map(({ month }) => (
              <div key={month} style={{ flex: 1 }}
                className={cx('text-center font-mono text-[9px] font-semibold uppercase', month === new Date().getMonth() ? 'font-bold text-ink' : 'text-ink-2')}>
                {MONTHS_SHORT[month]}
              </div>
            ))}
          </div>
        </div>
      </Panel>

      {/* Session history */}
      <Panel className={cx('min-w-0', areas.length > 0 && !wideTimeline && '2xl:col-span-2')}>
        <PanelTitle right={filterArea ? (
          <Button size="sm" onClick={() => setFilterArea(null)}>Limpar filtro</Button>
        ) : undefined}>
          Histórico
        </PanelTitle>

        {/* Area filter pills */}
        {areas.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {areas.map(area => {
              const active = filterArea === area.id;
              return (
                <button key={area.id} type="button"
                  onClick={() => setFilterArea(f => f === area.id ? null : area.id)}
                  aria-pressed={active}
                  className={cx('px-2.5 py-1.5', active ? 'tag-solid' : 'tag text-ink-2 hover:bg-paper-2 hover:text-ink')}>
                  <AreaSwatch colorKey={area.colorKey} className={cx('h-2 w-2', active && 'border-paper')} />
                  {area.name}
                </button>
              );
            })}
          </div>
        )}

        {historySessions.length === 0 ? (
          <Empty>Nenhuma sessão registrada.</Empty>
        ) : (
          <div className="divide-y divide-rule-soft border-t border-rule-soft">
            {historySessions.map(session => {
              const area = areas.find(a => a.id === session.areaId);
              return (
                <div key={session.id}
                  className="flex items-start gap-3 py-2.5 sm:items-center">
                  <AreaSwatch colorKey={area?.colorKey ?? 'cyan'} className="mt-1.5 sm:mt-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="label text-[10px]">{area?.name ?? '—'}</span>
                      {session.subArea && (
                        <span className="text-[10px] font-medium text-ink-2">· {session.subArea}</span>
                      )}
                    </div>
                    <p className="truncate text-sm font-bold text-ink">{session.topic}</p>
                    {/* No celular a duração/data não cabem ao lado do tópico */}
                    <p className="mt-0.5 font-mono text-[11px] font-semibold text-ink-2 sm:hidden">
                      {fmtDuration(session.durationMinutes)}
                      {' · '}
                      {new Date(session.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="hidden text-right sm:block">
                      <p className="num text-xs text-ink">{fmtDuration(session.durationMinutes)}</p>
                      <p className="font-mono text-[10px] font-semibold text-ink-2">
                        {new Date(session.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}
                      </p>
                    </div>
                    <button type="button"
                      onClick={() => { setSelectedSessionId(session.id); setModal('sessionDetail'); }}
                      aria-label="Ver detalhes da sessão"
                      className="-m-1 p-1 text-ink-3 transition-colors hover:text-ink">
                      <Clock size={15} />
                    </button>
                    <button type="button" onClick={() => handleDeleteSession(session.id)}
                      aria-label="Apagar sessão"
                      className="-m-1 p-1 text-ink-3 transition-colors hover:text-low">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
      </div>

      {/* ── Modals ── */}

      {modal === 'addArea' && (
        <Modal title="Nova Área de Estudo" onClose={() => setModal(null)}>
          <div className="space-y-4">
            <Field label="Nome da área *">
              <input className={inputCls} value={arName} onChange={e => setArName(e.target.value)}
                placeholder="Ex: Patologia" autoFocus />
            </Field>
            <Field label="Cor">
              <div className="flex flex-wrap gap-3 pt-1">
                {COLORS.map(c => (
                  <button key={c.key} type="button" onClick={() => setArColor(c.key)}
                    aria-label={`Padrão ${c.key}`} aria-pressed={arColor === c.key}
                    className={cx('h-7 w-7 border border-ink transition-opacity', c.swatch,
                      arColor === c.key ? 'today-ring' : 'opacity-60 hover:opacity-100')} />
                ))}
              </div>
            </Field>
            <Button variant="solid" onClick={handleAddArea} disabled={!arName || arSaving} className="mt-1 w-full">
              {arSaving ? 'Salvando...' : <><Check size={14} /> Criar área</>}
            </Button>
          </div>
        </Modal>
      )}

      {modal === 'addSession' && (
        <Modal title="Registrar Sessão de Estudo" onClose={() => setModal(null)}>
          {areas.length === 0 ? (
            <div className="space-y-3 py-4 text-center">
              <p className="text-sm font-medium text-ink-2">Crie uma área de estudo primeiro.</p>
              <Button variant="solid" onClick={() => setModal('addArea')}>
                <Plus size={14} /> Criar área
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <Field label="Grande área *">
                <select className={inputCls} value={ssArea}
                  onChange={e => { setSsArea(e.target.value); setSsSubArea(''); }}>
                  <option value="">Selecione...</option>
                  {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>

              <Field label="Pequena área">
                <input className={inputCls}
                  list="subarea-datalist"
                  value={ssSubArea}
                  onChange={e => setSsSubArea(e.target.value)}
                  placeholder="Ex: Hematopatologia"
                />
                <datalist id="subarea-datalist">
                  {subAreaSuggestions.map(s => <option key={s} value={s} />)}
                </datalist>
              </Field>

              <Field label="Tópico / Conteúdo *">
                <input className={inputCls} value={ssTopic} onChange={e => setSsTopic(e.target.value)}
                  placeholder="Ex: Biópsia de medula óssea" />
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Duração (min) *">
                  <input className={inputCls} type="number" min={1} value={ssDuration}
                    onChange={e => setSsDuration(e.target.value)} placeholder="60" />
                </Field>
                <Field label="Data">
                  <input className={inputCls} type="date" value={ssDate} onChange={e => setSsDate(e.target.value)} />
                </Field>
              </div>

              <Field label="Observações">
                <textarea className={cx(inputCls, 'resize-none')} rows={2} value={ssNotes}
                  onChange={e => setSsNotes(e.target.value)} placeholder="Opcional..." />
              </Field>

              <Button variant="solid" onClick={handleAddSession} disabled={!ssArea || !ssTopic || !ssDuration || ssSaving} className="w-full">
                {ssSaving ? 'Salvando...' : <><Check size={14} /> Registrar sessão</>}
              </Button>
            </div>
          )}
        </Modal>
      )}

      {modal === 'manageAreas' && (
        <Modal title="Gerenciar Áreas" onClose={() => setModal(null)}>
          <div className="space-y-3">
            {areas.length === 0 ? (
              <Empty>Nenhuma área criada.</Empty>
            ) : (
              <div className="divide-y divide-rule-soft border-y border-rule-soft">
                {areas.map(area => {
                  const stats = areaStats[area.id] ?? { totalMin: 0, sessionCount: 0 };
                  return (
                    <div key={area.id} className="flex items-center gap-3 py-2.5">
                      <AreaSwatch colorKey={area.colorKey} className="h-3 w-3" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-ink">{area.name}</p>
                        <p className="font-mono text-[10px] font-semibold text-ink-2">
                          {stats.sessionCount} sess{stats.sessionCount !== 1 ? 'ões' : 'ão'} · {fmtDuration(stats.totalMin)}
                        </p>
                      </div>
                      <button type="button" onClick={() => handleDeleteArea(area.id)} aria-label={`Apagar área ${area.name}`}
                        className="p-1 text-ink-3 transition-colors hover:text-low">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            <Button onClick={() => setModal('addArea')} className="w-full">
              <Plus size={14} /> Adicionar área
            </Button>
          </div>
        </Modal>
      )}

      {modal === 'sessionDetail' && selectedSession && (() => {
        const area = areas.find(a => a.id === selectedSession.areaId);
        return (
          <Modal title="Detalhes da Sessão" onClose={() => setModal(null)}>
            <div className="space-y-4">
              <div className="inset space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <AreaSwatch colorKey={area?.colorKey ?? 'cyan'} />
                  <span className="label">{area?.name ?? '—'}</span>
                  {selectedSession.subArea && (
                    <span className="text-xs font-medium text-ink-2">· {selectedSession.subArea}</span>
                  )}
                </div>
                {selectedSession.topics && selectedSession.topics.length > 0 ? (
                  <ul className="space-y-1">
                    {selectedSession.topics.map((t, i) => (
                      <li key={i} className="flex items-center gap-2 text-sm">
                        <span className="font-mono text-xs font-semibold text-ink-3">{i + 1}</span>
                        <span className="min-w-0 flex-1 break-words font-medium text-ink">{t.name}</span>
                        <span className="num shrink-0 text-xs text-ink-2">{fmtDuration(t.minutes)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="break-words font-bold text-ink">{selectedSession.topic}</p>
                )}
                <div className="flex items-center gap-4 font-mono text-xs font-semibold text-ink-2">
                  <span className="flex items-center gap-1">
                    <Clock size={11} /> {fmtDuration(selectedSession.durationMinutes)}
                  </span>
                  <span>{new Date(selectedSession.date + 'T12:00:00').toLocaleDateString('pt-BR')}</span>
                </div>
                {selectedSession.notes && (
                  <p className="rule-soft break-words pt-2 text-sm text-ink-2">{selectedSession.notes}</p>
                )}
              </div>
              <Button variant="low" onClick={() => handleDeleteSession(selectedSession.id)} className="w-full">
                <Trash2 size={14} /> Excluir sessão
              </Button>
            </div>
          </Modal>
        );
      })()}

    </div>
  );
}
