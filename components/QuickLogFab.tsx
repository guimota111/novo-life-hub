'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  addDoc, collection, doc, getDoc, getDocs, increment as fsIncrement, onSnapshot, setDoc, Timestamp,
} from 'firebase/firestore';
import { BookOpen, Brain, Check, Droplet, Dumbbell, GraduationCap, Pill, X, Zap } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { useToday } from '@/lib/useToday';

interface QuickData {
  water_ml: number;
  gym_done: boolean;
  creatine_done: boolean;
  reading_pages: number;
  study_minutes: number;
  meditation_minutes: number;
}

interface QuickGoals {
  water_ml: number;
  reading_pages: number;
  study_minutes: number;
  meditation_minutes: number;
}

interface QuickBook { id: string; name: string }
interface QuickArea { id: string; name: string }

const emptyData: QuickData = {
  water_ml: 0, gym_done: false, creatine_done: false,
  reading_pages: 0, study_minutes: 0, meditation_minutes: 0,
};
const DEFAULT_GOALS: QuickGoals = {
  water_ml: 4000, reading_pages: 10, study_minutes: 120, meditation_minutes: 10,
};

const dateStr = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const getTodayStr = () => dateStr(new Date());

export default function QuickLogFab() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [open, setOpen] = useState(false);
  const [data, setData] = useState<QuickData>(emptyData);
  const [goals, setGoals] = useState<QuickGoals>(DEFAULT_GOALS);
  const [books, setBooks] = useState<QuickBook[]>([]);
  const [areas, setAreas] = useState<QuickArea[]>([]);
  const [bookId, setBookId] = useState('');
  const [areaId, setAreaId] = useState('');
  const [busy, setBusy] = useState(false);
  // Vira à meia-noite com o app aberto (o FAB fica montado o tempo todo).
  const todayKey = useToday();

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, 'users', user.uid, 'daily_logs', todayKey), (snap) => {
      setData(snap.exists() ? { ...emptyData, ...(snap.data() as Partial<QuickData>) } : emptyData);
    });
    return () => unsub();
  }, [user, todayKey]);

  useEffect(() => {
    if (!user) return;
    getDoc(doc(db, 'users', user.uid, 'settings', 'goals')).then((snap) => {
      setGoals({ ...DEFAULT_GOALS, ...(snap.exists() ? (snap.data() as Partial<QuickGoals>) : {}) });
    });
    getDocs(collection(db, 'users', user.uid, 'books')).then((snap) => {
      const reading = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as { name: string; status: string }) }))
        .filter((b) => b.status === 'reading')
        .map(({ id, name }) => ({ id, name }));
      setBooks(reading);
      setBookId((prev) => (prev && reading.some((b) => b.id === prev) ? prev : reading[0]?.id ?? ''));
    });
    getDocs(collection(db, 'users', user.uid, 'study_areas')).then((snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, name: (d.data() as { name: string }).name }));
      setAreas(list);
      setAreaId((prev) => (prev && list.some((a) => a.id === prev) ? prev : list[0]?.id ?? ''));
    });
  }, [user]);

  // Auto-abre vindo dos atalhos do manifest (?quick=water|gym)
  useEffect(() => {
    const quick = searchParams.get('quick');
    if (['water', 'gym', 'creatine', 'reading', 'study', 'meditation'].includes(quick ?? '')) {
      setOpen(true);
      router.replace('/');
    }
  }, [searchParams, router]);

  const writeLog = useCallback(async (fields: Record<string, unknown>) => {
    if (!user) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'users', user.uid, 'daily_logs', getTodayStr()), {
        ...fields, updatedAt: new Date(),
      }, { merge: true });
    } finally {
      setBusy(false);
    }
  }, [user]);

  const addWater = (ml: number) => writeLog({ water_ml: fsIncrement(ml) });
  const toggleGym = () => writeLog({ gym_done: !data.gym_done });
  const toggleCreatine = () => writeLog({ creatine_done: !data.creatine_done });

  const addReading = async (pages: number) => {
    if (!user || !bookId) return;
    setBusy(true);
    try {
      await addDoc(collection(db, 'users', user.uid, 'reading_sessions'), {
        bookId, pagesRead: pages, date: getTodayStr(), createdAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'users', user.uid, 'daily_logs', getTodayStr()), {
        reading_pages: fsIncrement(pages), updatedAt: new Date(),
      }, { merge: true });
    } finally {
      setBusy(false);
    }
  };

  const addStudy = async (minutes: number) => {
    if (!user || !areaId) return;
    setBusy(true);
    try {
      await addDoc(collection(db, 'users', user.uid, 'study_sessions'), {
        areaId, subArea: '', topic: 'Registro rápido', date: getTodayStr(),
        durationMinutes: minutes, notes: null, createdAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'users', user.uid, 'daily_logs', getTodayStr()), {
        study_minutes: fsIncrement(minutes), updatedAt: new Date(),
      }, { merge: true });
    } finally {
      setBusy(false);
    }
  };

  const addMeditation = async (minutes: number) => {
    if (!user) return;
    setBusy(true);
    try {
      await addDoc(collection(db, 'users', user.uid, 'meditation_sessions'), {
        date: getTodayStr(), durationMinutes: minutes, notes: null, createdAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'users', user.uid, 'daily_logs', getTodayStr()), {
        meditation_minutes: fsIncrement(minutes), updatedAt: new Date(),
      }, { merge: true });
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;

  return (
    <>
      {/* z-40: o FAB fica sob os modais das páginas (z-50), senão no celular ele
          cobre o botão de salvar dos formulários. */}
      <button
        onClick={() => setOpen(true)}
        aria-label="Registro rápido"
        className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-done text-white shadow-glow transition-transform hover:-translate-y-0.5 active:scale-95 md:bottom-6 md:right-6"
      >
        <Zap size={22} strokeWidth={2.4} />
      </button>

      {open && (
        <div className="fixed inset-0 z-50">
          <div className="scrim absolute inset-0" onClick={() => setOpen(false)} />

          <div className="absolute bottom-0 left-0 right-0 max-h-[85dvh] overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-[28px] bg-paper shadow-card-lg md:bottom-24 md:left-auto md:right-6 md:w-96 md:rounded-[24px]" role="dialog" aria-modal="true" aria-label="Registro rápido">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-rule-soft bg-paper px-5 py-4">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-done-soft text-done"><Zap size={15} strokeWidth={2.4} /></span>
                <h2 className="text-[17px] font-black text-ink">Registro rápido</h2>
              </div>
              <button onClick={() => setOpen(false)} className="btn btn-icon" aria-label="Fechar">
                <X size={15} />
              </button>
            </div>

            <div className="space-y-3 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {/* Água */}
              <div className="inset">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Droplet size={14} className="text-ink" strokeWidth={2.4} />
                    <span className="label">Água</span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-ink-2">
                    <span className="text-ink">{data.water_ml}</span> / {goals.water_ml} ml
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[{ l: '250ml', v: 250 }, { l: '500ml', v: 500 }, { l: '750ml', v: 750 }, { l: '1L', v: 1000 }].map((opt) => (
                    <button
                      key={opt.v}
                      onClick={() => addWater(opt.v)}
                      disabled={busy}
                      className="btn btn-sm"
                    >
                      +{opt.l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Academia */}
              <button
                onClick={toggleGym}
                disabled={busy}
                className={`w-full justify-between px-3 py-3 ${data.gym_done ? 'btn-done' : 'btn'}`}
              >
                <span className="flex items-center gap-2">
                  <Dumbbell size={14} strokeWidth={2.4} />
                  Academia
                </span>
                {data.gym_done ? <Check size={14} strokeWidth={3} /> : <span className="label-muted">Marcar treino</span>}
              </button>

              {/* Creatina */}
              <button
                onClick={toggleCreatine}
                disabled={busy}
                className={`w-full justify-between px-3 py-3 ${data.creatine_done ? 'btn-done' : 'btn'}`}
              >
                <span className="flex items-center gap-2">
                  <Pill size={14} strokeWidth={2.4} />
                  Creatina
                </span>
                {data.creatine_done ? <Check size={14} strokeWidth={3} /> : <span className="label-muted">Marcar creatina</span>}
              </button>

              {/* Leitura */}
              <div className="inset">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen size={14} className="text-ink" strokeWidth={2.4} />
                    <span className="label">Leitura</span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-ink-2">
                    <span className="text-ink">{data.reading_pages}</span> / {goals.reading_pages} pág.
                  </span>
                </div>
                {books.length === 0 ? (
                  <p className="text-xs font-medium text-ink-2">Adicione um livro em &quot;Leitura&quot; para registrar páginas.</p>
                ) : (
                  <>
                    {books.length > 1 && (
                      <select
                        value={bookId}
                        onChange={(e) => setBookId(e.target.value)}
                        className="input mb-2 py-1.5 sm:text-xs"
                      >
                        {books.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {[5, 10, 20, 30].map((p) => (
                        <button
                          key={p}
                          onClick={() => addReading(p)}
                          disabled={busy}
                          className="btn btn-sm"
                        >
                          +{p}pág
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Estudo */}
              <div className="inset">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GraduationCap size={14} className="text-ink" strokeWidth={2.4} />
                    <span className="label">Estudo</span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-ink-2">
                    <span className="text-ink">{data.study_minutes}</span> / {goals.study_minutes} min
                  </span>
                </div>
                {areas.length === 0 ? (
                  <p className="text-xs font-medium text-ink-2">Adicione uma área em &quot;Estudo&quot; para registrar sessões.</p>
                ) : (
                  <>
                    {areas.length > 1 && (
                      <select
                        value={areaId}
                        onChange={(e) => setAreaId(e.target.value)}
                        className="input mb-2 py-1.5 sm:text-xs"
                      >
                        {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {[15, 30, 45, 60].map((m) => (
                        <button
                          key={m}
                          onClick={() => addStudy(m)}
                          disabled={busy}
                          className="btn btn-sm"
                        >
                          +{m}min
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Meditação */}
              <div className="inset">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Brain size={14} className="text-ink" strokeWidth={2.4} />
                    <span className="label">Meditação</span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-ink-2">
                    <span className="text-ink">{data.meditation_minutes}</span> / {goals.meditation_minutes} min
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[5, 10, 15, 30].map((m) => (
                    <button
                      key={m}
                      onClick={() => addMeditation(m)}
                      disabled={busy}
                      className="btn btn-sm"
                    >
                      +{m}min
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
