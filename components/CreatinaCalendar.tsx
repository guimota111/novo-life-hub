'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import Image from 'next/image';
import { collection, doc, setDoc, onSnapshot, query, where, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { ChevronLeft, ChevronRight, Copy, Check, Wifi } from 'lucide-react';
import { Panel, cx } from '@/components/ui';
import { copyText, randomId } from '@/lib/platform';

const MONTHS_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function toDateStr(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
function dateToStr(d: Date) {
  return toDateStr(d.getFullYear(), d.getMonth(), d.getDate());
}
function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
/** Segunda-feira da semana de `d`. */
function mondayOf(d: Date) {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const wd = r.getDay();
  r.setDate(r.getDate() - (wd === 0 ? 6 : wd - 1));
  return r;
}

function calcStreak(allTaken: Set<string>, todayStr: string): number {
  const [y, m, dd] = todayStr.split('-').map(Number);
  let d = new Date(y, m - 1, dd);
  let count = 0;
  while (allTaken.has(dateToStr(d))) {
    count++;
    d = addDays(d, -1);
  }
  return count;
}

function calcBestStreak(allTaken: Set<string>): number {
  const days = [...allTaken].sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const s of days) {
    const [y, m, d] = s.split('-').map(Number);
    const cur = new Date(y, m - 1, d);
    run = prev && dateToStr(addDays(prev, 1)) === s ? run + 1 : 1;
    best = Math.max(best, run);
    prev = cur;
  }
  return best;
}

export default function CreatinaCalendar({ onStreak }: { onStreak?: (n: number) => void }) {
  const { user } = useAuth();
  const today = new Date();
  const todayStr = dateToStr(today);

  const [year, setYear] = useState(today.getFullYear());
  const [allTakenDays, setAllTakenDays] = useState<Set<string>>(new Set());
  const [loadingDay, setLoadingDay] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [nfcToken, setNfcToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');

  useEffect(() => { setOrigin(window.location.origin); }, []);

  const loadToken = useCallback(async () => {
    if (!user) return;
    try {
      const ref = doc(db, 'nfc_tokens', user.uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        setNfcToken(snap.data().token);
      } else {
        const token = randomId();
        await setDoc(ref, { token, userId: user.uid });
        setNfcToken(token);
      }
    } catch (e) {
      console.error('Erro ao carregar token NFC:', e);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setLoadingData(true);
    const q = query(
      collection(db, 'users', user.uid, 'daily_logs'),
      where('creatine_done', '==', true)
    );
    const unsub = onSnapshot(q, (snapshot) => {
      setAllTakenDays(new Set(snapshot.docs.map(d => d.id)));
      setLoadingData(false);
    }, (e) => {
      console.error('Erro ao carregar creatina:', e);
      setLoadingData(false);
    });
    loadToken();
    return () => unsub();
  }, [user, loadToken]);

  const streak = useMemo(() => calcStreak(allTakenDays, todayStr), [allTakenDays, todayStr]);
  const best = useMemo(() => calcBestStreak(allTakenDays), [allTakenDays]);
  useEffect(() => { onStreak?.(streak); }, [streak, onStreak]);

  const monthPrefix = todayStr.slice(0, 8);
  const thisMonth = useMemo(() => [...allTakenDays].filter(d => d.startsWith(monthPrefix)).length, [allTakenDays, monthPrefix]);

  const toggleDay = async (dateStr: string) => {
    if (!user || loadingDay || dateStr > todayStr) return;
    setLoadingDay(dateStr);
    try {
      const docRef = doc(db, 'users', user.uid, 'daily_logs', dateStr);
      await setDoc(docRef, { creatine_done: !allTakenDays.has(dateStr) }, { merge: true });
    } catch (e) {
      console.error('Erro ao salvar creatina:', e);
    } finally {
      setLoadingDay(null);
    }
  };

  const copyUrl = () => {
    if (!nfcToken || !origin) return;
    void copyText(`${origin}/api/creatina/toggle?token=${nfcToken}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isTodayTaken = allTakenDays.has(todayStr);

  // No celular o ano não cabe: abre rolado até o fim (mês atual).
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [year]);

  // Semana atual (Seg → Dom)
  const week = useMemo(() => {
    const mon = mondayOf(today);
    return WEEKDAYS.map((label, i) => ({ label, date: dateToStr(addDays(mon, i)) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayStr]);

  // Ano em colunas de semanas, linhas Seg → Dom
  const yearGrid = useMemo(() => {
    const jan1 = new Date(year, 0, 1);
    const dec31 = new Date(year, 11, 31);
    const start = mondayOf(jan1);
    const weeks: { date: string; inYear: boolean }[][] = [];
    const monthCols: { col: number; label: string }[] = [];
    let d = start;
    let col = 0;
    while (d <= dec31) {
      const days: { date: string; inYear: boolean }[] = [];
      for (let i = 0; i < 7; i++) {
        const cur = addDays(d, i);
        const inYear = cur.getFullYear() === year;
        if (inYear && cur.getDate() === 1) monthCols.push({ col, label: MONTHS_SHORT[cur.getMonth()] });
        days.push({ date: dateToStr(cur), inYear });
      }
      weeks.push(days);
      d = addDays(d, 7);
      col++;
    }
    return { weeks, monthCols };
  }, [year]);

  const headline = isTodayTaken
    ? 'Dose de hoje garantida. Bora manter!'
    : 'Dose de hoje ainda tá te encarando.';

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-[1.1fr_1fr]">

        {/* Hoje */}
        <Panel className="relative">
          <Image
            src={isTodayTaken ? '/mascot/tamagochi-flourishing.png' : '/mascot/tamagochi-awakening.png'}
            alt="" width={56} height={56}
            className="mascot-float absolute right-4 top-4 h-12 w-12 object-contain sm:h-14 sm:w-14"
          />
          <div className="text-center">
            <p className="label-muted">Hoje · {today.getDate()} de {MONTHS_PT[today.getMonth()]}</p>
            <h2 className="mx-auto mt-1 px-12 text-[17px] font-black leading-snug text-ink sm:px-14">{headline}</h2>
          </div>

          <div className="mt-5 flex justify-center">
            <button
              onClick={() => toggleDay(todayStr)}
              disabled={!!loadingDay}
              aria-pressed={isTodayTaken}
              className={cx(
                'relative flex h-44 w-44 flex-col items-center justify-center rounded-full transition active:scale-[0.97] sm:h-48 sm:w-48',
                isTodayTaken ? 'bg-done text-white shadow-glow' : 'bg-paper-2 text-ink hover:bg-paper-3',
              )}
            >
              <span className={cx(
                'pointer-events-none absolute inset-2.5 rounded-full border-2 border-dashed',
                isTodayTaken ? 'border-white/40' : 'border-[#e2d6c3]',
              )} />
              {loadingDay === todayStr ? (
                <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-current border-t-transparent" />
              ) : isTodayTaken ? (
                <>
                  <span className="text-[10px] font-extrabold uppercase tracking-label text-white/90">Feito</span>
                  <Check size={34} strokeWidth={3} className="my-0.5" />
                  <span className="text-[22px] font-black leading-none">Tomada</span>
                  <span className="mt-1.5 text-[11px] font-bold text-white/80">toque para desfazer</span>
                </>
              ) : (
                <>
                  <span className="text-[10px] font-extrabold uppercase tracking-label text-done">Tomar agora</span>
                  <span className="mt-1 text-[26px] font-black leading-[1.05]">Tomei<br />hoje</span>
                  <span className="mt-1.5 text-[11px] font-bold text-ink-3">toque para marcar</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-6 flex justify-center gap-1 min-[360px]:gap-2.5 sm:gap-3">
            {week.map(({ label, date }) => {
              const taken = allTakenDays.has(date);
              const isToday = date === todayStr;
              const future = date > todayStr;
              return (
                <button key={date} onClick={() => toggleDay(date)} disabled={future || !!loadingDay}
                  title={date.split('-').reverse().join('/')}
                  className="flex flex-col items-center gap-1.5">
                  <span className={cx(
                    'flex h-8 w-8 items-center justify-center rounded-[10px] transition sm:h-9 sm:w-9',
                    taken ? 'bg-done text-white' : future ? 'bg-paper-2' : 'bg-paper-3 hover:bg-[#e6dccb]',
                    isToday && !taken && 'bg-paper ring-2 ring-done',
                  )}>
                    {taken && <Check size={15} strokeWidth={3} />}
                  </span>
                  <span className={cx('text-[11px] font-extrabold', isToday ? 'text-done' : 'text-ink-3')}>{label}</span>
                </button>
              );
            })}
          </div>
        </Panel>

        {/* Sequência */}
        <Panel className="flex flex-col justify-center">
          <div className="py-4 text-center">
            <p className="label-muted">Sequência atual</p>
            <p className="num mt-1 text-[64px] leading-none text-done">{loadingData && !allTakenDays.size ? '–' : streak}</p>
            <p className="mt-1 text-[14px] font-extrabold text-ink">{streak === 1 ? 'dia seguido' : 'dias seguidos'}</p>
          </div>
          <div className="mt-2 grid grid-cols-3 border-t border-rule-soft pt-5 text-center">
            <div>
              <p className="num text-2xl text-ink">{best}<span className="text-xs font-extrabold text-ink-3">d</span></p>
              <p className="text-[11px] font-bold text-ink-3">Recorde</p>
            </div>
            <div>
              <p className="num text-2xl text-ink">{allTakenDays.size}</p>
              <p className="text-[11px] font-bold text-ink-3">Total</p>
            </div>
            <div>
              <p className="num text-2xl text-ink">{thisMonth}<span className="text-xs font-extrabold text-ink-3">/{today.getDate()}</span></p>
              <p className="text-[11px] font-bold text-ink-3">Este mês</p>
            </div>
          </div>
        </Panel>
      </div>

      {/* Ano todo */}
      <Panel>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="label-muted">O ano todo</p>
            <h2 className="text-[17px] font-black text-ink">Cada dia, um quadradinho</h2>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setYear(y => y - 1)} className="btn-ghost btn-icon h-8 w-8 bg-paper-2" aria-label="Ano anterior"><ChevronLeft size={15} /></button>
            <span className="num w-14 text-center text-lg text-ink">{year}</span>
            <button onClick={() => setYear(y => y + 1)} disabled={year >= today.getFullYear()} className="btn-ghost btn-icon h-8 w-8 bg-paper-2" aria-label="Próximo ano"><ChevronRight size={15} /></button>
          </div>
        </div>

        <div ref={scrollRef} className="-mx-1 overflow-x-auto px-1 pb-1">
          <div className="min-w-[720px]">
            {/* meses */}
            <div className="relative ml-8 h-4">
              {yearGrid.monthCols.map(m => (
                <span key={m.label} className="absolute text-[10px] font-extrabold text-ink-3"
                  style={{ left: `${(m.col / yearGrid.weeks.length) * 100}%` }}>{m.label}</span>
              ))}
            </div>
            <div className="mt-1 flex gap-1.5">
              <div className="grid shrink-0 grid-rows-7 gap-[3px] pr-1 text-[10px] font-extrabold text-ink-3" style={{ width: 26 }}>
                {WEEKDAYS.map((w, i) => <span key={w} className="flex items-center leading-none">{i % 2 === 1 ? w : ''}</span>)}
              </div>
              <div className="grid flex-1 gap-[3px]" style={{ gridTemplateColumns: `repeat(${yearGrid.weeks.length}, minmax(0, 1fr))` }}>
                {yearGrid.weeks.map((days, wi) => (
                  <div key={wi} className="grid grid-rows-7 gap-[3px]">
                    {days.map(({ date, inYear }) => {
                      if (!inYear) return <span key={date} className="aspect-square" />;
                      const taken = allTakenDays.has(date);
                      const future = date > todayStr;
                      const isToday = date === todayStr;
                      return (
                        <button key={date} onClick={() => toggleDay(date)} disabled={future || !!loadingDay}
                          title={`${date.split('-').reverse().join('/')}${taken ? ' · tomada' : ''}`}
                          className={cx(
                            'cell aspect-square transition',
                            taken ? 'lv4 hover:opacity-80' : future ? 'lv-future cursor-default' : 'lv0 hover:bg-[#e2d7c4]',
                            isToday && 'today-ring',
                            loadingDay === date && 'animate-pulse',
                          )} />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] font-bold text-ink-3">Cada quadradinho é um dia. Verdinho = você mandou o pó. Toque num dia para marcar ou desmarcar.</p>
          <div className="flex items-center gap-3 text-[11px] font-extrabold text-ink-3">
            <span className="flex items-center gap-1.5"><span className="cell lv0 h-3 w-3" /> Faltou</span>
            <span className="flex items-center gap-1.5"><span className="cell lv4 h-3 w-3" /> Feito</span>
          </div>
        </div>
      </Panel>

      {/* Atalho NFC */}
      <Panel>
        <div className="flex flex-col gap-5 md:flex-row">
          <div className="md:w-1/2">
            <p className="label-muted flex items-center gap-1.5"><Wifi size={13} /> Atalho NFC</p>
            <h2 className="text-[17px] font-black text-ink">Encostou, marcou</h2>
            <p className="mt-1 text-[13px] font-semibold text-ink-2">
              Cole a URL no app Atalhos do iPhone. Ao encostar no adesivo da creatina, o dia é marcado automaticamente.
            </p>
            {nfcToken ? (
              <div className="inset mt-3">
                <p className="break-all text-[11px] font-semibold leading-relaxed text-ink-2">
                  {origin}/api/creatina/toggle?token=<span className="font-extrabold text-ink">{nfcToken.slice(0, 12)}…</span>
                </p>
                <button onClick={copyUrl} className="btn btn-sm mt-2 w-full">
                  {copied ? <><Check size={13} /> Copiado!</> : <><Copy size={13} /> Copiar URL</>}
                </button>
              </div>
            ) : (
              <div className="mt-3 h-16 animate-pulse rounded-2xl bg-paper-2" />
            )}
          </div>
          <div className="md:w-1/2">
            <p className="label-muted mb-2">Como configurar</p>
            <ol className="space-y-2">
              {[
                'Abra o app Atalhos no iPhone',
                'Automação → Nova Automação → NFC',
                'Escaneie o adesivo na creatina',
                'Adicione ação: Obter conteúdo da URL',
                'Cole a URL copiada acima (método GET)',
                'Ative "Executar sem perguntar"',
              ].map((step, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-done-soft text-[10px] font-black text-done">{i + 1}</span>
                  <span className="text-[13px] font-semibold leading-snug text-ink-2">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Panel>
    </div>
  );
}
