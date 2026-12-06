'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { collection, doc, setDoc, onSnapshot, query, where, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { ChevronLeft, ChevronRight, Copy, Check, Pill, Flame, Wifi } from 'lucide-react';
import { Panel, PanelTitle, Inset } from '@/components/ui';

const MONTHS_PT = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function toDateStr(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getFirstDayOffset(year: number, month: number): number {
  const day = new Date(year, month, 1).getDay();
  return day === 0 ? 6 : day - 1; // Monday = 0
}

function calcStreak(allTaken: Set<string>, todayStr: string): number {
  let count = 0;
  const d = new Date(todayStr);
  while (true) {
    const str = toDateStr(d.getFullYear(), d.getMonth(), d.getDate());
    if (!allTaken.has(str)) break;
    count++;
    d.setDate(d.getDate() - 1);
  }
  return count;
}

export default function CreatinaCalendar() {
  const { user } = useAuth();
  const today = new Date();
  const todayStr = toDateStr(today.getFullYear(), today.getMonth(), today.getDate());

  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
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
        const token = crypto.randomUUID();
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

  // Days visible in current month view
  const takenInView = useMemo(() => {
    const prefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-`;
    return new Set([...allTakenDays].filter(d => d.startsWith(prefix)));
  }, [allTakenDays, currentYear, currentMonth]);

  const streak = useMemo(() => calcStreak(allTakenDays, todayStr), [allTakenDays, todayStr]);

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOffset = getFirstDayOffset(currentYear, currentMonth);
  const totalCells = Math.ceil((firstDayOffset + daysInMonth) / 7) * 7;
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const day = i - firstDayOffset + 1;
    return day >= 1 && day <= daysInMonth ? day : null;
  });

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

  const prevMonth = () => {
    if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(y => y - 1); }
    else setCurrentMonth(m => m - 1);
  };

  const nextMonth = () => {
    if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(y => y + 1); }
    else setCurrentMonth(m => m + 1);
  };

  const copyUrl = () => {
    if (!nfcToken || !origin) return;
    navigator.clipboard.writeText(`${origin}/api/creatina/toggle?token=${nfcToken}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isTodayTaken = allTakenDays.has(todayStr);

  return (
    <div className="grid gap-4 sm:gap-5 lg:grid-cols-[1fr_280px]">

      {/* Calendar */}
      <Panel>
        {/* Month nav */}
        <div className="mb-4 flex items-center justify-between">
          <button onClick={prevMonth} className="btn btn-icon" aria-label="Mês anterior">
            <ChevronLeft size={16} />
          </button>
          <h2 className="label text-xs">{MONTHS_PT[currentMonth]} {currentYear}</h2>
          <button
            onClick={nextMonth}
            disabled={currentYear === today.getFullYear() && currentMonth === today.getMonth()}
            className="btn btn-icon"
            aria-label="Próximo mês"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Weekday headers */}
        <div className="mb-2 grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map(d => (
            <div key={d} className="label-muted text-center text-[10px]">{d}</div>
          ))}
        </div>

        {/* Day grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((day, i) => {
            if (!day) return <div key={i} className="h-10" />;
            const dateStr = toDateStr(currentYear, currentMonth, day);
            const isTaken = takenInView.has(dateStr);
            const isToday = dateStr === todayStr;
            const isFuture = dateStr > todayStr;
            const isLoading = loadingDay === dateStr || (loadingData && !allTakenDays.size);

            return (
              <button
                key={dateStr}
                onClick={() => toggleDay(dateStr)}
                disabled={isFuture || !!loadingDay}
                className={[
                  'relative flex h-10 w-full items-center justify-center font-mono text-sm font-semibold tabular-nums transition-colors',
                  isFuture
                    ? 'cell lv-future cursor-default text-ink-3'
                    : isTaken
                    ? 'border border-done bg-done text-paper hover:opacity-80'
                    : 'border border-ink bg-paper text-ink hover:bg-paper-2',
                  isToday ? 'today-ring' : '',
                ].join(' ')}
              >
                {isLoading && loadingDay === dateStr ? (
                  <span className="h-3 w-3 animate-spin border-2 border-current border-t-transparent" />
                ) : (
                  <>
                    <span className="leading-none">{day}</span>
                    {isTaken && (
                      <Check size={10} strokeWidth={3} className="absolute bottom-0.5 right-0.5" />
                    )}
                  </>
                )}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule-soft pt-4 font-mono text-[10px] font-semibold uppercase tracking-label text-ink-2">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 border border-done bg-done" /> Tomada</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 border border-ink bg-paper" /> Não tomada</span>
          <span className="flex items-center gap-1.5"><span className="today-ring h-3 w-3 border border-ink bg-paper" /> Hoje</span>
        </div>
      </Panel>

      {/* Right panel */}
      <div className="flex flex-col gap-4">

        {/* Streak */}
        <Panel>
          <PanelTitle icon={Flame}>Sequência</PanelTitle>
          <p className="num text-4xl leading-none text-ink">
            {streak} <span className="font-sans text-base font-medium text-ink-2">dias</span>
          </p>
          <p className="mt-2 text-xs font-medium text-ink-2">
            {streak === 0 ? 'Tome hoje para começar.' : streak < 7 ? 'Bom começo! Não pare.' : 'Incrível consistência!'}
          </p>
        </Panel>

        {/* Today toggle */}
        <Panel>
          <PanelTitle icon={Pill}>Hoje</PanelTitle>
          <div className={`mb-3 flex items-center gap-2 border-2 px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-label ${isTodayTaken ? 'border-done text-done' : 'border-ink text-ink-2'}`}>
            {isTodayTaken ? <><Check size={13} strokeWidth={2.6} /> Creatina tomada</> : <><span className="h-2.5 w-2.5 border-2 border-current" /> Não registrado</>}
          </div>
          <button
            onClick={() => toggleDay(todayStr)}
            disabled={!!loadingDay}
            className={`w-full ${isTodayTaken ? 'btn-low' : 'btn-solid'}`}
          >
            {isTodayTaken ? 'Desmarcar hoje' : 'Marcar como tomada'}
          </button>
        </Panel>

        {/* NFC shortcut */}
        <Panel>
          <PanelTitle icon={Wifi}>Atalho NFC</PanelTitle>

          <p className="mb-3 text-xs font-medium text-ink-2">
            Cole a URL no Shortcuts do iPhone. Ao encostar no adesivo da creatina, o dia é marcado automaticamente.
          </p>

          {nfcToken ? (
            <Inset>
              <p className="break-all font-mono text-[10px] leading-relaxed text-ink-2">
                {origin}/api/creatina/toggle?token=<span className="font-semibold text-ink">{nfcToken.slice(0, 12)}…</span>
              </p>
              <button onClick={copyUrl} className="btn btn-sm mt-2 w-full">
                {copied ? <><Check size={12} /> Copiado!</> : <><Copy size={12} /> Copiar URL</>}
              </button>
            </Inset>
          ) : (
            <div className="hatch h-10 animate-pulse border border-ink" />
          )}

          {/* Setup steps */}
          <div className="mt-4 space-y-2 border-t border-rule-soft pt-4">
            <p className="label-muted mb-2">Como configurar</p>
            {[
              'Abra o app Atalhos no iPhone',
              'Automação → Nova Automação → NFC',
              'Escaneie o adesivo na creatina',
              'Adicione ação: Obter conteúdo da URL',
              'Cole a URL copiada acima (método GET)',
              'Ative "Executar sem perguntar"',
            ].map((step, i) => (
              <div key={i} className="flex items-start gap-2">
                <span className="mt-px flex h-4 w-4 shrink-0 items-center justify-center border border-ink bg-ink font-mono text-[9px] font-bold text-paper">{i + 1}</span>
                <span className="text-[11px] font-medium leading-snug text-ink-2">{step}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
