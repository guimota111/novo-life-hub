'use client';

import { useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { parseSmartGymExport } from '@/lib/smartgym';
import { buildImportPlan, fmtDatePt, writeImportPlan, type ImportPlan, type WorkoutData } from '@/lib/workouts';
import { Panel, PanelTitle, StatTile } from '@/components/ui';
import { AlertTriangle, Check, FileText, Loader2, Search, Upload, X } from 'lucide-react';

// Importação da exportação do SmartGym: cola o texto ou escolhe o .txt,
// analisa (parser + plano), mostra o que vai acontecer, e só então grava.

interface Props {
  existing: WorkoutData;
  onImported: (dates: string[]) => void | Promise<void>;
}

export default function WorkoutImport({ existing, onImported }: Props) {
  const { user } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = () => { setPlan(null); setWarnings([]); setError(null); setDone(null); };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setText(await f.text());
    setFileName(f.name);
    reset();
    e.target.value = '';
  };

  const analyze = () => {
    reset();
    try {
      const parsed = parseSmartGymExport(text);
      setWarnings(parsed.warnings);
      if (!parsed.templates.length && !parsed.sessions.length) {
        setError('Não reconheci nenhuma ficha ou sessão nesse texto. Cole o email inteiro ou pelo menos um bloco com a linha "Objetivo:".');
        return;
      }
      setPlan(buildImportPlan(parsed, existing));
    } catch (err) {
      setError(`Erro ao analisar: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const doImport = async () => {
    if (!user || !plan) return;
    setImporting(true);
    setError(null);
    try {
      await writeImportPlan(db, user.uid, plan);
      const dates = Array.from(new Set(plan.sessions.map(s => s.date)));
      const s = plan.summary;
      setDone(`${s.sessionsNew} ${s.sessionsNew === 1 ? 'sessão nova' : 'sessões novas'}, ${s.sessionsUpdated} ${s.sessionsUpdated === 1 ? 'atualizada' : 'atualizadas'}, ${s.templates} fichas e ${s.exercisesNew} ${s.exercisesNew === 1 ? 'exercício novo' : 'exercícios novos'}.`);
      setPlan(null);
      setText('');
      setFileName(null);
      await onImported(dates);
    } catch (err) {
      setError(`Falha ao gravar: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setImporting(false);
    }
  };

  const s = plan?.summary;

  return (
    <div className="space-y-4">
      <Panel>
        <PanelTitle>Importar do SmartGym</PanelTitle>
        <p className="text-sm text-ink-2">
          Cole o email da exportação (ou só o final dele, com as últimas sessões) ou escolha o arquivo .txt.
          Sessões com a mesma data e ficha são substituídas pelo que vier do SmartGym; o resto fica como está.
        </p>

        <textarea
          value={text}
          onChange={e => { setText(e.target.value); if (plan || done) reset(); }}
          rows={8}
          spellCheck={false}
          placeholder={'SmartGym\n\nFICHAS\n\nPush A\nUma vez por semana\n\n\nObjetivo:\n...'}
          className="input mt-4 resize-y font-mono sm:text-xs"
        />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".txt,text/plain" className="hidden" onChange={handleFile} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="btn"
          >
            <Upload size={14} /> Escolher .txt
          </button>
          {fileName && (
            <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-mono text-xs text-ink-2">
              <FileText size={13} className="shrink-0" /> <span className="truncate">{fileName}</span>
            </span>
          )}
          <div className="flex-1" />
          <button
            type="button"
            onClick={analyze}
            disabled={!text.trim()}
            className="btn-solid"
          >
            <Search size={14} /> Analisar
          </button>
        </div>
      </Panel>

      {error && (
        <div className="flex items-start gap-3 border-2 border-low p-4 text-sm font-semibold text-low">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {done && (
        <div className="flex items-start gap-3 border-2 border-done p-4 text-sm font-semibold text-done">
          <Check size={18} className="mt-0.5 shrink-0" />
          <p>Importado: {done}</p>
        </div>
      )}

      {plan && s && (
        <Panel>
          <PanelTitle right={s.firstDate && s.lastDate ? `Sessões de ${fmtDatePt(s.firstDate, true)} a ${fmtDatePt(s.lastDate, true)}` : undefined}>
            O que vai entrar
          </PanelTitle>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatTile label="Fichas"              value={s.templates}       sub="atualizadas" />
            <StatTile label="Sessões novas"       value={s.sessionsNew}     sub="não existiam" />
            <StatTile label="Sessões atualizadas" value={s.sessionsUpdated} sub="mesma data + ficha" />
            <StatTile label="Exercícios novos"    value={s.exercisesNew}    sub="no catálogo" />
          </div>

          {warnings.length > 0 && (
            <div className="inset mt-4 text-xs text-ink-2">
              <p className="label mb-1">Avisos do parser</p>
              <ul className="list-inside list-disc space-y-0.5">
                {warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={doImport}
              disabled={importing || plan.sessions.length + plan.templates.length === 0}
              className="btn-solid"
            >
              {importing ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Importar {plan.sessions.length} {plan.sessions.length === 1 ? 'sessão' : 'sessões'}
            </button>
            <button
              type="button"
              onClick={reset}
              disabled={importing}
              className="btn"
            >
              <X size={14} /> Cancelar
            </button>
          </div>
          <p className="mt-3 text-[11px] text-ink-2">
            Todos os dias com sessão são marcados como &quot;fui à academia&quot; no calendário.
          </p>
        </Panel>
      )}
    </div>
  );
}
