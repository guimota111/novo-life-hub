'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useTapToggle } from '@/lib/useTapToggle';
import {
  collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, setDoc, increment, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import {
  Plus, ChevronLeft, ChevronRight, Check, Star, BookOpen,
  RefreshCw, Trash2, History,
} from 'lucide-react';
import {
  Panel, PanelTitle, Seg, Track, StatTile, Field, inputCls, Modal, Button, Empty, Tag, cx,
} from '@/components/ui';
import { PreferencesExportButton } from '@/components/PreferencesExport';

// ─── types ────────────────────────────────────────────────────────────────────

interface Book {
  id: string;
  name: string;
  author: string;
  genres: string[];
  coverUrl?: string;
  totalPages: number;
  startDate: string;       // YYYY-MM-DD
  finishDate?: string;
  rating?: number;         // 0–10
  status: 'reading' | 'finished';
}

interface ReadingSession {
  id: string;
  bookId: string;
  date: string;            // YYYY-MM-DD
  pagesRead: number;
}

type ModalType = null | 'addBook' | 'addSession' | 'finishBook' | 'editBook';
type TlScale   = 'month' | 'quarter' | 'year' | 'all';
type StatView  = 'week' | 'month' | 'year';
type SessionInput = 'pages' | 'current';

// ─── constants ────────────────────────────────────────────────────────────────

const BOOK_GENRES = [
  'Ficção', 'Romance', 'Fantasia', 'Ficção Científica', 'Terror', 'Mistério',
  'Thriller', 'Aventura', 'Histórico', 'Biografia', 'Autoajuda', 'Negócios',
  'Ciência', 'Filosofia', 'Poesia', 'Conto', 'Clássico', 'Infantil', 'Mangá', 'HQ',
];

const MONTHS_PT    = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const MONTHS_SHORT = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

// ─── helpers ──────────────────────────────────────────────────────────────────

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function parseDate(s: string) { return new Date(s + 'T12:00:00'); }
function daysBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}
function addDays(d: Date, n: number) {
  const r = new Date(d); r.setDate(r.getDate() + n); return r;
}

function getTimelineRange(scale: TlScale, tlYear: number, tlMonth: number, allBooks: Book[]): { start: Date; end: Date } {
  const now = new Date();
  if (scale === 'month') {
    return { start: new Date(tlYear, tlMonth, 1), end: new Date(tlYear, tlMonth + 1, 0) };
  }
  if (scale === 'quarter') {
    const q = Math.floor(tlMonth / 3);
    return { start: new Date(tlYear, q * 3, 1), end: new Date(tlYear, q * 3 + 3, 0) };
  }
  if (scale === 'year') {
    return { start: new Date(tlYear, 0, 1), end: new Date(tlYear, 11, 31) };
  }
  const starts = allBooks.map(b => parseDate(b.startDate));
  const earliest = starts.length ? new Date(Math.min(...starts.map(d => d.getTime()))) : now;
  return { start: earliest, end: now };
}

function getXTicks(start: Date, end: Date, scale: TlScale): { label: string; pct: number }[] {
  const total = daysBetween(start, end) || 1;
  const ticks: { label: string; pct: number }[] = [];

  if (scale === 'month') {
    for (let d = new Date(start); d <= end; d = addDays(d, 5)) {
      ticks.push({ label: String(d.getDate()), pct: daysBetween(start, d) / total * 100 });
    }
  } else if (scale === 'quarter') {
    let cur = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cur <= end) {
      ticks.push({ label: MONTHS_SHORT[cur.getMonth()], pct: daysBetween(start, cur) / total * 100 });
      cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
    }
  } else if (scale === 'year') {
    for (let m = 0; m < 12; m++) {
      const d = new Date(start.getFullYear(), m, 1);
      if (d >= start && d <= end)
        ticks.push({ label: MONTHS_SHORT[m], pct: daysBetween(start, d) / total * 100 });
    }
  } else {
    let cur = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cur <= end) {
      ticks.push({
        label: `${MONTHS_SHORT[cur.getMonth()]} ${String(cur.getFullYear()).slice(2)}`,
        pct: daysBetween(start, cur) / total * 100,
      });
      cur = new Date(cur.getFullYear(), cur.getMonth() + 3, 1);
    }
  }
  return ticks.filter(t => t.pct >= 0 && t.pct <= 100);
}

function periodDates(view: StatView): { start: string; end: string } {
  const now   = new Date();
  const today = todayStr();
  if (view === 'week') {
    const dow = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (dow === 0 ? 6 : dow - 1));
    const start = `${monday.getFullYear()}-${String(monday.getMonth()+1).padStart(2,'0')}-${String(monday.getDate()).padStart(2,'0')}`;
    return { start, end: today };
  }
  if (view === 'month') {
    return {
      start: `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`,
      end: today,
    };
  }
  return { start: `${now.getFullYear()}-01-01`, end: today };
}

// ─── AuthorSelect ─────────────────────────────────────────────────────────────

function AuthorSelect({ value, onChange, authors }: {
  value: string;
  onChange: (v: string) => void;
  authors: string[];
}) {
  const [open, setOpen] = useState(false);

  const filtered = useMemo(
    () => authors.filter(a => a.toLowerCase().includes(value.toLowerCase())),
    [authors, value]
  );

  return (
    <div className="relative">
      <input
        className={inputCls}
        value={value}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Ex: J.R.R. Tolkien"
      />
      {open && filtered.length > 0 && (
        <div className="dialog absolute z-50 mt-1 w-full py-1">
          {filtered.map(a => (
            <button key={a} type="button"
              className="w-full px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-paper-2"
              onMouseDown={() => { onChange(a); setOpen(false); }}>
              {a}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── BookSearchInput ──────────────────────────────────────────────────────────
// Campo de nome que sugere edições do Google Books; ao escolher, preenche os demais campos.

interface BookSuggestion { id: string; title: string; authors: string; publisher: string; year: string; pageCount: number | null; thumbUrl: string | null }
interface BookDetails { title: string; author: string; genres: string[]; totalPages: number | null; coverUrl: string | null }

function BookSearchInput({ value, onChange, onPick }: {
  value: string;
  onChange: (v: string) => void;
  onPick: (d: BookDetails) => void;
}) {
  const [open,        setOpen]        = useState(false);
  const [results,     setResults]     = useState<BookSuggestion[]>([]);
  const [searching,   setSearching]   = useState(false);
  const [loadingPick, setLoadingPick] = useState(false);
  const [picked,      setPicked]      = useState(false);

  useEffect(() => {
    const q = value.trim();
    if (picked || q.length < 2) { setResults([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/books/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (res.ok) setResults((await res.json()).results ?? []);
      } catch { /* abortado ou offline */ }
      finally { setSearching(false); }
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [value, picked]);

  async function pick(s: BookSuggestion) {
    setOpen(false);
    setPicked(true);
    onChange(s.title);
    setLoadingPick(true);
    try {
      const res = await fetch(`/api/books/search?id=${encodeURIComponent(s.id)}`);
      // A busca já traz páginas e capa; usa como reserva se o detalhe vier sem.
      const d: BookDetails = res.ok
        ? await res.json()
        : { title: s.title, author: s.authors, genres: [], totalPages: null, coverUrl: null };
      onPick({ ...d, totalPages: d.totalPages ?? s.pageCount, coverUrl: d.coverUrl ?? s.thumbUrl });
    } finally { setLoadingPick(false); }
  }

  return (
    <div className="relative">
      <input
        className={inputCls}
        value={value}
        onChange={e => { onChange(e.target.value); setPicked(false); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Digite para buscar. Ex: O Hobbit"
      />
      {(searching || loadingPick) && (
        <RefreshCw size={13} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-ink-3" />
      )}
      {open && results.length > 0 && (
        <div className="dialog absolute z-50 mt-1 max-h-72 w-full overflow-y-auto py-1">
          {results.map(r => (
            <button key={r.id} type="button"
              className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-paper-2"
              onMouseDown={() => pick(r)}>
              {r.thumbUrl
                ? <img src={r.thumbUrl} alt="" className="h-12 w-8 shrink-0 border border-ink object-cover" />
                : <div className="hatch h-12 w-8 shrink-0 border border-ink" />}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{r.title}</p>
                <p className="truncate text-xs text-ink-2">
                  {[r.authors, r.publisher, r.year].filter(Boolean).join(' · ')}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── BookGenreMultiSelect ─────────────────────────────────────────────────────

function BookGenreMultiSelect({ selected, onChange }: {
  selected: string[];
  onChange: (v: string[]) => void;
}) {
  function toggle(genre: string) {
    onChange(selected.includes(genre)
      ? selected.filter(g => g !== genre)
      : [...selected, genre]
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {BOOK_GENRES.map(genre => (
        <button key={genre} type="button"
          onClick={() => toggle(genre)}
          className={cx('px-2 py-1', selected.includes(genre) ? 'tag-solid' : 'tag text-ink-2 hover:bg-paper-2 hover:text-ink')}>
          {genre}
        </button>
      ))}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function LeituraPage() {
  const { user } = useAuth();
  const monthTap = useTapToggle<number>();

  const [books,    setBooks]    = useState<Book[]>([]);
  const [sessions, setSessions] = useState<ReadingSession[]>([]);
  const [loading,  setLoading]  = useState(true);

  // modal
  const [modal,          setModal]          = useState<ModalType>(null);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);

  // timeline
  const [tlScale,  setTlScale]  = useState<TlScale>('month');
  const [tlYear,   setTlYear]   = useState(new Date().getFullYear());
  const [tlMonth,  setTlMonth]  = useState(new Date().getMonth());

  // stats
  const [statView,         setStatView]         = useState<StatView>('month');
  const [showFinishedYear, setShowFinishedYear] = useState(new Date().getFullYear());
  const [showBookList,     setShowBookList]     = useState(false);

  // sessions panel
  const [showSessions,   setShowSessions]   = useState(false);
  const [ssFilter,       setSsFilter]       = useState('all');
  const [ssLimit,        setSsLimit]        = useState(20);
  const [ssConfirmDel,   setSsConfirmDel]   = useState<string | null>(null);
  const [ssDeleting,     setSsDeleting]     = useState<string | null>(null);

  // ── add book form ──
  const [bkName,   setBkName]   = useState('');
  const [bkAuthor, setBkAuthor] = useState('');
  const [bkGenres, setBkGenres] = useState<string[]>([]);
  const [bkCover,  setBkCover]  = useState('');
  const [bkPages,  setBkPages]  = useState('');
  const [bkStart,  setBkStart]  = useState(todayStr());
  const [bkSaving, setBkSaving] = useState(false);

  // ── add session form ──
  const [ssBook,    setSsBook]    = useState('');
  const [ssPages,   setSsPages]   = useState('');
  const [ssMode,    setSsMode]    = useState<SessionInput>('pages');
  const [ssCurrent, setSsCurrent] = useState('');
  const [ssDate,    setSsDate]    = useState(todayStr());
  const [ssSaving,  setSsSaving]  = useState(false);

  // ── finish book form ──
  const [fnRating,  setFnRating]  = useState('');
  const [fnDate,    setFnDate]    = useState(todayStr());
  const [fnPages,   setFnPages]   = useState('');
  const [fnLogRest, setFnLogRest] = useState(true);
  const [fnSaving,  setFnSaving]  = useState(false);

  // ── edit book form ──
  const [editName,   setEditName]   = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editGenres, setEditGenres] = useState<string[]>([]);
  const [editCover,  setEditCover]  = useState('');
  const [editPages,  setEditPages]  = useState('');
  const [editStart,  setEditStart]  = useState('');
  const [editStatus, setEditStatus] = useState<'reading' | 'finished'>('reading');
  const [editFinish, setEditFinish] = useState('');
  const [editRating, setEditRating] = useState('');
  const [editLogRest, setEditLogRest] = useState(true);
  const [editSaving, setEditSaving] = useState(false);

  // ── load ──────────────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [bSnap, sSnap] = await Promise.all([
        getDocs(collection(db, 'users', user.uid, 'books')),
        getDocs(collection(db, 'users', user.uid, 'reading_sessions')),
      ]);
      setBooks(bSnap.docs.map(d => {
        const data = d.data();
        return { id: d.id, ...data, genres: data.genres ?? [] } as Book;
      }));
      setSessions(sSnap.docs.map(d => ({ id: d.id, ...d.data() } as ReadingSession)));
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  // ── derived ───────────────────────────────────────────────────────────────
  const pagesByDate = useMemo(() => {
    const map: Record<string, number> = {};
    sessions.forEach(s => { map[s.date] = (map[s.date] ?? 0) + s.pagesRead; });
    return map;
  }, [sessions]);

  const pagesByBook = useMemo(() => {
    const map: Record<string, number> = {};
    sessions.forEach(s => { map[s.bookId] = (map[s.bookId] ?? 0) + s.pagesRead; });
    return map;
  }, [sessions]);

  const selectedBook = useMemo(
    () => books.find(b => b.id === selectedBookId) ?? null,
    [books, selectedBookId]
  );

  // páginas já registradas do livro escolhido no modal de sessão
  const ssBookRead = pagesByBook[ssBook] ?? 0;
  const ssBookTotal = books.find(b => b.id === ssBook)?.totalPages ?? 0;

  // quantas páginas a sessão vai registrar, conforme o modo de entrada
  const ssComputedPages = useMemo(() => {
    if (ssMode === 'pages') return ssPages === '' ? null : Number(ssPages);
    if (ssCurrent === '') return null;
    return Number(ssCurrent) - ssBookRead;
  }, [ssMode, ssPages, ssCurrent, ssBookRead]);

  const ssValid = ssComputedPages != null && Number.isFinite(ssComputedPages) && ssComputedPages > 0;

  // páginas que faltariam ao finalizar pelo modal de edição (usa o total digitado no form)
  const editRemaining = useMemo(() => {
    if (!selectedBook) return 0;
    return Math.max(0, Number(editPages || 0) - (pagesByBook[selectedBook.id] ?? 0));
  }, [selectedBook, editPages, pagesByBook]);

  // só oferece registrar quando o livro está saindo de "lendo" para "finalizado"
  const editFinishing = selectedBook?.status === 'reading' && editStatus === 'finished';

  // páginas que faltam para terminar o livro selecionado
  const fnRemaining = useMemo(() => {
    if (!selectedBook) return 0;
    return Math.max(0, selectedBook.totalPages - (pagesByBook[selectedBook.id] ?? 0));
  }, [selectedBook, pagesByBook]);

  const bookById = useMemo(() => {
    const map: Record<string, Book> = {};
    books.forEach(b => { map[b.id] = b; });
    return map;
  }, [books]);

  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => b.date.localeCompare(a.date)),
    [sessions]
  );

  const filteredSessions = useMemo(
    () => ssFilter === 'all' ? sortedSessions : sortedSessions.filter(s => s.bookId === ssFilter),
    [sortedSessions, ssFilter]
  );

  const filteredSessionPages = useMemo(
    () => filteredSessions.reduce((s, x) => s + x.pagesRead, 0),
    [filteredSessions]
  );

  const authorList = useMemo(
    () => [...new Set(books.map(b => b.author).filter(Boolean))].sort(),
    [books]
  );

  // timeline
  const tlRange = useMemo(
    () => getTimelineRange(tlScale, tlYear, tlMonth, books),
    [tlScale, tlYear, tlMonth, books]
  );
  const tlDays  = useMemo(() => Math.max(daysBetween(tlRange.start, tlRange.end), 1), [tlRange]);
  const tlTicks = useMemo(() => getXTicks(tlRange.start, tlRange.end, tlScale), [tlRange, tlScale]);

  const booksInTimeline = useMemo(() => {
    const today = parseDate(todayStr());
    return books
      .map(book => {
        const bStart   = parseDate(book.startDate);
        const bEnd     = book.finishDate ? parseDate(book.finishDate) : today;
        const visStart = bStart < tlRange.start ? tlRange.start : bStart;
        const visEnd   = bEnd   > tlRange.end   ? tlRange.end   : bEnd;
        if (visEnd < visStart) return null;
        const leftPct  = daysBetween(tlRange.start, visStart) / tlDays * 100;
        const widthPct = Math.max(daysBetween(visStart, visEnd) / tlDays * 100, 0.5);
        return { book, leftPct, widthPct };
      })
      .filter(Boolean) as { book: Book; leftPct: number; widthPct: number }[];
  }, [books, tlRange, tlDays]);

  // stats
  const statPeriod = useMemo(() => periodDates(statView), [statView]);

  const statPages = useMemo(() => {
    const entries = Object.entries(pagesByDate).filter(
      ([d]) => d >= statPeriod.start && d <= statPeriod.end
    );
    const total    = entries.reduce((s, [, p]) => s + p, 0);
    const days     = entries.length;
    const best     = entries.reduce((m, [, p]) => Math.max(m, p), 0);
    const bestDate = entries.find(([, p]) => p === best)?.[0] ?? '';
    return { total, days, avg: days > 0 ? Math.round(total / days) : 0, best, bestDate };
  }, [pagesByDate, statPeriod]);

  const monthlyPages = useMemo(() => {
    return Array.from({ length: 12 }, (_, m) => {
      const prefix = `${new Date().getFullYear()}-${String(m+1).padStart(2,'0')}`;
      const total  = Object.entries(pagesByDate)
        .filter(([d]) => d.startsWith(prefix))
        .reduce((s, [, p]) => s + p, 0);
      return { month: m, total };
    });
  }, [pagesByDate]);

  const monthlyMax = Math.max(...monthlyPages.map(m => m.total), 1);

  const finishedThisYear = useMemo(
    () => books.filter(b => b.status === 'finished' && b.finishDate?.startsWith(String(showFinishedYear))),
    [books, showFinishedYear]
  );

  // ── timeline navigation ───────────────────────────────────────────────────
  const now = new Date();
  const tlAtPresent =
    tlScale === 'all' ? true :
    tlScale === 'month' ? tlYear === now.getFullYear() && tlMonth === now.getMonth() :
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
  async function handleAddBook() {
    if (!user || !bkName || !bkPages) return;
    setBkSaving(true);
    try {
      const ref = await addDoc(collection(db, 'users', user.uid, 'books'), {
        name: bkName, author: bkAuthor, genres: bkGenres, coverUrl: bkCover || null,
        totalPages: Number(bkPages), startDate: bkStart,
        status: 'reading', createdAt: Timestamp.now(),
      });
      setBooks(prev => [...prev, {
        id: ref.id, name: bkName, author: bkAuthor, genres: bkGenres,
        coverUrl: bkCover || undefined, totalPages: Number(bkPages),
        startDate: bkStart, status: 'reading',
      }]);
      setModal(null);
      setBkName(''); setBkAuthor(''); setBkGenres([]); setBkCover(''); setBkPages(''); setBkStart(todayStr());
    } finally { setBkSaving(false); }
  }

  async function handleEditBook() {
    if (!user || !selectedBookId || !editName || !editPages) return;
    setEditSaving(true);
    try {
      const updates = {
        name: editName,
        author: editAuthor,
        genres: editGenres,
        coverUrl: editCover || null,
        totalPages: Number(editPages),
        startDate: editStart,
        status: editStatus,
        finishDate: editStatus === 'finished' ? editFinish : null,
        rating: editStatus === 'finished' && editRating ? Number(editRating) : null,
      };
      // finalizar pela edição também registra as páginas que faltavam
      if (editFinishing && editLogRest && editRemaining > 0) {
        await saveSession(selectedBookId, editRemaining, editFinish);
      }
      await updateDoc(doc(db, 'users', user.uid, 'books', selectedBookId), updates);
      setBooks(prev => prev.map(b =>
        b.id === selectedBookId
          ? {
              ...b,
              name: editName,
              author: editAuthor,
              genres: editGenres,
              coverUrl: editCover || undefined,
              totalPages: Number(editPages),
              startDate: editStart,
              status: editStatus,
              finishDate: editStatus === 'finished' ? editFinish : undefined,
              rating: editStatus === 'finished' && editRating ? Number(editRating) : undefined,
            }
          : b
      ));
      setModal(null);
    } finally { setEditSaving(false); }
  }

  // grava a sessão no Firestore, soma no log diário e atualiza o estado local
  async function saveSession(bookId: string, pages: number, date: string) {
    if (!user) return;
    const ref = await addDoc(collection(db, 'users', user.uid, 'reading_sessions'), {
      bookId, pagesRead: pages, date, createdAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'users', user.uid, 'daily_logs', date), {
      reading_pages: increment(pages), updatedAt: new Date(),
    }, { merge: true });
    setSessions(prev => [...prev, { id: ref.id, bookId, pagesRead: pages, date }]);
  }

  async function handleAddSession() {
    if (!user || !ssBook || !ssValid || ssComputedPages == null) return;
    setSsSaving(true);
    try {
      await saveSession(ssBook, ssComputedPages, ssDate);
      setModal(null);
      setSsBook(''); setSsPages(''); setSsCurrent(''); setSsMode('pages'); setSsDate(todayStr());
    } finally { setSsSaving(false); }
  }

  async function handleDeleteSession(session: ReadingSession) {
    if (!user) return;
    setSsDeleting(session.id);
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'reading_sessions', session.id));

      // devolve as páginas ao log diário sem deixar o total negativo
      const logRef  = doc(db, 'users', user.uid, 'daily_logs', session.date);
      const logSnap = await getDoc(logRef);
      const current = Number(logSnap.data()?.reading_pages ?? 0);
      await setDoc(logRef, {
        reading_pages: Math.max(0, current - session.pagesRead), updatedAt: new Date(),
      }, { merge: true });

      setSessions(prev => prev.filter(s => s.id !== session.id));
    } catch (e) { console.error(e); }
    finally { setSsDeleting(null); setSsConfirmDel(null); }
  }

  async function handleFinishBook() {
    if (!user || !selectedBookId) return;
    setFnSaving(true);
    try {
      // registra as páginas que faltavam como uma última sessão de leitura
      const rest = Number(fnPages);
      if (fnLogRest && Number.isFinite(rest) && rest > 0) {
        await saveSession(selectedBookId, rest, fnDate);
      }
      await updateDoc(doc(db, 'users', user.uid, 'books', selectedBookId), {
        status: 'finished', finishDate: fnDate,
        rating: fnRating ? Number(fnRating) : null,
      });
      setBooks(prev => prev.map(b =>
        b.id === selectedBookId
          ? { ...b, status: 'finished', finishDate: fnDate, rating: fnRating ? Number(fnRating) : undefined }
          : b
      ));
      setModal(null);
      setFnRating(''); setFnDate(todayStr()); setFnPages(''); setFnLogRest(true);
    } finally { setFnSaving(false); }
  }

  async function handleDeleteBook(bookId: string) {
    if (!user) return;
    await deleteDoc(doc(db, 'users', user.uid, 'books', bookId));
    setBooks(prev => prev.filter(b => b.id !== bookId));
    setModal(null);
  }

  function openEdit(book: Book) {
    setSelectedBookId(book.id);
    setEditName(book.name);
    setEditAuthor(book.author);
    setEditGenres(book.genres ?? []);
    setEditCover(book.coverUrl ?? '');
    setEditPages(String(book.totalPages));
    setEditStart(book.startDate);
    setEditStatus(book.status);
    setEditFinish(book.finishDate ?? todayStr());
    setEditRating(book.rating != null ? String(book.rating) : '');
    setEditLogRest(true);
    setModal('editBook');
  }

  function openSession(bookId: string) {
    setSsBook(bookId);
    setSsPages(''); setSsCurrent(''); setSsMode('pages'); setSsDate(todayStr());
    setModal('addSession');
  }

  function openFinish(bookId: string) {
    const book = books.find(b => b.id === bookId);
    const rest = book ? Math.max(0, book.totalPages - (pagesByBook[bookId] ?? 0)) : 0;
    setSelectedBookId(bookId);
    setFnDate(todayStr());
    setFnPages(String(rest));
    setFnLogRest(rest > 0);
    setModal('finishBook');
  }

  // ── loading ───────────────────────────────────────────────────────────────
  if (loading) {
    return <div className="flex h-48 items-center justify-center font-mono text-sm font-semibold text-ink-2">Carregando...</div>;
  }

  const readingBooks  = books.filter(b => b.status === 'reading');
  // livros finalizados tambem podem receber sessoes, para corrigir paginas esquecidas
  const finishedBooks = books
    .filter(b => b.status === 'finished')
    .sort((a, b) => (b.finishDate ?? '').localeCompare(a.finishDate ?? ''));
  const bookBarH = 40;

  function renderSessionRow(s: ReadingSession, opts: { showBook: boolean }) {
    const book      = bookById[s.bookId];
    const confirming = ssConfirmDel === s.id;
    const busy       = ssDeleting === s.id;
    return (
      <div key={s.id} className="flex items-center gap-2 py-2 sm:gap-3">
        <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-ink-2">
          <span className="sm:hidden">{new Date(s.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</span>
          <span className="hidden sm:inline">{new Date(s.date + 'T12:00:00').toLocaleDateString('pt-BR')}</span>
        </span>
        {opts.showBook && (
          <span className={cx('min-w-0 flex-1 truncate text-xs font-medium', book ? 'text-ink' : 'italic text-low')}>
            {book ? book.name : 'Livro removido'}
          </span>
        )}
        <span className={cx('num shrink-0 text-xs text-ink', !opts.showBook && 'ml-auto')}>
          {s.pagesRead} pág.
        </span>
        {confirming ? (
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="low" size="sm" onClick={() => handleDeleteSession(s)} disabled={busy}>
              {busy ? '...' : 'Apagar'}
            </Button>
            <Button size="sm" onClick={() => setSsConfirmDel(null)} disabled={busy}>
              Cancelar
            </Button>
          </div>
        ) : (
          <button type="button" onClick={() => setSsConfirmDel(s.id)} title="Apagar sessão" aria-label="Apagar sessão"
            className="shrink-0 p-1 text-ink-3 transition-colors hover:text-low">
            <Trash2 size={13} />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">

      {/* Actions row */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <Button variant="solid" onClick={() => setModal('addBook')} className="grow whitespace-nowrap sm:grow-0">
          <Plus size={14} className="shrink-0" />
          <span className="sm:hidden">Novo livro</span>
          <span className="hidden sm:inline">Adicionar Livro</span>
        </Button>
        <Button onClick={() => openSession(readingBooks[0]?.id ?? '')}
          disabled={books.length === 0}
          className="grow whitespace-nowrap sm:grow-0">
          <BookOpen size={14} className="shrink-0" />
          <span className="sm:hidden">Registrar</span>
          <span className="hidden sm:inline">Registrar Leitura</span>
        </Button>
        <PreferencesExportButton kind="books" />
        <Button onClick={loadData} title="Atualizar" aria-label="Atualizar" className="ml-auto shrink-0">
          <RefreshCw size={12} /> <span className="hidden sm:inline">Atualizar</span>
        </Button>
      </div>

      <div className="grid items-start gap-4 sm:gap-5 2xl:grid-cols-2 2xl:[&>:only-child]:col-span-2">
      {/* Currently reading */}
      {readingBooks.length > 0 && (
        <Panel>
          <PanelTitle icon={BookOpen} right={`${readingBooks.length} livro${readingBooks.length === 1 ? '' : 's'}`}>Lendo agora</PanelTitle>
          <div className="divide-y divide-rule-soft">
            {readingBooks.map(book => {
              const read = pagesByBook[book.id] ?? 0;
              const pct  = Math.min(read / book.totalPages * 100, 100);
              return (
                <div key={book.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0 sm:gap-4">
                  {book.coverUrl
                    ? <img src={book.coverUrl} alt="" className="h-12 w-9 shrink-0 border border-ink object-cover" />
                    : <div className="flex h-12 w-9 shrink-0 items-center justify-center border border-ink bg-paper-2 font-mono text-base font-bold text-ink">{book.name[0]}</div>
                  }
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => openEdit(book)}
                      className="block w-full truncate text-left text-sm font-bold text-ink hover:underline hover:underline-offset-4">
                      {book.name}
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs text-ink-2">{book.author}</p>
                      {(book.genres ?? []).slice(0, 2).map(g => (
                        <Tag key={g} className="px-1 text-[9px]">{g}</Tag>
                      ))}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <Track pct={pct} state={pct >= 100 ? 'done' : 'part'} className="flex-1" />
                      <span className="num shrink-0 text-[10px] text-ink-2">{read}/{book.totalPages} pág.</span>
                    </div>
                  </div>
                  <Button variant="done" size="sm" onClick={() => openFinish(book.id)} className="shrink-0">
                    Finalizar
                  </Button>
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      {/* Reading sessions */}
      <Panel>
        <div className="panel-title mb-0 flex-wrap gap-y-2">
          <span className="inline-flex items-center gap-2">
            <History size={13} strokeWidth={2.4} />
            Sessões de leitura
          </span>
          <span className="flex items-center gap-3">
            <span className="label-muted">{sessions.length} registro{sessions.length === 1 ? '' : 's'}</span>
            {sessions.length > 0 && (
              <Button size="sm" onClick={() => { setShowSessions(v => !v); setSsConfirmDel(null); }}>
                {showSessions ? 'Ocultar' : 'Ver e apagar'}
              </Button>
            )}
          </span>
        </div>

        {sessions.length === 0 && (
          <Empty className="mt-4">Nenhuma sessão registrada ainda.</Empty>
        )}

        {showSessions && sessions.length > 0 && (
          <div className="rule-soft mt-4 pt-4">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <select className={cx(inputCls, 'w-full sm:max-w-[240px]')} value={ssFilter}
                onChange={e => { setSsFilter(e.target.value); setSsLimit(20); setSsConfirmDel(null); }}>
                <option value="all">Todos os livros</option>
                {books.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <span className="label-muted">
                {filteredSessions.length} sessõe{filteredSessions.length === 1 ? '' : 's'} · {filteredSessionPages.toLocaleString('pt-BR')} pág.
              </span>
            </div>

            {filteredSessions.length === 0 ? (
              <Empty>Nenhuma sessão para este livro.</Empty>
            ) : (
              <>
                <div className="divide-y divide-rule-soft">
                  {filteredSessions.slice(0, ssLimit).map(s => renderSessionRow(s, { showBook: true }))}
                </div>
                {filteredSessions.length > ssLimit && (
                  <Button size="sm" onClick={() => setSsLimit(n => n + 20)} className="mt-3 w-full">
                    Mostrar mais ({filteredSessions.length - ssLimit} restantes)
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </Panel>

      </div>

      {/* Timeline */}
      <Panel>
        {/* Scale tabs + navigation */}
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

        {books.length === 0 ? (
          <Empty>Nenhum livro cadastrado ainda.</Empty>
        ) : booksInTimeline.length === 0 ? (
          <Empty>Nenhum livro neste período.</Empty>
        ) : (
          <div>
            {/* X-axis ticks */}
            <div className="relative mb-2 ml-[88px] h-5 border-b-2 border-ink sm:ml-[120px]">
              {tlTicks.map((tick, i) => (
                <span key={i}
                  className="absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
                  style={{ left: `${tick.pct}%` }}>
                  <span className="font-mono text-[9px] font-semibold leading-none text-ink-2">{tick.label}</span>
                  <span className="mt-0.5 h-1.5 w-px bg-ink" />
                </span>
              ))}
            </div>

            {/* Book rows */}
            <div className="space-y-1.5">
              {booksInTimeline.map(({ book, leftPct, widthPct }) => {
                const finished = book.status === 'finished';
                return (
                  <div key={book.id} className="flex items-center gap-2" style={{ height: bookBarH }}>
                    <button type="button" onClick={() => openEdit(book)}
                      className="w-20 shrink-0 truncate pr-2 text-right font-mono text-[11px] font-semibold text-ink-2 transition-colors hover:text-ink sm:w-28">
                      {book.name}
                    </button>
                    <div className="relative h-7 flex-1 border-b border-rule-soft">
                      <div
                        className={cx('absolute top-0 h-full cursor-pointer border border-ink', finished ? 'bar-done' : 'bar-part')}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%`, minWidth: 6 }}
                        onClick={() => openEdit(book)}
                        title={`${book.name}${book.finishDate ? ` · Finalizado ${book.finishDate}` : ' · Lendo'}`}
                      >
                        {widthPct > 8 && (
                          <span className="absolute inset-0 hidden items-center justify-center px-1.5 sm:flex">
                            <span className="truncate border border-ink bg-paper px-1 font-mono text-[10px] font-semibold leading-tight text-ink">{book.name}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Legend */}
            <div className="rule-soft mt-4 flex gap-4 pt-4 font-mono text-[10px] font-semibold uppercase tracking-label text-ink-2">
              <span className="flex items-center gap-1.5"><span className="bar-part h-3 w-3 border border-ink" /> Lendo</span>
              <span className="flex items-center gap-1.5"><span className="bar-done h-3 w-3 border border-ink" /> Finalizado</span>
            </div>
          </div>
        )}
      </Panel>

      <div className="grid items-start gap-4 sm:gap-5 2xl:grid-cols-2">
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
            { label: 'Total de páginas', value: statPages.total.toLocaleString('pt-BR') },
            { label: 'Média/dia',        value: `${statPages.avg}` },
            { label: 'Melhor dia',       value: `${statPages.best}`, sub: statPages.bestDate ? new Date(statPages.bestDate + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }) : '' },
            { label: 'Dias com leitura', value: `${statPages.days}` },
          ].map(({ label, value, sub }) => (
            <StatTile key={label} label={label} value={value} sub={sub || undefined} />
          ))}
        </div>

        <div className="rule-soft mt-5 pt-5">
          <p className="label-muted mb-3">Páginas por mês ({new Date().getFullYear()})</p>
          <div ref={monthTap.ref} className="flex items-end gap-px border-b-2 border-ink" style={{ height: 80 }}>
            {monthlyPages.map(({ month, total }) => {
              const h = monthlyMax > 0 ? Math.max(total / monthlyMax * 80, total > 0 ? 2 : 0) : 0;
              const isCur = month === new Date().getMonth();
              return (
                <div key={month} style={{ flex: 1, height: 80, display: 'flex', alignItems: 'flex-end', position: 'relative' }}
                  className="group/mb" onClick={() => monthTap.toggle(month)}>
                  {total > 0 && (
                    <div className={cx('pointer-events-none absolute bottom-full z-10 mb-1',
                      monthTap.active === month ? 'block' : 'hidden group-hover/mb:block',
                      month < 2 ? 'left-0' : month > 9 ? 'right-0' : 'left-1/2 -translate-x-1/2')}>
                      <div className="dialog whitespace-nowrap px-2 py-1 font-mono text-[9px] font-semibold text-ink shadow-hard-sm">
                        {total} pág.
                      </div>
                    </div>
                  )}
                  <div style={{ width: '100%', height: Math.max(h, 2) }}
                    className={cx('transition-all duration-500',
                      total > 0 ? (isCur ? 'bar-ink' : 'bar-part border border-ink') : 'border border-rule-soft bg-paper-2')} />
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex gap-px">
            {monthlyPages.map(({ month }) => (
              <div key={month} style={{ flex: 1 }}
                className={cx('text-center font-mono text-[9px] font-semibold uppercase', month === new Date().getMonth() ? 'font-bold text-ink' : 'text-ink-2')}>
                {MONTHS_SHORT[month]}
              </div>
            ))}
          </div>
        </div>
      </Panel>

      {/* Finished books per year */}
      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-2">
            <Button size="icon" className="h-7 w-7" onClick={() => setShowFinishedYear(y => y - 1)} aria-label="Ano anterior">
              <ChevronLeft size={14} />
            </Button>
            <span className="num text-sm text-ink">{showFinishedYear}</span>
            <Button size="icon" className="h-7 w-7" onClick={() => setShowFinishedYear(y => y + 1)}
              disabled={showFinishedYear >= new Date().getFullYear()} aria-label="Próximo ano">
              <ChevronRight size={14} />
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <span className="num text-sm text-ink">{finishedThisYear.length}</span>
            <span className="label-muted">livros lidos</span>
            {finishedThisYear.length > 0 && (
              <Button size="sm" onClick={() => setShowBookList(v => !v)}>
                {showBookList ? 'Ocultar' : 'Ver lista'}
              </Button>
            )}
          </div>
        </div>

        {showBookList && finishedThisYear.length > 0 && (
          <div className="rule-soft divide-y divide-rule-soft pt-2">
            {finishedThisYear.map(book => (
              <button key={book.id} type="button" onClick={() => openEdit(book)}
                className="flex w-full items-center gap-3 py-2 text-left transition-colors hover:bg-paper-2">
                {book.coverUrl
                  ? <img src={book.coverUrl} alt="" className="h-10 w-7 shrink-0 border border-ink object-cover" />
                  : <div className="flex h-10 w-7 shrink-0 items-center justify-center border border-ink bg-paper-2 font-mono text-sm font-bold text-ink">{book.name[0]}</div>
                }
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{book.name}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-xs text-ink-2">{book.author}</p>
                    {(book.genres ?? []).slice(0, 2).map(g => (
                      <Tag key={g} className="px-1 text-[9px]">{g}</Tag>
                    ))}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {book.rating != null && (
                    <div className="flex items-center gap-1">
                      <Star size={11} className="fill-hi text-ink" />
                      <span className="num text-xs text-ink">{book.rating}/10</span>
                    </div>
                  )}
                  {book.finishDate && (
                    <span className="font-mono text-[10px] font-semibold text-ink-2">
                      {new Date(book.finishDate + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}

        {finishedThisYear.length === 0 && (
          <Empty>Nenhum livro finalizado em {showFinishedYear}.</Empty>
        )}
      </Panel>
      </div>

      {/* ── Modals ── */}

      {modal === 'addBook' && (
        <Modal title="Adicionar Livro" onClose={() => setModal(null)}>
          <div className="space-y-4">
            <Field label="Nome do livro *">
              <BookSearchInput value={bkName} onChange={setBkName} onPick={d => {
                setBkName(d.title);
                if (d.author) setBkAuthor(d.author);
                if (d.genres.length) setBkGenres(d.genres);
                if (d.totalPages) setBkPages(String(d.totalPages));
                if (d.coverUrl) setBkCover(d.coverUrl);
              }} />
            </Field>
            {bkCover && (
              <img src={bkCover} alt="" className="mx-auto h-40 border border-ink object-cover shadow-hard" />
            )}
            <Field label="Autor">
              <AuthorSelect value={bkAuthor} onChange={setBkAuthor} authors={authorList} />
            </Field>
            <Field label="Gêneros">
              <BookGenreMultiSelect selected={bkGenres} onChange={setBkGenres} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Número de páginas *">
                <input className={inputCls} type="number" min={1} value={bkPages} onChange={e => setBkPages(e.target.value)} placeholder="320" />
              </Field>
              <Field label="Data de início">
                <input className={inputCls} type="date" value={bkStart} onChange={e => setBkStart(e.target.value)} />
              </Field>
            </div>
            <Field label="URL da capa (opcional)">
              <input className={inputCls} value={bkCover} onChange={e => setBkCover(e.target.value)} placeholder="https://..." />
            </Field>
            <Button variant="solid" onClick={handleAddBook} disabled={!bkName || !bkPages || bkSaving} className="mt-1 w-full">
              {bkSaving ? 'Salvando...' : <><Check size={14} /> Salvar livro</>}
            </Button>
          </div>
        </Modal>
      )}

      {modal === 'addSession' && (
        <Modal title="Registrar Leitura" onClose={() => setModal(null)}>
          <div className="space-y-4">
            <Field label="Livro *">
              <select className={inputCls} value={ssBook} onChange={e => setSsBook(e.target.value)}>
                <option value="">Selecione...</option>
                {readingBooks.length > 0 && (
                  <optgroup label="Lendo">
                    {readingBooks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </optgroup>
                )}
                {finishedBooks.length > 0 && (
                  <optgroup label="Finalizados">
                    {finishedBooks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </optgroup>
                )}
              </select>
            </Field>
            <Seg<SessionInput>
              grow
              value={ssMode}
              onChange={setSsMode}
              options={[
                { value: 'pages',   label: 'Páginas lidas' },
                { value: 'current', label: 'Página atual' },
              ]}
            />
            <div className="grid grid-cols-2 gap-3">
              {ssMode === 'pages' ? (
                <Field label="Páginas lidas *">
                  <input className={inputCls} type="number" min={1} value={ssPages}
                    onChange={e => setSsPages(e.target.value)} placeholder="30" />
                </Field>
              ) : (
                <Field label="Estou na página *">
                  <input className={inputCls} type="number" min={1} max={ssBookTotal || undefined} value={ssCurrent}
                    onChange={e => setSsCurrent(e.target.value)} placeholder={String(ssBookRead + 30)} />
                </Field>
              )}
              <Field label="Data">
                <input className={inputCls} type="date" value={ssDate} onChange={e => setSsDate(e.target.value)} />
              </Field>
            </div>
            {ssBook && ssMode === 'current' && (
              <p className={cx('text-xs font-medium', ssComputedPages != null && !ssValid ? 'text-low' : 'text-ink-2')}>
                {ssComputedPages == null
                  ? `Você já registrou até a página ${ssBookRead}${ssBookTotal ? ` de ${ssBookTotal}` : ''}.`
                  : ssValid
                    ? `${ssComputedPages} página${ssComputedPages === 1 ? '' : 's'} lida${ssComputedPages === 1 ? '' : 's'} (da ${ssBookRead + 1} até a ${ssBookRead + ssComputedPages}).`
                    : `Você já registrou até a página ${ssBookRead}. Informe uma página maior que ${ssBookRead}.`}
              </p>
            )}
            <Button variant="solid" onClick={handleAddSession} disabled={!ssBook || !ssValid || ssSaving} className="w-full">
              {ssSaving ? 'Salvando...' : <><Check size={14} /> Registrar</>}
            </Button>
          </div>
        </Modal>
      )}

      {modal === 'finishBook' && selectedBook && (
        <Modal title={`Finalizar: ${selectedBook.name}`} onClose={() => setModal(null)}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nota (0–10)">
                <input className={inputCls} type="number" min={0} max={10} step={0.5}
                  value={fnRating} onChange={e => setFnRating(e.target.value)} placeholder="8.5" />
              </Field>
              <Field label="Data de finalização">
                <input className={inputCls} type="date" value={fnDate} onChange={e => setFnDate(e.target.value)} />
              </Field>
            </div>

            {fnRemaining > 0 ? (
              <div className="inset space-y-3">
                <label className="flex items-start gap-2.5 text-xs font-medium text-ink">
                  <input type="checkbox" className="mt-0.5 accent-ink"
                    checked={fnLogRest} onChange={e => setFnLogRest(e.target.checked)} />
                  <span>
                    Registrar as páginas que faltavam como uma sessão de leitura
                    <span className="mt-0.5 block text-ink-2">
                      Faltam {fnRemaining} de {selectedBook.totalPages} páginas.
                    </span>
                  </span>
                </label>
                {fnLogRest && (
                  <Field label="Páginas a registrar">
                    <input className={inputCls} type="number" min={1} value={fnPages}
                      onChange={e => setFnPages(e.target.value)} />
                  </Field>
                )}
              </div>
            ) : (
              <p className="inset text-xs font-medium text-ink-2">
                Todas as {selectedBook.totalPages} páginas já estão registradas.
              </p>
            )}

            <Button variant="done" onClick={handleFinishBook} disabled={fnSaving} className="w-full">
              {fnSaving ? 'Salvando...' : <><Check size={14} /> Marcar como lido</>}
            </Button>
          </div>
        </Modal>
      )}

      {modal === 'editBook' && selectedBook && (
        <Modal title="Editar Livro" onClose={() => setModal(null)}>
          <div className="space-y-4">
            <Field label="Nome do livro *">
              <input className={inputCls} value={editName} onChange={e => setEditName(e.target.value)} placeholder="Ex: O Hobbit" />
            </Field>
            <Field label="Autor">
              <AuthorSelect value={editAuthor} onChange={setEditAuthor} authors={authorList} />
            </Field>
            <Field label="Gêneros">
              <BookGenreMultiSelect selected={editGenres} onChange={setEditGenres} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Número de páginas *">
                <input className={inputCls} type="number" min={1} value={editPages} onChange={e => setEditPages(e.target.value)} placeholder="320" />
              </Field>
              <Field label="Data de início">
                <input className={inputCls} type="date" value={editStart} onChange={e => setEditStart(e.target.value)} />
              </Field>
            </div>
            <Field label="Status">
              <select className={inputCls} value={editStatus} onChange={e => setEditStatus(e.target.value as 'reading' | 'finished')}>
                <option value="reading">Lendo</option>
                <option value="finished">Finalizado</option>
              </select>
            </Field>
            {editStatus === 'finished' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Data de finalização">
                  <input className={inputCls} type="date" value={editFinish} onChange={e => setEditFinish(e.target.value)} />
                </Field>
                <Field label="Nota (0–10)">
                  <input className={inputCls} type="number" min={0} max={10} step={0.5}
                    value={editRating} onChange={e => setEditRating(e.target.value)} placeholder="8.5" />
                </Field>
              </div>
            )}
            {editFinishing && editRemaining > 0 && (
              <label className="inset flex items-start gap-2.5 text-xs font-medium text-ink">
                <input type="checkbox" className="mt-0.5 accent-ink"
                  checked={editLogRest} onChange={e => setEditLogRest(e.target.checked)} />
                <span>
                  Registrar as {editRemaining} páginas que faltavam como uma sessão de leitura
                  <span className="mt-0.5 block text-ink-2">Na data de finalização.</span>
                </span>
              </label>
            )}
            <Field label="URL da capa (opcional)">
              <input className={inputCls} value={editCover} onChange={e => setEditCover(e.target.value)} placeholder="https://..." />
            </Field>

            {/* Sessions list */}
            {sessions.filter(s => s.bookId === selectedBook.id).length > 0 && (
              <div className="rule-soft pt-4">
                <p className="label-muted mb-2">Sessões de leitura</p>
                <div className="max-h-40 divide-y divide-rule-soft overflow-y-auto">
                  {sessions.filter(s => s.bookId === selectedBook.id)
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map(s => renderSessionRow(s, { showBook: false }))}
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-1">
              {editStatus === 'reading' && (
                <Button onClick={() => openSession(selectedBook.id)}>
                  + Sessão
                </Button>
              )}
              <Button variant="solid" onClick={handleEditBook} disabled={!editName || !editPages || editSaving} className="flex-1">
                {editSaving ? 'Salvando...' : <><Check size={14} /> Salvar alterações</>}
              </Button>
              <Button variant="low" onClick={() => handleDeleteBook(selectedBook.id)} aria-label="Apagar livro">
                <Trash2 size={14} />
              </Button>
            </div>
          </div>
        </Modal>
      )}

    </div>
  );
}
