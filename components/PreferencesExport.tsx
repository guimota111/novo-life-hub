'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { Check, Copy, Download, FileText, Square, CheckSquare } from 'lucide-react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Modal, Seg, cx } from '@/components/ui';
import { MEDIA_CONFIGS, type MediaItem, type MediaKind } from '@/lib/media';
import {
  buildPreferencesMarkdown, preferencesFileName, DEFAULT_PREF_OPTIONS, KIND_LABEL,
  type BookItem, type PreferenceKind, type PreferencesData, type PreferencesOptions,
} from '@/lib/preferencesMarkdown';

export type { PreferenceKind };

const ALL_KINDS: PreferenceKind[] = ['movies', 'series', 'games', 'books'];

// Botão "Exportar .md" usado nas páginas de Filmes, Séries, Jogos e Leitura.
// Abre o modal já com a coleção da página marcada; dá para trocar entre
// "só esta página" e "todas as 4".
export function PreferencesExportButton({ kind, className }: { kind: PreferenceKind; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className={className} onClick={() => setOpen(true)} title="Gerar arquivo .md com suas notas e preferências para mandar a uma IA">
        <FileText size={14} /> Exportar .md
      </Button>
      {open && <PreferencesExportModal current={kind} onClose={() => setOpen(false)} />}
    </>
  );
}

type Scope = 'page' | 'all';

export function PreferencesExportModal({ current, onClose }: { current: PreferenceKind; onClose: () => void }) {
  const { user } = useAuth();
  const [scope, setScope] = useState<Scope>('page');
  const [kinds, setKinds] = useState<PreferenceKind[]>([current]);
  const [opts, setOpts] = useState<PreferencesOptions>(DEFAULT_PREF_OPTIONS);
  const [cache, setCache] = useState<Partial<Record<PreferenceKind, MediaItem[] | BookItem[]>>>({});
  const [loadingKinds, setLoadingKinds] = useState<PreferenceKind[]>([]);
  const [copied, setCopied] = useState(false);

  // troca de escopo: "page" marca só a coleção atual; "all" marca as quatro
  const applyScope = (s: Scope) => {
    setScope(s);
    setKinds(s === 'all' ? ALL_KINDS : [current]);
  };
  const toggleKind = (k: PreferenceKind) => {
    setKinds(prev => {
      const next = prev.includes(k) ? prev.filter(x => x !== k) : ALL_KINDS.filter(x => x === k || prev.includes(x));
      setScope(next.length === 4 ? 'all' : 'page');
      return next;
    });
  };

  const load = useCallback(async (k: PreferenceKind) => {
    if (!user) return;
    setLoadingKinds(prev => [...prev, k]);
    try {
      if (k === 'books') {
        const snap = await getDocs(collection(db, 'users', user.uid, 'books'));
        const books: BookItem[] = snap.docs.map(d => {
          const b = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            name: String(b.name ?? ''),
            author: String(b.author ?? ''),
            genres: Array.isArray(b.genres) ? (b.genres as string[]) : [],
            totalPages: Number(b.totalPages ?? 0),
            startDate: typeof b.startDate === 'string' ? b.startDate : undefined,
            finishDate: typeof b.finishDate === 'string' ? b.finishDate : undefined,
            rating: typeof b.rating === 'number' ? b.rating : undefined,
            status: b.status === 'finished' ? 'finished' : 'reading',
            notes: typeof b.notes === 'string' ? b.notes : undefined,
          };
        });
        setCache(prev => ({ ...prev, books }));
      } else {
        const cfg = MEDIA_CONFIGS[k as MediaKind];
        const snap = await getDocs(collection(db, 'users', user.uid, cfg.collection));
        const items = snap.docs.map(d => cfg.fromDoc(d.id, d.data() as Record<string, unknown>));
        setCache(prev => ({ ...prev, [k]: items }));
      }
    } catch (e) { console.error(e); }
    finally { setLoadingKinds(prev => prev.filter(x => x !== k)); }
  }, [user]);

  useEffect(() => {
    kinds.forEach(k => { if (!(k in cache) && !loadingKinds.includes(k)) load(k); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kinds, cache, load]);

  const ready = kinds.every(k => k in cache);

  const markdown = useMemo(() => {
    if (!ready) return '';
    const data: PreferencesData = {};
    kinds.forEach(k => {
      if (k === 'books') data.books = cache.books as BookItem[];
      else data[k] = cache[k] as MediaItem[];
    });
    return buildPreferencesMarkdown(data, opts);
  }, [ready, kinds, cache, opts]);

  const fileName = preferencesFileName(ALL_KINDS.filter(k => kinds.includes(k)));

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard bloqueado: o usuário pode copiar da caixa */ }
  }

  function download() {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const counts = (k: PreferenceKind) => {
    const list = cache[k];
    if (!list) return loadingKinds.includes(k) ? '…' : '';
    return String(list.length);
  };

  return (
    <Modal title="Exportar preferências" eyebrow="Arquivo .md para a IA" onClose={onClose} wide>
      <div className="space-y-4">
        <p className="text-sm font-medium text-ink-2">
          Gera um Markdown com suas notas, gêneros favoritos, listas e observações, pronto para colar numa conversa e pedir indicações.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <Seg<Scope> value={scope} onChange={applyScope} options={[
            { value: 'page', label: `Só ${KIND_LABEL[current]}` },
            { value: 'all', label: 'Todas as 4' },
          ]} />
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {ALL_KINDS.map(k => {
            const on = kinds.includes(k);
            return (
              <button key={k} type="button" onClick={() => toggleKind(k)}
                className={cx('flex items-center justify-between gap-2 border-2 border-ink px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-label transition-colors',
                  on ? 'bg-ink text-paper' : 'bg-paper text-ink hover:bg-paper-2')}>
                <span className="inline-flex items-center gap-2">{on ? <CheckSquare size={14} /> : <Square size={14} />}{KIND_LABEL[k]}</span>
                <span className={on ? 'text-paper' : 'text-ink-3'}>{counts(k)}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {([
            ['includeQueued', 'Incluir fila / backlog'],
            ['includeDropped', 'Incluir abandonados'],
            ['includeNotes', 'Incluir observações'],
          ] as [keyof PreferencesOptions, string][]).map(([key, label]) => (
            <label key={key} className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
              <input type="checkbox" className="h-4 w-4 accent-black" checked={opts[key]} onChange={e => setOpts(o => ({ ...o, [key]: e.target.checked }))} />
              {label}
            </label>
          ))}
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="label-muted">Prévia · {fileName}</span>
            <span className="label-muted">{markdown.length.toLocaleString('pt-BR')} caracteres</span>
          </div>
          <textarea readOnly value={ready ? markdown : 'Carregando…'} className="input h-64 resize-y font-mono text-[11px] leading-relaxed" />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="solid" className="flex-1" onClick={download} disabled={!ready || kinds.length === 0}>
            <Download size={14} /> Baixar .md
          </Button>
          <Button className="flex-1" onClick={copy} disabled={!ready || kinds.length === 0}>
            {copied ? <><Check size={14} /> Copiado</> : <><Copy size={14} /> Copiar texto</>}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
