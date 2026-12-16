'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import {
  Play, Pause, Square, Plus, X, Clock, Smartphone, Copy, Check, AlertTriangle,
} from 'lucide-react';
import {
  ActiveSession, MAX_SESSION_MINUTES,
  newSession, elapsedMs, pause as pauseSession, resume as resumeSession,
  addTopic as addTopicTo, topicsWithMinutes, formatElapsed, sessionDate,
} from '@/lib/studyTimer';
import { Panel, Field, inputCls, Button, Modal, Tag, cx } from '@/components/ui';
import { copyText, randomId } from '@/lib/platform';

export interface FinishPayload {
  areaId: string | null;
  subArea: string;
  topics: { name: string; minutes: number }[];
  date: string;
  durationMinutes: number;
  notes: string;
  startedAt: number;
  endedAt: number;
}

interface Props {
  areas: { id: string; name: string; colorKey: string }[];
  subAreaSuggestions: (areaId: string) => string[];
  onFinish: (payload: FinishPayload) => Promise<void>;
}

export default function StudyTimer({ areas, subAreaSuggestions, onFinish }: Props) {
  const { user } = useAuth();

  const [active, setActive] = useState<ActiveSession | null>(null);
  const [loaded, setLoaded]  = useState(false);
  const [now, setNow]        = useState(() => Date.now());
  const [topicDraft, setTopicDraft] = useState('');
  const [busy, setBusy] = useState(false);

  // finalizacao
  const [finishing, setFinishing] = useState(false);
  const [fnDuration, setFnDuration] = useState('');
  const [fnNotes,    setFnNotes]    = useState('');
  const [fnTopics,   setFnTopics]   = useState<{ name: string; minutes: number }[]>([]);
  const [fnSaving,   setFnSaving]   = useState(false);

  // atalhos do iPhone
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [token,  setToken]  = useState<string | null>(null);
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState<string | null>(null);

  const topicInputRef = useRef<HTMLInputElement>(null);

  const ref = useCallback(
    () => (user ? doc(db, 'users', user.uid, 'study_active', 'current') : null),
    [user],
  );

  // A sessao ativa vem por onSnapshot: o que o Atalho do iPhone fizer
  // (iniciar, pausar, encerrar) aparece aqui sem precisar recarregar.
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid, 'study_active', 'current'),
      snap => {
        setActive(snap.exists() ? (snap.data() as ActiveSession) : null);
        setLoaded(true);
      },
      e => { console.error('Erro na sessao ativa:', e); setLoaded(true); },
    );
    return () => unsub();
  }, [user]);

  // Tique do relogio — so enquanto estiver rodando.
  useEffect(() => {
    if (!active || active.status !== 'running') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);

  useEffect(() => { setOrigin(window.location.origin); }, []);

  const ms      = active ? elapsedMs(active, now) : 0;
  const minutes = Math.round(ms / 60_000);
  const overCap = minutes > MAX_SESSION_MINUTES;

  const liveTopics = useMemo(
    () => (active ? topicsWithMinutes(active.topics ?? [], ms) : []),
    [active, ms],
  );

  const save = useCallback(async (next: ActiveSession) => {
    const r = ref();
    if (!r) return;
    setActive(next);                      // otimista: o relogio nao trava esperando a rede
    await setDoc(r, { ...next, updatedAt: Date.now() });
  }, [ref]);

  async function handleStart() {
    if (!user || busy) return;
    setBusy(true);
    try {
      await save(newSession({ areaId: areas[0]?.id ?? null, subArea: '' }));
      setTimeout(() => topicInputRef.current?.focus(), 50);
    } finally { setBusy(false); }
  }

  async function handlePauseResume() {
    if (!active || busy) return;
    setBusy(true);
    try {
      await save(active.status === 'running' ? pauseSession(active) : resumeSession(active));
    } finally { setBusy(false); }
  }

  async function handleAddTopic() {
    if (!active || !topicDraft.trim()) return;
    await save(addTopicTo(active, topicDraft));
    setTopicDraft('');
    topicInputRef.current?.focus();
  }

  async function handleRemoveTopic(index: number) {
    if (!active) return;
    await save({ ...active, topics: (active.topics ?? []).filter((_, i) => i !== index) });
  }

  async function handleFieldChange(patch: Partial<ActiveSession>) {
    if (!active) return;
    await save({ ...active, ...patch });
  }

  function openFinish() {
    if (!active) return;
    const total = elapsedMs(active, Date.now());
    const mins  = Math.round(total / 60_000);
    setFnTopics(topicsWithMinutes(active.topics ?? [], total));
    // Passou do teto: ja sugere o corte, mas o valor continua editavel.
    setFnDuration(String(mins > MAX_SESSION_MINUTES ? MAX_SESSION_MINUTES : mins));
    setFnNotes(active.notes ?? '');
    setFinishing(true);
  }

  async function handleConfirmFinish() {
    if (!active || fnSaving) return;
    const dur = Number(fnDuration);
    if (!Number.isFinite(dur) || dur < 1) return;
    setFnSaving(true);
    try {
      await onFinish({
        areaId: active.areaId,
        subArea: active.subArea ?? '',
        topics: fnTopics.filter(t => t.name.trim()),
        date: sessionDate(active.startedAt),
        durationMinutes: Math.round(dur),
        notes: fnNotes,
        startedAt: active.startedAt,
        endedAt: Date.now(),
      });
      const r = ref();
      if (r) await deleteDoc(r);
      setActive(null);
      setFinishing(false);
      setTopicDraft('');
    } finally { setFnSaving(false); }
  }

  async function handleDiscard() {
    const r = ref();
    if (!r) return;
    if (!confirm('Descartar esta sessão? O tempo não será registrado.')) return;
    await deleteDoc(r);
    setActive(null);
    setFinishing(false);
  }

  // ── atalhos do iPhone ──────────────────────────────────────────────────────
  const loadToken = useCallback(async () => {
    if (!user) return;
    const r = doc(db, 'nfc_tokens', user.uid);
    const snap = await getDoc(r);
    if (snap.exists()) {
      setToken(snap.data().token);
    } else {
      const t = randomId();
      await setDoc(r, { token: t, userId: user.uid });
      setToken(t);
    }
  }, [user]);

  useEffect(() => { if (showShortcuts) loadToken(); }, [showShortcuts, loadToken]);

  function copy(text: string, key: string) {
    void copyText(text);
    setCopied(key);
    setTimeout(() => setCopied(c => (c === key ? null : c)), 1500);
  }

  const shortcutUrls = useMemo(() => {
    const base = `${origin}/api/study/timer?token=${token ?? 'SEU_TOKEN'}`;
    return [
      { key: 'start',  label: 'Iniciar estudo', url: `${base}&action=start` },
      { key: 'pause',  label: 'Pausar',         url: `${base}&action=pause` },
      { key: 'resume', label: 'Retomar',        url: `${base}&action=resume` },
      { key: 'stop',   label: 'Terminar',       url: `${base}&action=stop` },
    ];
  }, [origin, token]);

  if (!loaded) return null;

  // ── sem sessao: so o botao de iniciar ──────────────────────────────────────
  if (!active) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="solid" onClick={handleStart} disabled={busy} className="px-5">
            <Play size={15} /> Iniciar Estudo
          </Button>
          <Button size="sm" onClick={() => setShowShortcuts(v => !v)} className="py-2">
            <Smartphone size={12} /> Atalhos do iPhone
          </Button>
        </div>
        {showShortcuts && <ShortcutPanel urls={shortcutUrls} copied={copied} onCopy={copy} />}
      </div>
    );
  }

  // ── sessao em andamento ────────────────────────────────────────────────────
  const running = active.status === 'running';
  const subs    = subAreaSuggestions(active.areaId ?? '');

  return (
    <div className="space-y-3">
      <Panel className={cx('transition-colors', running ? 'border-done' : 'border-part')}>

        {/* cronometro */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Tag tone={running ? 'done' : 'part'}>
              <span className={cx('h-1.5 w-1.5 bg-current', running && 'animate-pulse')} />
              {running ? 'Estudando' : 'Pausado'}
            </Tag>
            <p className="num mt-2 text-5xl leading-none text-ink">
              {formatElapsed(ms)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={handlePauseResume} disabled={busy}>
              {running ? <><Pause size={15} /> Pausar</> : <><Play size={15} /> Retomar</>}
            </Button>
            <Button variant="solid" onClick={openFinish}>
              <Square size={15} /> Terminar
            </Button>
            <Button variant="low" size="icon" onClick={handleDiscard} title="Descartar sessão" aria-label="Descartar sessão" className="h-9 w-9">
              <X size={15} />
            </Button>
          </div>
        </div>

        {overCap && (
          <p className="mt-4 flex items-center gap-2 border-2 border-low px-3 py-2 text-xs font-semibold text-low">
            <AlertTriangle size={13} className="shrink-0" />
            Passou de {MAX_SESSION_MINUTES / 60}h. Se esqueceu o cronômetro rodando, ajuste a duração ao terminar.
          </p>
        )}

        {/* area e subarea — editaveis a qualquer momento, inclusive depois de
            iniciar pelo Atalho do iPhone */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Field label="Grande área">
            <select className={inputCls} value={active.areaId ?? ''}
              onChange={e => handleFieldChange({ areaId: e.target.value || null, subArea: '' })}>
              <option value="">Definir depois...</option>
              {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <Field label="Pequena área">
            <input className={inputCls} list="timer-subarea-list" value={active.subArea ?? ''}
              onChange={e => handleFieldChange({ subArea: e.target.value })}
              placeholder="Ex: Hematopatologia" />
            <datalist id="timer-subarea-list">
              {subs.map(s => <option key={s} value={s} />)}
            </datalist>
          </Field>
        </div>

        {/* topicos ao vivo */}
        <div className="mt-5">
          <label className="field-label">
            Tópicos ({liveTopics.length})
          </label>
          <div className="flex gap-2">
            <input ref={topicInputRef} className={cx(inputCls, 'min-w-0 flex-1')} value={topicDraft}
              onChange={e => setTopicDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddTopic(); } }}
              placeholder="O que você está estudando agora?" />
            <Button onClick={handleAddTopic} disabled={!topicDraft.trim()} className="shrink-0 px-4" aria-label="Adicionar tópico">
              <Plus size={16} />
            </Button>
          </div>

          {liveTopics.length > 0 && (
            <ul className="mt-3 divide-y divide-rule-soft border-t border-rule-soft">
              {liveTopics.map((t, i) => (
                <li key={i} className="flex items-center gap-3 py-2">
                  <span className="font-mono text-xs font-semibold text-ink-3">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{t.name}</span>
                  <span className="flex items-center gap-1 font-mono text-xs font-semibold text-ink-2">
                    <Clock size={11} /> {t.minutes} min
                  </span>
                  <button type="button" onClick={() => handleRemoveTopic(i)} aria-label="Remover tópico"
                    className="text-ink-3 transition-colors hover:text-low">
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      <div className="flex justify-end">
        <Button size="sm" onClick={() => setShowShortcuts(v => !v)} className="py-2">
          <Smartphone size={12} /> Atalhos do iPhone
        </Button>
      </div>
      {showShortcuts && <ShortcutPanel urls={shortcutUrls} copied={copied} onCopy={copy} />}

      {/* resumo antes de salvar */}
      {finishing && (
        <Modal title="Terminar sessão" onClose={() => setFinishing(false)}>
          <div className="space-y-4">
            {Math.round(elapsedMs(active, now) / 60_000) > MAX_SESSION_MINUTES && (
              <p className="flex items-start gap-2 border-2 border-low px-3 py-2 text-xs font-semibold text-low">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                O cronômetro marcou {Math.round(elapsedMs(active, now) / 60_000)} min.
                Sugeri {MAX_SESSION_MINUTES} min, mas o valor abaixo é seu.
              </p>
            )}

            <Field label="Duração (min) *">
              <input className={inputCls} type="number" min={1} value={fnDuration}
                onChange={e => setFnDuration(e.target.value)} />
            </Field>

            <Field label="Grande área">
              <select className={inputCls} value={active.areaId ?? ''}
                onChange={e => handleFieldChange({ areaId: e.target.value || null, subArea: '' })}>
                <option value="">Sem área</option>
                {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>

            <Field label="Pequena área">
              <input className={inputCls} value={active.subArea ?? ''}
                onChange={e => handleFieldChange({ subArea: e.target.value })} />
            </Field>

            <Field label="Tópicos">
              {fnTopics.length === 0 ? (
                <p className="inset text-xs font-medium text-ink-2">
                  Nenhum tópico anotado.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {fnTopics.map((t, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <input className={cx(inputCls, 'min-w-0 flex-1')} value={t.name}
                        onChange={e => setFnTopics(list =>
                          list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                      <input className={cx(inputCls, 'num w-20 shrink-0 px-2 text-center')}
                        type="number" min={0} value={t.minutes}
                        onChange={e => setFnTopics(list =>
                          list.map((x, j) => (j === i ? { ...x, minutes: Number(e.target.value) } : x)))} />
                      <button type="button" onClick={() => setFnTopics(list => list.filter((_, j) => j !== i))}
                        aria-label="Remover tópico"
                        className="shrink-0 text-ink-3 transition-colors hover:text-low">
                        <X size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Field>

            <Field label="Observações">
              <textarea className={cx(inputCls, 'resize-none')} rows={2} value={fnNotes}
                onChange={e => setFnNotes(e.target.value)} placeholder="Opcional..." />
            </Field>

            <Button variant="solid" onClick={handleConfirmFinish}
              disabled={fnSaving || !Number(fnDuration) || Number(fnDuration) < 1}
              className="w-full">
              {fnSaving ? 'Salvando...' : <><Check size={14} /> Salvar sessão</>}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ShortcutPanel({
  urls, copied, onCopy,
}: {
  urls: { key: string; label: string; url: string }[];
  copied: string | null;
  onCopy: (text: string, key: string) => void;
}) {
  return (
    <Panel>
      <div className="flex items-start gap-3">
        <Smartphone size={18} className="mt-0.5 shrink-0 text-ink" strokeWidth={2.2} />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-ink">Controlar o estudo pelo iPhone</p>
          <p className="mt-1.5 text-sm text-ink-2">
            No app Atalhos, crie um atalho com a ação <strong className="font-bold text-ink">Obter conteúdo da URL</strong> e
            cole um dos endereços abaixo. Ao iniciar por aqui, a grande e a pequena área ficam em branco — é só
            preencher nesta página depois, com a sessão já rodando.
          </p>
          <div className="mt-4 divide-y divide-rule-soft border-y border-rule-soft">
            {urls.map(u => (
              <div key={u.key} className="flex items-center gap-3 py-2">
                <span className="label w-24 shrink-0">{u.label}</span>
                <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-2">{u.url}</code>
                <button type="button" onClick={() => onCopy(u.url, u.key)} aria-label={`Copiar endereço: ${u.label}`}
                  className="shrink-0 text-ink-3 transition-colors hover:text-ink">
                  {copied === u.key ? <Check size={14} className="text-done" /> : <Copy size={14} />}
                </button>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-ink-3">
            A resposta traz o campo <code className="font-mono text-ink-2">mensagem</code>, pronto para usar em
            uma notificação do atalho. O token é o mesmo dos outros atalhos do app — não compartilhe.
          </p>
        </div>
      </div>
    </Panel>
  );
}
