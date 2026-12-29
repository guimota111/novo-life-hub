'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useTapToggle } from '@/lib/useTapToggle';
import {
  collection, doc, getDocs, addDoc, updateDoc, deleteDoc, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import {
  Plus, ChevronLeft, ChevronRight, Check, Star, RefreshCw, Trash2, Play, Pencil,
} from 'lucide-react';
import CalendarHeatmap, { HeatmapLegend } from '@/components/CalendarHeatmap';
import { Button, Field, Modal, Seg, StatTile, Empty, Tag, Track, LEVEL_CLASS, cx } from '@/components/ui';
import { PreferencesExportButton } from '@/components/PreferencesExport';
import { MEDIA_CONFIGS, type MediaConfig, type MediaItem, type MediaKind, type MediaStatus } from '@/lib/media';

// Página genérica das coleções de lazer (Filmes, Séries, Jogos). A configuração
// em lib/media.ts diz quais campos, estados e rótulos cada coleção tem.

type ModalType = null | 'add' | 'done' | 'edit';
type TlScale   = 'month' | 'quarter' | 'year' | 'all';
type StatView  = 'week' | 'month' | 'year';

const MONTHS_PT    = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const MONTHS_SHORT = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function parseDate(s: string) { return new Date(s + 'T12:00:00'); }
function fmtShort(s: string) {
  return parseDate(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

function getTimelineRange(scale: TlScale, tlYear: number, tlMonth: number, items: MediaItem[]): { start: Date; end: Date } {
  const now = new Date();
  if (scale === 'month')   return { start: new Date(tlYear, tlMonth, 1), end: new Date(tlYear, tlMonth + 1, 0) };
  if (scale === 'quarter') { const q = Math.floor(tlMonth / 3); return { start: new Date(tlYear, q * 3, 1), end: new Date(tlYear, q * 3 + 3, 0) }; }
  if (scale === 'year')    return { start: new Date(tlYear, 0, 1), end: new Date(tlYear, 11, 31) };
  const dates = items.filter(m => m.doneDate).map(m => parseDate(m.doneDate!));
  const earliest = dates.length ? new Date(Math.min(...dates.map(d => d.getTime()))) : now;
  return { start: earliest, end: now };
}

function periodDates(view: StatView): { start: string; end: string } {
  const now   = new Date();
  const today = todayStr();
  if (view === 'week') {
    const dow = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (dow === 0 ? 6 : dow - 1));
    return { start: `${monday.getFullYear()}-${String(monday.getMonth()+1).padStart(2,'0')}-${String(monday.getDate()).padStart(2,'0')}`, end: today };
  }
  if (view === 'month') return { start: `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`, end: today };
  return { start: `${now.getFullYear()}-01-01`, end: today };
}

// ─── Formulário ───────────────────────────────────────────────────────────────

interface FormState {
  name: string; creator: string; genres: string[]; coverUrl: string; metric: string;
  status: MediaStatus; doneDate: string; startDate: string; rating: string;
  totalSeasons: string; seasonsWatched: string; totalEpisodes: string; platform: string; network: string; notes: string;
}

function emptyForm(cfg: MediaConfig): FormState {
  return {
    name: '', creator: '', genres: [], coverUrl: '', metric: '',
    status: cfg.hasProgress || cfg.platforms ? 'active' : 'done',
    doneDate: todayStr(), startDate: todayStr(), rating: '',
    totalSeasons: '', seasonsWatched: '', totalEpisodes: '', platform: cfg.platforms?.[0] ?? '', network: '', notes: '',
  };
}

function formFromItem(m: MediaItem, cfg: MediaConfig): FormState {
  return {
    name: m.name, creator: m.creator, genres: m.genres, coverUrl: m.coverUrl ?? '', metric: m.metric ? String(m.metric) : '',
    status: m.status, doneDate: m.doneDate ?? todayStr(), startDate: m.startDate ?? todayStr(),
    rating: m.rating != null ? String(m.rating) : '',
    totalSeasons: m.totalSeasons != null ? String(m.totalSeasons) : '',
    seasonsWatched: m.seasonsWatched != null ? String(m.seasonsWatched) : '',
    totalEpisodes: m.totalEpisodes != null ? String(m.totalEpisodes) : '',
    platform: m.platform ?? cfg.platforms?.[0] ?? '', network: m.network ?? '', notes: m.notes ?? '',
  };
}

function itemFromForm(f: FormState, addedDate: string): Omit<MediaItem, 'id'> {
  const n = (s: string) => (s === '' ? undefined : Number(s));
  const finished = f.status === 'done' || f.status === 'dropped';
  return {
    name: f.name.trim(),
    creator: f.creator.trim(),
    genres: f.genres,
    coverUrl: f.coverUrl.trim() || undefined,
    metric: Number(f.metric) || 0,
    status: f.status,
    rating: finished ? n(f.rating) : undefined,
    addedDate,
    startDate: f.status === 'queued' ? undefined : f.startDate || undefined,
    doneDate: finished ? f.doneDate || undefined : undefined,
    totalSeasons: n(f.totalSeasons),
    seasonsWatched: n(f.seasonsWatched),
    totalEpisodes: n(f.totalEpisodes),
    platform: f.platform || undefined,
    network: f.network.trim() || undefined,
    notes: f.notes.trim() || undefined,
  };
}

// ─── Sugestões (criador já usado) ─────────────────────────────────────────────

function CreatorSelect({ value, onChange, options, placeholder }: {
  value: string; onChange: (v: string) => void; options: string[]; placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const filtered = useMemo(() => options.filter(d => d.toLowerCase().includes(value.toLowerCase())), [options, value]);
  return (
    <div className="relative">
      <input className="input" value={value} placeholder={placeholder}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {open && filtered.length > 0 && value && (
        <div className="dialog absolute z-50 mt-1 max-h-48 w-full overflow-y-auto">
          {filtered.map(d => (
            <button key={d} type="button" className="block w-full px-3 py-2 text-left text-sm font-medium hover:bg-ink hover:text-paper"
              onMouseDown={() => { onChange(d); setOpen(false); }}>{d}</button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Busca externa (TMDB) ─────────────────────────────────────────────────────

interface Suggestion { id: number; title: string; originalTitle: string; year: string; posterUrl: string | null }
export interface SearchDetails {
  title: string; creator?: string; director?: string; genres: string[]; coverUrl: string | null;
  durationMinutes?: number | null; totalSeasons?: number | null; totalEpisodes?: number | null; network?: string;
}

function SearchInput({ endpoint, value, onChange, onPick, placeholder }: {
  endpoint: string; value: string; onChange: (v: string) => void; onPick: (d: SearchDetails) => void; placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Suggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState(false);

  useEffect(() => {
    const q = value.trim();
    if (picked || q.length < 2) { setResults([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const res = await fetch(`${endpoint}?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (res.ok) setResults((await res.json()).results ?? []);
      } catch { /* abortado ou offline */ }
      finally { setBusy(false); }
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [value, picked, endpoint]);

  async function pick(s: Suggestion) {
    setOpen(false); setPicked(true); onChange(s.title); setBusy(true);
    try {
      const res = await fetch(`${endpoint}?id=${s.id}`);
      if (res.ok) onPick(await res.json());
    } finally { setBusy(false); }
  }

  return (
    <div className="relative">
      <input className="input pr-8" value={value} placeholder={placeholder}
        onChange={e => { onChange(e.target.value); setPicked(false); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {busy && <RefreshCw size={13} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-ink-3" />}
      {open && results.length > 0 && (
        <div className="dialog absolute z-50 mt-1 max-h-72 w-full overflow-y-auto">
          {results.map(r => (
            <button key={r.id} type="button" className="flex w-full items-center gap-3 border-b border-rule-soft px-3 py-2 text-left last:border-b-0 hover:bg-paper-2"
              onMouseDown={() => pick(r)}>
              {r.posterUrl
                ? <img src={r.posterUrl} alt="" className="h-12 w-8 shrink-0 border border-ink object-cover" />
                : <div className="hatch h-12 w-8 shrink-0 border border-ink" />}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{r.title}{r.year && <span className="font-mono text-xs font-semibold text-ink-3"> ({r.year})</span>}</p>
                {r.originalTitle !== r.title && <p className="truncate text-xs text-ink-2">{r.originalTitle}</p>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function GenreMultiSelect({ options, selected, onChange }: { options: string[]; selected: string[]; onChange: (v: string[]) => void }) {
  const toggle = (g: string) => onChange(selected.includes(g) ? selected.filter(x => x !== g) : [...selected, g]);
  // Gêneros que vieram da busca mas não estão na lista fixa continuam selecionáveis.
  const all = [...options, ...selected.filter(s => !options.includes(s))];
  return (
    <div className="flex flex-wrap gap-1">
      {all.map(g => (
        <button key={g} type="button" onClick={() => toggle(g)}
          className={cx('border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-label transition-colors',
            selected.includes(g) ? 'bg-ink text-paper' : 'bg-paper text-ink-2 hover:text-ink')}>
          {g}
        </button>
      ))}
    </div>
  );
}

function Cover({ item, size = 'md' }: { item: MediaItem; size?: 'sm' | 'md' }) {
  const cls = size === 'sm' ? 'h-10 w-7' : 'h-14 w-10';
  return item.coverUrl
    ? <img src={item.coverUrl} alt="" className={`${cls} shrink-0 border border-ink object-cover`} />
    : <div className={`${cls} flex shrink-0 items-center justify-center border border-ink bg-paper-2 font-mono text-base font-bold text-ink`}>{item.name[0] ?? '?'}</div>;
}

function Rating({ value }: { value?: number }) {
  if (value == null) return null;
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-ink">
      <Star size={11} className="fill-hi text-ink" strokeWidth={2.2} />{value}/10
    </span>
  );
}

// ─── Página ───────────────────────────────────────────────────────────────────

export default function MediaPage({ kind }: { kind: MediaKind }) {
  const cfg = MEDIA_CONFIGS[kind];
  const { user } = useAuth();
  const monthTap = useTapToggle<number>();

  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [modal, setModal] = useState<ModalType>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(() => emptyForm(cfg));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // concluir
  const [dnDate, setDnDate] = useState(todayStr());
  const [dnRating, setDnRating] = useState('');
  const [dnMetric, setDnMetric] = useState('');

  // timeline
  const [tlScale, setTlScale] = useState<TlScale>('month');
  const [tlYear, setTlYear] = useState(new Date().getFullYear());
  const [tlMonth, setTlMonth] = useState(new Date().getMonth());

  // estatísticas
  const [statView, setStatView] = useState<StatView>('month');
  const [listYear, setListYear] = useState(new Date().getFullYear());
  const [showList, setShowList] = useState(false);
  const [showDropped, setShowDropped] = useState(false);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm(f => ({ ...f, [k]: v }));

  const hasStatus = useCallback((s: MediaStatus) => cfg.statuses.some(x => x.value === s), [cfg]);

  // ── carregar ──────────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'users', user.uid, cfg.collection));
      setItems(snap.docs.map(d => cfg.fromDoc(d.id, d.data() as Record<string, unknown>)));
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [user, cfg]);

  useEffect(() => { loadData(); }, [loadData]);

  // ── derivados ─────────────────────────────────────────────────────────────
  const selected = useMemo(() => items.find(m => m.id === selectedId) ?? null, [items, selectedId]);
  const doneItems = useMemo(() => items.filter(m => m.status === 'done'), [items]);
  const creators = useMemo(() => [...new Set(items.map(m => m.creator).filter(Boolean))].sort(), [items]);

  const tlRange = useMemo(() => getTimelineRange(tlScale, tlYear, tlMonth, doneItems), [tlScale, tlYear, tlMonth, doneItems]);

  const byDate = useMemo(() => {
    const map: Record<string, MediaItem[]> = {};
    doneItems.forEach(m => { if (m.doneDate) (map[m.doneDate] ??= []).push(m); });
    return map;
  }, [doneItems]);

  const statPeriod = useMemo(() => periodDates(statView), [statView]);
  const stats = useMemo(() => {
    const inPeriod = doneItems.filter(m => m.doneDate && m.doneDate >= statPeriod.start && m.doneDate <= statPeriod.end);
    const ratings = inPeriod.filter(m => m.rating != null).map(m => m.rating!);
    const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
    const best = inPeriod.reduce<MediaItem | null>((b, m) => (m.rating ?? 0) > (b?.rating ?? -1) ? m : b, null);
    return {
      count: inPeriod.length,
      total: inPeriod.reduce((s, m) => s + m.metric, 0),
      avg: Math.round(avg * 10) / 10,
      best,
    };
  }, [doneItems, statPeriod]);

  const monthly = useMemo(() => Array.from({ length: 12 }, (_, m) => {
    const prefix = `${new Date().getFullYear()}-${String(m+1).padStart(2,'0')}`;
    const inMonth = doneItems.filter(x => x.doneDate?.startsWith(prefix));
    return { month: m, count: inMonth.length, total: inMonth.reduce((s, x) => s + x.metric, 0) };
  }), [doneItems]);
  const monthlyMax = Math.max(...monthly.map(m => m.count), 1);

  const doneInYear = useMemo(
    () => doneItems.filter(m => m.doneDate?.startsWith(String(listYear))).sort((a, b) => (b.doneDate ?? '').localeCompare(a.doneDate ?? '')),
    [doneItems, listYear],
  );

  const now = new Date();
  const tlAtPresent =
    tlScale === 'all' ? true :
    tlScale === 'month' ? tlYear === now.getFullYear() && tlMonth === now.getMonth() :
    tlScale === 'quarter' ? tlYear === now.getFullYear() && Math.floor(tlMonth/3) === Math.floor(now.getMonth()/3) :
    tlYear >= now.getFullYear();

  function tlPrev() {
    if (tlScale === 'month') { if (tlMonth === 0) { setTlMonth(11); setTlYear(y => y - 1); } else setTlMonth(m => m - 1); }
    else if (tlScale === 'quarter') { const q = Math.floor(tlMonth / 3); if (q === 0) { setTlMonth(9); setTlYear(y => y - 1); } else setTlMonth((q - 1) * 3); }
    else if (tlScale === 'year') setTlYear(y => y - 1);
  }
  function tlNext() {
    if (tlAtPresent) return;
    if (tlScale === 'month') { if (tlMonth === 11) { setTlMonth(0); setTlYear(y => y + 1); } else setTlMonth(m => m + 1); }
    else if (tlScale === 'quarter') { const q = Math.floor(tlMonth / 3); if (q === 3) { setTlMonth(0); setTlYear(y => y + 1); } else setTlMonth((q + 1) * 3); }
    else if (tlScale === 'year') setTlYear(y => y + 1);
  }
  const tlLabel =
    tlScale === 'month' ? `${MONTHS_PT[tlMonth]} ${tlYear}` :
    tlScale === 'quarter' ? `T${Math.floor(tlMonth/3)+1} ${tlYear}` :
    tlScale === 'year' ? String(tlYear) : 'Todo o período';

  // ── ações ─────────────────────────────────────────────────────────────────
  const formValid = form.name.trim() !== '' && (!cfg.metric.required || form.metric !== '');

  async function handleAdd() {
    if (!user || !formValid) return;
    setSaving(true);
    try {
      const item = itemFromForm(form, todayStr());
      const ref = await addDoc(collection(db, 'users', user.uid, cfg.collection), { ...cfg.toDoc(item), createdAt: Timestamp.now() });
      setItems(prev => [...prev, { id: ref.id, ...item }]);
      setModal(null);
      setForm(emptyForm(cfg));
    } finally { setSaving(false); }
  }

  async function handleEdit() {
    if (!user || !selectedId || !selected || !formValid) return;
    setSaving(true);
    try {
      const item = itemFromForm(form, selected.addedDate);
      await updateDoc(doc(db, 'users', user.uid, cfg.collection, selectedId), cfg.toDoc(item));
      setItems(prev => prev.map(m => m.id === selectedId ? { id: selectedId, ...item } : m));
      setModal(null);
    } finally { setSaving(false); }
  }

  async function handleDone() {
    if (!user || !selectedId || !selected) return;
    setSaving(true);
    try {
      const item: Omit<MediaItem, 'id'> = {
        ...selected,
        status: 'done',
        doneDate: dnDate,
        rating: dnRating ? Number(dnRating) : undefined,
        metric: dnMetric !== '' ? Number(dnMetric) : selected.metric,
        seasonsWatched: cfg.hasProgress && selected.totalSeasons ? selected.totalSeasons : selected.seasonsWatched,
      };
      await updateDoc(doc(db, 'users', user.uid, cfg.collection, selectedId), cfg.toDoc(item));
      setItems(prev => prev.map(m => m.id === selectedId ? { id: selectedId, ...item } : m));
      setModal(null);
      setDnDate(todayStr()); setDnRating(''); setDnMetric('');
    } finally { setSaving(false); }
  }

  async function handleDelete() {
    if (!user || !selectedId) return;
    await deleteDoc(doc(db, 'users', user.uid, cfg.collection, selectedId));
    setItems(prev => prev.filter(m => m.id !== selectedId));
    setModal(null);
    setConfirmDelete(false);
  }

  /** Começa (fila → em andamento) ou avança o progresso (+1 episódio / +1 hora). */
  async function patch(item: MediaItem, changes: Partial<MediaItem>) {
    if (!user) return;
    const next: Omit<MediaItem, 'id'> = { ...item, ...changes };
    await updateDoc(doc(db, 'users', user.uid, cfg.collection, item.id), cfg.toDoc(next));
    setItems(prev => prev.map(m => m.id === item.id ? { id: item.id, ...next } : m));
  }

  function openEdit(item: MediaItem) {
    setSelectedId(item.id);
    setForm(formFromItem(item, cfg));
    setConfirmDelete(false);
    setModal('edit');
  }
  function openDone(item: MediaItem) {
    setSelectedId(item.id);
    setDnDate(todayStr()); setDnRating(item.rating != null ? String(item.rating) : '');
    setDnMetric(item.metric ? String(item.metric) : '');
    setModal('done');
  }
  function openAdd() {
    setForm(emptyForm(cfg));
    setModal('add');
  }

  function applySearch(d: SearchDetails) {
    setForm(f => ({
      ...f,
      name: d.title || f.name,
      creator: d.creator || d.director || f.creator,
      genres: d.genres?.length ? d.genres : f.genres,
      coverUrl: d.coverUrl || f.coverUrl,
      metric: d.durationMinutes ? String(d.durationMinutes) : f.metric,
      totalSeasons: d.totalSeasons ? String(d.totalSeasons) : f.totalSeasons,
      totalEpisodes: d.totalEpisodes ? String(d.totalEpisodes) : f.totalEpisodes,
      network: d.network || f.network,
    }));
  }

  // ── carregando ────────────────────────────────────────────────────────────
  if (loading) {
    return <div className="label-muted flex h-48 items-center justify-center">Carregando…</div>;
  }

  const queued = items.filter(m => m.status === 'queued');
  const active = items.filter(m => m.status === 'active');
  const dropped = items.filter(m => m.status === 'dropped');
  const finishedLike = (s: MediaStatus) => s === 'done' || s === 'dropped';

  const progressOf = (m: MediaItem) => {
    if (cfg.hasProgress && m.totalEpisodes) return Math.min(100, (m.metric / m.totalEpisodes) * 100);
    if (cfg.hasProgress && m.totalSeasons && m.seasonsWatched != null) return Math.min(100, (m.seasonsWatched / m.totalSeasons) * 100);
    return null;
  };

  const renderRow = (m: MediaItem, kind: 'queued' | 'active' | 'dropped') => {
    const pct = progressOf(m);
    return (
      <div key={m.id} className="flex items-center gap-3 py-3">
        <Cover item={m} />
        <div className="min-w-0 flex-1">
          <button onClick={() => openEdit(m)} className="block max-w-full truncate text-left text-sm font-bold text-ink hover:underline underline-offset-4">{m.name}</button>
          <p className="truncate text-xs font-medium text-ink-2">
            {m.creator}{m.platform && ` · ${m.platform}`}{m.network && ` · ${m.network}`}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            {cfg.kind === 'movies' && m.metric > 0 && <span className="font-mono text-[10px] font-semibold text-ink-3">{cfg.metric.format(m.metric)}</span>}
            {cfg.hasProgress && (
              <span className="font-mono text-[10px] font-semibold text-ink-3">
                {m.seasonsWatched != null && m.totalSeasons ? `T${m.seasonsWatched}/${m.totalSeasons} · ` : m.totalSeasons ? `${m.totalSeasons} temp. · ` : ''}
                {m.metric} ep{m.totalEpisodes ? `/${m.totalEpisodes}` : ''}
              </span>
            )}
            {cfg.platforms && m.metric > 0 && <span className="font-mono text-[10px] font-semibold text-ink-3">{cfg.metric.format(m.metric)}</span>}
            {m.genres.slice(0, 2).map(g => <Tag key={g}>{g}</Tag>)}
            {kind === 'dropped' && <Rating value={m.rating} />}
          </div>
          {kind === 'active' && pct != null && <Track pct={pct} state="part" className="mt-2 h-2 max-w-xs" />}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center">
          {kind === 'queued' && hasStatus('active') && (
            <Button size="sm" onClick={() => patch(m, { status: 'active', startDate: todayStr() })}><Play size={12} /> Começar</Button>
          )}
          {kind === 'active' && cfg.hasProgress && (
            <Button size="sm" onClick={() => patch(m, { metric: m.metric + 1 })}>+1 ep</Button>
          )}
          {kind === 'active' && cfg.platforms && (
            <Button size="sm" onClick={() => patch(m, { metric: Math.round((m.metric + 1) * 10) / 10 })}>+1h</Button>
          )}
          {kind !== 'dropped' && <Button size="sm" variant="done" onClick={() => openDone(m)} aria-label={cfg.doneAction}><Check size={12} /><span className="hidden min-[400px]:inline">{cfg.doneAction}</span></Button>}
          {kind === 'dropped' && <Button size="sm" onClick={() => openEdit(m)}><Pencil size={12} /> Editar</Button>}
        </div>
      </div>
    );
  };

  const wideTimeline = tlScale === 'year' || tlScale === 'all';

  const statusOptions = cfg.statuses.map(s => ({ value: s.value, label: s.label }));

  const formFields = (
    <div className="space-y-4">
      <Field label={`Nome ${cfg.article === 'a' ? 'da' : 'do'} ${cfg.singular} *`}>
        {cfg.search && modal === 'add'
          ? <SearchInput endpoint={cfg.search.endpoint} value={form.name} onChange={v => set('name', v)} onPick={applySearch} placeholder={cfg.search.placeholder} />
          : <input className="input" value={form.name} onChange={e => set('name', e.target.value)} placeholder={cfg.namePlaceholder} />}
      </Field>
      {form.coverUrl && <img src={form.coverUrl} alt="" className="mx-auto h-40 border-2 border-ink object-cover" />}
      <Field label={cfg.creatorLabel}>
        <CreatorSelect value={form.creator} onChange={v => set('creator', v)} options={creators} placeholder={cfg.creatorPlaceholder} />
      </Field>
      <Field label="Gêneros">
        <GenreMultiSelect options={cfg.genres} selected={form.genres} onChange={v => set('genres', v)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Status">
          <select className="input" value={form.status} onChange={e => set('status', e.target.value as MediaStatus)}>
            {statusOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </Field>
        {cfg.platforms ? (
          <Field label="Plataforma">
            <select className="input" value={form.platform} onChange={e => set('platform', e.target.value)}>
              {cfg.platforms.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
        ) : (
          <Field label={`${cfg.metric.label}${cfg.metric.required ? ' *' : ''}`}>
            <input className="input" type="number" min={0} step={cfg.metric.unit === 'h' ? 0.5 : 1} value={form.metric} onChange={e => set('metric', e.target.value)} placeholder={cfg.metric.placeholder} />
          </Field>
        )}
      </div>
      {cfg.platforms && (
        <Field label={cfg.metric.label}>
          <input className="input" type="number" min={0} step={0.5} value={form.metric} onChange={e => set('metric', e.target.value)} placeholder={cfg.metric.placeholder} />
        </Field>
      )}
      {cfg.hasProgress && (
        <div className="grid grid-cols-3 gap-3">
          <Field label="Temporadas">
            <input className="input" type="number" min={0} value={form.totalSeasons} onChange={e => set('totalSeasons', e.target.value)} placeholder="5" />
          </Field>
          <Field label="Temp. vistas">
            <input className="input" type="number" min={0} value={form.seasonsWatched} onChange={e => set('seasonsWatched', e.target.value)} placeholder="2" />
          </Field>
          <Field label="Total de ep.">
            <input className="input" type="number" min={0} value={form.totalEpisodes} onChange={e => set('totalEpisodes', e.target.value)} placeholder="62" />
          </Field>
        </div>
      )}
      {cfg.hasProgress && (
        <Field label="Onde assiste (opcional)">
          <input className="input" value={form.network} onChange={e => set('network', e.target.value)} placeholder="Netflix, HBO Max…" />
        </Field>
      )}
      {form.status !== 'queued' && cfg.kind !== 'movies' && (
        <Field label="Começou em">
          <input className="input" type="date" value={form.startDate} onChange={e => set('startDate', e.target.value)} />
        </Field>
      )}
      {finishedLike(form.status) && (
        <div className="grid grid-cols-2 gap-3">
          <Field label={form.status === 'dropped' ? 'Abandonou em' : cfg.doneDateLabel}>
            <input className="input" type="date" value={form.doneDate} onChange={e => set('doneDate', e.target.value)} />
          </Field>
          <Field label="Nota (0–10)">
            <input className="input" type="number" min={0} max={10} step={0.5} value={form.rating} onChange={e => set('rating', e.target.value)} placeholder="8.5" />
          </Field>
        </div>
      )}
      <Field label="Observações (opcional)" hint="Entra no arquivo de preferências para a IA.">
        <textarea className="input min-h-[64px]" value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="O que gostou ou não gostou…" />
      </Field>
      <Field label="URL da capa (opcional)">
        <input className="input" value={form.coverUrl} onChange={e => set('coverUrl', e.target.value)} placeholder="https://..." />
      </Field>
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-5">

      {/* Ações */}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="solid" onClick={openAdd}><Plus size={14} /> Adicionar {cfg.singular}</Button>
        <PreferencesExportButton kind={cfg.kind} />
        <Button className="ml-auto" size="sm" onClick={loadData} title="Atualizar"><RefreshCw size={12} /> Atualizar</Button>
      </div>

      {/* Tela larga: listas lado a lado; sozinha, a lista ocupa a linha toda */}
      {(active.length > 0 || queued.length > 0) && (
      <div className="grid items-start gap-4 sm:gap-5 2xl:grid-cols-2 2xl:[&>:only-child]:col-span-2">
      {/* Em andamento */}
      {active.length > 0 && (
        <div className="panel">
          <div className="panel-title"><span>{cfg.statuses.find(s => s.value === 'active')?.listTitle}</span><span className="label-muted">{active.length}</span></div>
          <div className="divide-y divide-rule-soft">{active.map(m => renderRow(m, 'active'))}</div>
        </div>
      )}

      {/* Fila */}
      {queued.length > 0 && (
        <div className="panel">
          <div className="panel-title"><span>{cfg.statuses.find(s => s.value === 'queued')?.listTitle}</span><span className="label-muted">{queued.length}</span></div>
          <div className="divide-y divide-rule-soft">{queued.map(m => renderRow(m, 'queued'))}</div>
        </div>
      )}

      </div>
      )}

      {items.length === 0 && (
        <Empty>{cfg.none} {cfg.singular} ainda. Adicione {cfg.article === 'a' ? 'a primeira' : 'o primeiro'}.</Empty>
      )}

      {/* Tela larga: o ano precisa da linha toda; mês e trimestre dividem com as estatísticas */}
      <div className="grid items-start gap-4 sm:gap-5 2xl:grid-cols-2">
      {/* Linha do tempo */}
      <div className={cx('panel min-w-0', wideTimeline && '2xl:col-span-2')}>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Seg value={tlScale} onChange={setTlScale} options={[
            { value: 'month', label: 'Mês' }, { value: 'quarter', label: 'Trim.' }, { value: 'year', label: 'Ano' }, { value: 'all', label: 'Tudo' },
          ]} />
          <div className="ml-auto flex items-center gap-2">
            {tlScale !== 'all' && <Button size="icon" onClick={tlPrev} aria-label="Anterior"><ChevronLeft size={15} /></Button>}
            <span className="min-w-[120px] text-center font-mono text-xs font-bold uppercase tracking-label text-ink">{tlLabel}</span>
            {tlScale !== 'all' && <Button size="icon" onClick={tlNext} disabled={tlAtPresent} aria-label="Próximo"><ChevronRight size={15} /></Button>}
          </div>
        </div>

        {!Object.keys(byDate).some(k => { const d = parseDate(k); return d >= tlRange.start && d <= tlRange.end; }) ? (
          <Empty>{cfg.none} {cfg.singular} {cfg.doneAdj} neste período.</Empty>
        ) : (
          <>
            <CalendarHeatmap
              start={tlRange.start}
              end={tlRange.end}
              today={todayStr()}
              getCell={key => {
                const list = byDate[key];
                if (!list || list.length === 0) return null;
                const lv = Math.min(list.length, 4);
                return {
                  colorClass: LEVEL_CLASS[lv],
                  tooltip: (
                    <div>
                      <p className="whitespace-nowrap text-center font-mono text-[10px] font-bold uppercase tracking-label text-ink">
                        {fmtShort(key)} · {list.length} {list.length === 1 ? cfg.singular : cfg.plural}
                      </p>
                      <div className="mt-1 space-y-0.5">
                        {list.map(m => (
                          <button key={m.id} onClick={() => openEdit(m)} className="block w-full max-w-[160px] truncate text-left text-[11px] font-semibold text-ink hover:underline">{m.name}</button>
                        ))}
                      </div>
                    </div>
                  ),
                };
              }}
            />
            <HeatmapLegend className="mt-4 border-t border-rule-soft pt-3" />
          </>
        )}
      </div>

      {/* Estatísticas */}
      <div className="panel">
        <div className="panel-title"><span>Estatísticas</span></div>
        <Seg grow className="mb-4" value={statView} onChange={setStatView} options={[
          { value: 'week', label: 'Semana' }, { value: 'month', label: 'Mês' }, { value: 'year', label: 'Ano' },
        ]} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3 2xl:grid-cols-2 3xl:grid-cols-4">
          <StatTile label={`${cfg.plural} ${cfg.doneAdjPlural}`} value={stats.count} />
          <StatTile label={cfg.metric.totalLabel} value={cfg.metric.format(stats.total)} />
          <StatTile label="Nota média" value={stats.avg > 0 ? `${stats.avg}/10` : '–'} />
          <StatTile label="Melhor nota" value={stats.best?.name ?? '–'} sub={stats.best?.rating != null ? `${stats.best.rating}/10` : undefined} />
        </div>

        <div className="mt-5 border-t border-rule-soft pt-4">
          <p className="label-muted mb-3">{cfg.plural} por mês · {new Date().getFullYear()}</p>
          <div ref={monthTap.ref} className="flex items-end gap-px border-b-2 border-ink" style={{ height: 80 }}>
            {monthly.map(({ month, count, total }) => {
              const h = count > 0 ? Math.max(count / monthlyMax * 80, 3) : 0;
              const isCur = month === new Date().getMonth();
              return (
                <div key={month} className="group/mb relative flex flex-1 items-end" style={{ height: 80 }} onClick={() => monthTap.toggle(month)}>
                  {count > 0 && (
                    <div className={cx('pointer-events-none absolute bottom-full z-10 mb-1',
                      monthTap.active === month ? 'block' : 'hidden group-hover/mb:block',
                      month < 2 ? 'left-0' : month > 9 ? 'right-0' : 'left-1/2 -translate-x-1/2')}>
                      <div className="dialog whitespace-nowrap px-2 py-1 font-mono text-[10px] font-semibold shadow-hard-sm">
                        {count} {count > 1 ? cfg.plural : cfg.singular} · {cfg.metric.format(total)}
                      </div>
                    </div>
                  )}
                  <div className={cx('w-full', count > 0 ? (isCur ? 'bar-hi' : 'bar-ink') : '')} style={{ height: h }} />
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex gap-px">
            {monthly.map(({ month }) => (
              <div key={month} className={cx('flex-1 text-center font-mono text-[9px] font-semibold uppercase', month === new Date().getMonth() ? 'text-ink' : 'text-ink-3')}>
                {MONTHS_SHORT[month]}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Concluídos por ano */}
      <div className={cx('panel min-w-0', !wideTimeline && '2xl:col-span-2')}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button size="icon" onClick={() => setListYear(y => y - 1)} aria-label="Ano anterior"><ChevronLeft size={14} /></Button>
            <span className="font-mono text-sm font-bold text-ink">{listYear}</span>
            <Button size="icon" onClick={() => setListYear(y => y + 1)} disabled={listYear >= new Date().getFullYear()} aria-label="Próximo ano"><ChevronRight size={14} /></Button>
          </div>
          <div className="flex items-center gap-3">
            <span className="label"><span className="num text-base">{doneInYear.length}</span> {cfg.plural} {cfg.doneAdjPlural}</span>
            {doneInYear.length > 0 && (
              <Button size="sm" onClick={() => setShowList(v => !v)}>{showList ? 'Ocultar' : 'Ver lista'}</Button>
            )}
          </div>
        </div>

        {showList && doneInYear.length > 0 && (
          <div className="divide-y divide-rule-soft border-t-2 border-ink">
            {doneInYear.map(m => (
              <button key={m.id} onClick={() => openEdit(m)} className="flex w-full items-center gap-3 py-2 text-left hover:bg-paper-2">
                <Cover item={m} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{m.name}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-xs text-ink-2">{m.creator}{m.platform && ` · ${m.platform}`}</p>
                    {m.genres.slice(0, 2).map(g => <Tag key={g}>{g}</Tag>)}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                  {m.metric > 0 && <span className="font-mono text-[10px] font-semibold text-ink-3">{cfg.metric.format(m.metric)}</span>}
                  <Rating value={m.rating} />
                  {m.doneDate && <span className="font-mono text-[10px] font-semibold text-ink-3">{fmtShort(m.doneDate)}</span>}
                </div>
              </button>
            ))}
          </div>
        )}

        {doneInYear.length === 0 && (
          <p className="label-muted py-2 text-center">{cfg.none} {cfg.singular} {cfg.doneAdj} em {listYear}.</p>
        )}
      </div>

      </div>

      {/* Abandonados */}
      {dropped.length > 0 && (
        <div className="panel-soft">
          <button onClick={() => setShowDropped(v => !v)} className="panel-title w-full">
            <span>{cfg.statuses.find(s => s.value === 'dropped')?.listTitle}</span>
            <span className="label-muted">{dropped.length} · {showDropped ? 'ocultar' : 'ver'}</span>
          </button>
          {showDropped && <div className="divide-y divide-rule-soft">{dropped.map(m => renderRow(m, 'dropped'))}</div>}
        </div>
      )}

      {/* ── Modais ── */}

      {modal === 'add' && (
        <Modal title={`Adicionar ${cfg.singular}`} onClose={() => setModal(null)}>
          {formFields}
          <Button variant="solid" className="mt-4 w-full" onClick={handleAdd} disabled={!formValid || saving}>
            {saving ? 'Salvando…' : <><Check size={14} /> Salvar {cfg.singular}</>}
          </Button>
        </Modal>
      )}

      {modal === 'done' && selected && (
        <Modal title={cfg.doneAction} eyebrow={selected.name} onClose={() => setModal(null)}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nota (0–10)">
                <input className="input" type="number" min={0} max={10} step={0.5} value={dnRating} onChange={e => setDnRating(e.target.value)} placeholder="8.5" />
              </Field>
              <Field label={cfg.doneDateLabel}>
                <input className="input" type="date" value={dnDate} onChange={e => setDnDate(e.target.value)} />
              </Field>
            </div>
            {cfg.kind !== 'movies' && (
              <Field label={cfg.metric.label}>
                <input className="input" type="number" min={0} step={cfg.metric.unit === 'h' ? 0.5 : 1} value={dnMetric} onChange={e => setDnMetric(e.target.value)} placeholder={cfg.metric.placeholder} />
              </Field>
            )}
            <Button variant="done" className="w-full" onClick={handleDone} disabled={saving}>
              {saving ? 'Salvando…' : <><Check size={14} /> {cfg.doneAction}</>}
            </Button>
          </div>
        </Modal>
      )}

      {modal === 'edit' && selected && (
        <Modal title={`Editar ${cfg.singular}`} onClose={() => setModal(null)}>
          {formFields}
          <div className="mt-4 flex gap-2">
            <Button variant="solid" className="flex-1" onClick={handleEdit} disabled={!formValid || saving}>
              {saving ? 'Salvando…' : <><Check size={14} /> Salvar alterações</>}
            </Button>
            {confirmDelete ? (
              <Button variant="low" onClick={handleDelete}><Trash2 size={13} /> Confirmar</Button>
            ) : (
              <Button variant="low" onClick={() => setConfirmDelete(true)} aria-label="Apagar"><Trash2 size={13} /></Button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
