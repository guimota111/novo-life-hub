'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  collection, doc, getDocs, addDoc, deleteDoc, setDoc, increment, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { Wind, Play, Pause, RotateCcw, Plus, Minus, Check, Trash2 } from 'lucide-react';
import { Panel, PanelTitle, Seg, StatTile, Field, Button, Empty, Tag } from '@/components/ui';

interface MeditationSession {
  id: string;
  date: string;
  durationMinutes: number;
  notes?: string;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fmtMin(min: number) {
  if (min < 60) return `${min}min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

export default function MeditacaoPage() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<MeditationSession[]>([]);
  const [loading, setLoading] = useState(true);

  // Timer
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Input mode
  const [useTimer, setUseTimer] = useState(true);
  const [manualMinutes, setManualMinutes] = useState(10);

  // Session save form
  const [ssDate, setSsDate] = useState(todayStr());
  const [ssNotes, setSsNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Timer effect
  useEffect(() => {
    if (timerRunning) {
      intervalRef.current = setInterval(() => setTimerSeconds(s => s + 1), 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [timerRunning]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'users', user.uid, 'meditation_sessions'));
      setSessions(snap.docs.map(d => ({ id: d.id, ...d.data() } as MeditationSession)));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  const durationMinutes = useTimer
    ? Math.max(1, Math.round(timerSeconds / 60))
    : manualMinutes;

  const timerMM = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
  const timerSS = String(timerSeconds % 60).padStart(2, '0');

  async function handleSave() {
    if (!user || (useTimer && timerSeconds < 30)) return;
    setSaving(true);
    try {
      const ref = await addDoc(collection(db, 'users', user.uid, 'meditation_sessions'), {
        date: ssDate,
        durationMinutes,
        notes: ssNotes || null,
        createdAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'users', user.uid, 'daily_logs', ssDate), {
        meditation_minutes: increment(durationMinutes),
        updatedAt: new Date(),
      }, { merge: true });
      setSessions(prev => [...prev, {
        id: ref.id, date: ssDate, durationMinutes, notes: ssNotes || undefined,
      }]);
      setTimerSeconds(0);
      setTimerRunning(false);
      setManualMinutes(10);
      setSsNotes('');
      setSsDate(todayStr());
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!user) return;
    await deleteDoc(doc(db, 'users', user.uid, 'meditation_sessions', id));
    setSessions(prev => prev.filter(s => s.id !== id));
  }

  const totalThisMonth = sessions
    .filter(s => s.date.startsWith(todayStr().slice(0, 7)))
    .reduce((a, s) => a + s.durationMinutes, 0);

  const canSave = useTimer ? timerSeconds >= 30 && !timerRunning : manualMinutes >= 1;

  return (
    <div className="space-y-4 sm:space-y-5">

      {/* Stats strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          { label: 'Sessões este mês', value: String(sessions.filter(s => s.date.startsWith(todayStr().slice(0, 7))).length) },
          { label: 'Minutos este mês', value: fmtMin(totalThisMonth) },
          { label: 'Total de sessões', value: String(sessions.length) },
        ].map(item => (
          <StatTile key={item.label} label={item.label} value={item.value} />
        ))}
      </div>

      <div className="grid items-start gap-4 sm:gap-5 2xl:grid-cols-2">
      {/* Timer / Entry card */}
      <Panel>
        <PanelTitle icon={Wind} right={
          useTimer && timerSeconds > 0
            ? <Tag tone={timerRunning ? 'done' : 'part'}>{timerRunning ? 'Meditando' : 'Pausado'}</Tag>
            : undefined
        }>
          Nova sessão
        </PanelTitle>

        {/* Mode toggle */}
        <Seg<'timer' | 'manual'>
          grow
          className="mb-6"
          value={useTimer ? 'timer' : 'manual'}
          onChange={v => setUseTimer(v === 'timer')}
          options={[{ value: 'timer', label: 'Timer' }, { value: 'manual', label: 'Manual' }]}
        />

        {useTimer ? (
          <div className="flex flex-col items-center gap-6">
            <div className={`num text-6xl leading-none transition-colors ${
              timerRunning ? 'text-done' : timerSeconds > 0 ? 'text-ink' : 'text-ink-3'
            }`}>
              {timerMM}:{timerSS}
            </div>
            <div className="flex gap-3">
              <Button
                variant={timerRunning ? 'outline' : 'solid'}
                onClick={() => setTimerRunning(r => !r)}
                className="px-6 py-3"
              >
                {timerRunning
                  ? <><Pause size={16} /> Pausar</>
                  : <><Play size={16} /> {timerSeconds > 0 ? 'Retomar' : 'Iniciar'}</>
                }
              </Button>
              <Button
                onClick={() => { setTimerRunning(false); setTimerSeconds(0); }}
                className="px-4 py-3"
                aria-label="Zerar"
              >
                <RotateCcw size={14} />
              </Button>
            </div>
            {timerSeconds > 0 && !timerRunning && (
              <p className="label-muted">{durationMinutes} min registrados</p>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center gap-5">
              <Button
                onClick={() => setManualMinutes(m => Math.max(1, m - 1))}
                className="h-11 w-11 p-0"
                aria-label="Menos um minuto"
              >
                <Minus size={16} />
              </Button>
              <span className="num min-w-[80px] text-center text-5xl leading-none text-ink">{manualMinutes}</span>
              <Button
                onClick={() => setManualMinutes(m => m + 1)}
                className="h-11 w-11 p-0"
                aria-label="Mais um minuto"
              >
                <Plus size={16} />
              </Button>
            </div>
            <p className="label-muted">minutos</p>
            <div className="flex flex-wrap justify-center gap-2">
              {[5, 10, 15, 20, 30].map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setManualMinutes(m)}
                  className={manualMinutes === m ? 'tag-solid px-2.5 py-1.5' : 'tag px-2.5 py-1.5 hover:bg-paper-2'}
                >
                  {m}min
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Save section */}
        <div className="rule mt-6 space-y-4 pt-5">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data">
              <input
                type="date"
                value={ssDate}
                onChange={e => setSsDate(e.target.value)}
                className="input"
              />
            </Field>
            <Field label="Duração">
              <div className="inset flex h-[42px] items-center">
                <span className="num text-sm text-ink">{durationMinutes} min</span>
              </div>
            </Field>
          </div>

          <Field label="Observações (opcional)">
            <input
              value={ssNotes}
              onChange={e => setSsNotes(e.target.value)}
              placeholder="Como foi a sessão?"
              className="input"
            />
          </Field>

          <Button
            variant="solid"
            onClick={handleSave}
            disabled={saving || !canSave}
            className="w-full py-3"
          >
            {saving ? 'Salvando...' : <><Check size={16} /> Salvar sessão</>}
          </Button>
          {useTimer && timerSeconds < 30 && timerSeconds > 0 && (
            <p className="text-center text-[11px] text-ink-3">Mínimo de 30 segundos para salvar</p>
          )}
        </div>
      </Panel>

      {/* History */}
      <Panel>
        <PanelTitle right={`${sessions.length} registro${sessions.length === 1 ? '' : 's'}`}>Histórico</PanelTitle>
        {loading ? (
          <p className="py-4 text-center text-sm text-ink-3">Carregando...</p>
        ) : sessions.length === 0 ? (
          <Empty>Nenhuma sessão registrada ainda.</Empty>
        ) : (
          <div className="divide-y divide-rule-soft">
            {[...sessions]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map(s => (
                <div key={s.id} className="flex items-center gap-3 py-2.5">
                  <Wind size={14} className="shrink-0 text-ink" strokeWidth={2.4} />
                  <div className="min-w-0 flex-1">
                    <p className="num text-sm text-ink">{fmtMin(s.durationMinutes)}</p>
                    {s.notes && <p className="truncate text-xs text-ink-2">{s.notes}</p>}
                  </div>
                  <p className="shrink-0 font-mono text-[11px] font-semibold text-ink-2">
                    {new Date(s.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleDelete(s.id)}
                    aria-label="Apagar sessão"
                    className="shrink-0 p-1 text-ink-3 transition-colors hover:text-low"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
          </div>
        )}
      </Panel>
      </div>

    </div>
  );
}
