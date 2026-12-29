'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { doc, setDoc, addDoc, collection, serverTimestamp, Timestamp } from 'firebase/firestore';
import { Activity, Check, Eye, EyeOff, Plus, Sparkles, Star, Users } from 'lucide-react';
import AppShell from '@/components/AppShell';
import HabitsCompare from '@/components/HabitsCompare';
import { Empty, Panel, PanelTitle, Seg, Tag, cx } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { authedFetch } from '@/lib/authedFetch';
import { MEDIA_CONFIGS } from '@/lib/media';
import {
  KIND_LABEL, STATUS_VERB, type SocialFeed, type SocialItem, type SocialKind, type SocialPerson,
} from '@/lib/social';

type View = 'agora' | 'indicacoes' | 'pessoa';
type KindFilter = 'all' | SocialKind;

const KIND_FILTERS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: 'Tudo' },
  { value: 'movies', label: 'Filmes' },
  { value: 'series', label: 'Séries' },
  { value: 'books', label: 'Livros' },
  { value: 'games', label: 'Jogos' },
];

const RECENT_DAYS = 45;      // "Agora" inclui o que terminaram há pouco
const GOOD_RATING = 7;       // nota mínima para virar indicação

function todaySP() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}
function daysAgo(iso: string) {
  if (!iso) return Infinity;
  return Math.round((Date.parse(`${todaySP()}T12:00:00Z`) - Date.parse(`${iso}T12:00:00Z`)) / 86400000);
}
function fmtWhen(iso: string) {
  const d = daysAgo(iso);
  if (d === Infinity) return '';
  if (d <= 0) return 'hoje';
  if (d === 1) return 'ontem';
  if (d < 30) return `há ${d} dias`;
  const [y, m, day] = iso.split('-');
  return `${day}/${m}/${y.slice(2)}`;
}
function fmtRating(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
}

// ── peças visuais ─────────────────────────────────────────────────────────────

function Cover({ item, size = 'md' }: { item: Pick<SocialItem, 'coverUrl' | 'kind'>; size?: 'sm' | 'md' }) {
  const cls = size === 'sm' ? 'h-12 w-8' : 'h-16 w-11';
  if (item.coverUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={item.coverUrl} alt="" loading="lazy" className={cx(cls, 'shrink-0 rounded-md border border-ink object-cover')} />;
  }
  return <span className={cx(cls, 'hatch shrink-0 rounded-md border border-ink')} />;
}

function RatingPill({ value, who }: { value: number; who?: string }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-hi-soft px-2 py-0.5 text-[12px] font-extrabold text-ink">
      <Star size={11} className="fill-current" strokeWidth={0} />
      {who && <span className="font-bold text-ink-2">{who}</span>}
      {fmtRating(value)}
    </span>
  );
}

function MineNote({ mine }: { mine?: SocialItem }) {
  if (!mine) return null;
  if (mine.rating != null) return <RatingPill value={mine.rating} who="Você" />;
  return <Tag tone="done">Você {STATUS_VERB[mine.kind][mine.status]}</Tag>;
}

function AddButton({ item, onAdded }: { item: SocialItem; onAdded: (item: SocialItem) => void }) {
  const { user } = useAuth();
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');
  if (item.kind === 'books') return null;
  const cfg = MEDIA_CONFIGS[item.kind];

  const add = async () => {
    if (!user) return;
    setState('saving');
    try {
      await addDoc(collection(db, 'users', user.uid, cfg.collection), {
        ...cfg.toDoc({
          name: item.name, creator: item.creator, genres: item.genres, coverUrl: item.coverUrl,
          metric: 0, status: 'queued', addedDate: todaySP(),
        }),
        createdAt: Timestamp.now(),
      });
      onAdded({ ...item, status: 'queued', rating: undefined, date: todaySP() });
    } catch {
      setState('error');
    }
  };

  return (
    <button type="button" onClick={add} disabled={state === 'saving'} className="btn btn-sm shrink-0"
      title={`Pôr na sua lista de ${cfg.plural}`}>
      <Plus size={13} /><span className="hidden min-[400px]:inline">{state === 'saving' ? 'Salvando…' : state === 'error' ? 'Tentar de novo' : 'Minha lista'}</span>
    </button>
  );
}

// ── página ────────────────────────────────────────────────────────────────────

type Tab = 'lazer' | 'habitos';

export default function AmigosPage() {
  const [tab, setTab] = useState<Tab>('lazer');
  return (
    <AppShell title="Amigos" subtitle="Lazer e hábitos da turma, lado a lado com os seus." icon={Users}>
      <Seg<Tab> grow className="sm:w-auto sm:self-start" value={tab} onChange={setTab} options={[
        { value: 'lazer', label: <span className="inline-flex items-center gap-1.5"><Sparkles size={14} />Lazer</span> },
        { value: 'habitos', label: <span className="inline-flex items-center gap-1.5"><Activity size={14} />Hábitos</span> },
      ]} />
      {tab === 'lazer' ? <LazerTab /> : <HabitsCompare />}
    </AppShell>
  );
}

function LazerTab() {
  const { user } = useAuth();
  const [feed, setFeed] = useState<SocialFeed | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('agora');
  const [kind, setKind] = useState<KindFilter>('all');
  const [personId, setPersonId] = useState<string | null>(null);
  const [savingShare, setSavingShare] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await authedFetch('/api/social/lazer');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Algo deu errado.');
      setFeed(data as SocialFeed);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { if (user) load(); }, [user, load]);

  const mine = useMemo(() => {
    const map = new Map<string, SocialItem>();
    feed?.me.items.forEach(i => map.set(i.key, i));
    return map;
  }, [feed]);

  const byKind = useCallback((i: SocialItem) => kind === 'all' || i.kind === kind, [kind]);

  const people = feed?.people ?? [];
  const person = people.find(p => p.uid === personId) ?? people[0] ?? null;

  const toggleShare = async () => {
    if (!user || !feed) return;
    const next = !feed.me.sharing;
    setSavingShare(true);
    try {
      await setDoc(doc(db, 'users', user.uid, 'settings', 'sharing'), { lazer: next, updatedAt: serverTimestamp() }, { merge: true });
      setFeed({ ...feed, me: { ...feed.me, sharing: next } });
    } catch {
      setError('Não deu para salvar sua escolha. Tente de novo.');
    } finally {
      setSavingShare(false);
    }
  };

  const onAdded = (item: SocialItem) => {
    if (!feed) return;
    setFeed({ ...feed, me: { ...feed.me, items: [...feed.me.items, item] } });
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <Panel>
        <div className="flex flex-wrap items-center gap-3">
          <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl', feed?.me.sharing ? 'bg-done-soft text-done' : 'bg-paper-2 text-ink-3')}>
            {feed?.me.sharing ? <Eye size={18} /> : <EyeOff size={18} />}
          </span>
          <div className="min-w-0 flex-1 basis-56">
            <p className="font-extrabold text-ink">
              {feed?.me.sharing ? 'Seu lazer aparece para os amigos' : 'Seu lazer está só com você'}
            </p>
            <p className="text-xs font-bold text-ink-3">
              Quem aparece aqui vê títulos, o que está em andamento e as notas. Suas anotações escritas nunca saem da sua conta.
            </p>
          </div>
          <button type="button" onClick={toggleShare} disabled={!feed || savingShare}
            className={cx(feed?.me.sharing ? 'btn' : 'btn-solid', 'shrink-0')}>
            {savingShare ? 'Salvando…' : feed?.me.sharing ? 'Parar de mostrar' : 'Mostrar meu lazer'}
          </button>
        </div>
      </Panel>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Seg<View> grow className="sm:w-auto" value={view} onChange={setView} options={[
          { value: 'agora', label: 'Agora' },
          { value: 'indicacoes', label: 'Indicações' },
          { value: 'pessoa', label: 'Por pessoa' },
        ]} />
        <div className="flex flex-wrap gap-1.5">
          {KIND_FILTERS.map(k => (
            <button key={k.value} type="button" onClick={() => setKind(k.value)}
              className={cx(kind === k.value ? 'tag-solid' : 'tag', 'cursor-pointer')}>
              {k.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm font-bold text-low">{error}</p>}

      {!feed ? (
        <Panel><p className="label-muted">{error ? 'Não carregou.' : 'Carregando…'}</p></Panel>
      ) : people.length === 0 ? (
        <Panel>
          <Empty>
            Ninguém está mostrando o próprio lazer ainda. Quando seus amigos tocarem em “Mostrar meu lazer”, o que eles assistem, leem e jogam aparece aqui.
          </Empty>
        </Panel>
      ) : view === 'agora' ? (
        <NowView people={people} mine={mine} filter={byKind} onAdded={onAdded} />
      ) : view === 'indicacoes' ? (
        <TipsView people={people} mine={mine} filter={byKind} onAdded={onAdded} />
      ) : (
        <PersonView people={people} person={person} onPick={setPersonId} mine={mine} filter={byKind} onAdded={onAdded} />
      )}
    </div>
  );
}

// ── Agora: o que cada um tem em andamento ou terminou há pouco ───────────────

function NowView({ people, mine, filter, onAdded }: {
  people: SocialPerson[]; mine: Map<string, SocialItem>; filter: (i: SocialItem) => boolean; onAdded: (i: SocialItem) => void;
}) {
  const rows = people
    .flatMap(p => p.items.map(item => ({ person: p, item })))
    .filter(({ item }) => filter(item)
      && (item.status === 'active' || (item.status === 'done' && daysAgo(item.date) <= RECENT_DAYS)))
    .sort((a, b) => (a.item.status === 'active' ? 0 : 1) - (b.item.status === 'active' ? 0 : 1) || b.item.date.localeCompare(a.item.date));

  return (
    <Panel>
      <PanelTitle icon={Users} right={`${rows.length}`}>Agora com a turma</PanelTitle>
      {rows.length === 0 ? (
        <Empty>Nada em andamento por aqui. Veja as indicações ou a lista de cada pessoa.</Empty>
      ) : (
        <ul className="grid gap-2 2xl:grid-cols-2 3xl:grid-cols-3">
          {rows.map(({ person, item }) => (
            <ItemRow key={`${person.uid}-${item.key}-${item.status}`} item={item} mine={mine.get(item.key)} onAdded={onAdded}
              line={<><span className="text-ink">{person.displayName}</span> {STATUS_VERB[item.kind][item.status]}{item.date ? ` · ${fmtWhen(item.date)}` : ''}</>}
              rating={item.rating != null && item.status !== 'queued' ? <RatingPill value={item.rating} who={person.displayName} /> : null} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ── Indicações: bem avaliados pelos amigos e que você ainda não tem ──────────

function TipsView({ people, mine, filter, onAdded }: {
  people: SocialPerson[]; mine: Map<string, SocialItem>; filter: (i: SocialItem) => boolean; onAdded: (i: SocialItem) => void;
}) {
  const tips = useMemo(() => {
    const map = new Map<string, { item: SocialItem; votes: { name: string; rating: number }[] }>();
    people.forEach(p => p.items.forEach(item => {
      if (item.rating == null || item.rating < GOOD_RATING || item.status === 'queued' || !filter(item)) return;
      const t = map.get(item.key) ?? { item, votes: [] };
      t.votes.push({ name: p.displayName, rating: item.rating });
      if (!t.item.coverUrl && item.coverUrl) t.item = item;
      map.set(item.key, t);
    }));
    const avg = (v: { rating: number }[]) => v.reduce((s, x) => s + x.rating, 0) / v.length;
    return [...map.values()]
      .filter(t => !mine.has(t.item.key))
      .sort((a, b) => avg(b.votes) - avg(a.votes) || b.votes.length - a.votes.length);
  }, [people, mine, filter]);

  return (
    <Panel>
      <PanelTitle icon={Sparkles} right={`${tips.length}`}>Indicações dos amigos</PanelTitle>
      <p className="-mt-1 mb-3 text-xs font-bold text-ink-3">
        Títulos com nota {GOOD_RATING} ou mais que ainda não estão nas suas listas.
      </p>
      {tips.length === 0 ? (
        <Empty>Sem indicações novas por enquanto.</Empty>
      ) : (
        <ul className="grid gap-2 2xl:grid-cols-2 3xl:grid-cols-3">
          {tips.map(({ item, votes }) => (
            <ItemRow key={item.key} item={item} onAdded={onAdded} canAdd
              line={<>{KIND_LABEL[item.kind].one}{item.creator ? ` · ${item.creator}` : ''}</>}
              rating={<span className="flex flex-wrap gap-1">{votes.map(v => <RatingPill key={v.name} value={v.rating} who={v.name} />)}</span>} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ── Por pessoa: a lista de um amigo, com o que vocês têm em comum ────────────

function PersonView({ people, person, onPick, mine, filter, onAdded }: {
  people: SocialPerson[]; person: SocialPerson | null; onPick: (uid: string) => void;
  mine: Map<string, SocialItem>; filter: (i: SocialItem) => boolean; onAdded: (i: SocialItem) => void;
}) {
  if (!person) return null;
  const items = person.items.filter(filter);
  const common = items.filter(i => i.rating != null && mine.get(i.key)?.rating != null);
  const groups: { title: string; list: SocialItem[] }[] = [
    { title: 'Em andamento', list: items.filter(i => i.status === 'active') },
    { title: 'Concluídos', list: items.filter(i => i.status === 'done') },
    { title: 'Na fila', list: items.filter(i => i.status === 'queued') },
    { title: 'Largados', list: items.filter(i => i.status === 'dropped') },
  ];

  const diff = common.length
    ? common.reduce((s, i) => s + Math.abs((i.rating ?? 0) - (mine.get(i.key)?.rating ?? 0)), 0) / common.length
    : null;
  // 0 de diferença = 100%; 10 pontos de diferença (o máximo) = 0%.
  const match = diff != null ? Math.max(0, Math.round(100 - diff * 10)) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {people.map(p => (
          <button key={p.uid} type="button" onClick={() => onPick(p.uid)}
            className={cx(p.uid === person.uid ? 'tag-solid' : 'tag', 'cursor-pointer')}>
            {p.displayName}
          </button>
        ))}
      </div>

      {common.length > 0 && (
        <Panel>
          <PanelTitle icon={Check} right={diff != null ? `diferença média ${fmtRating(Math.round(diff * 10) / 10)}` : undefined}>
            Vocês dois avaliaram
          </PanelTitle>
          {match != null && (
            <div className="mb-3 rounded-2xl bg-paper-2 px-3 py-2.5">
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <span className="text-sm font-extrabold text-ink">Gosto em comum</span>
                <span className="num text-lg text-ink">{match}%</span>
              </div>
              <div className="track">
                <span className={cx('bar', match >= 80 ? 'bar-done' : match >= 60 ? 'bar-part' : 'bar-low')} style={{ width: `${match}%` }} />
              </div>
              <p className="mt-1.5 text-xs font-bold text-ink-3">
                {common.length === 1 ? 'Com base em 1 título que vocês dois avaliaram.' : `Com base em ${common.length} títulos que vocês dois avaliaram.`}
                {common.length < 3 && ' Ainda é pouco para valer muito.'}
              </p>
            </div>
          )}
          <ul className="grid gap-2 2xl:grid-cols-2 3xl:grid-cols-3">
            {common.map(item => (
              <ItemRow key={item.key} item={item}
                line={<>{KIND_LABEL[item.kind].one}{item.creator ? ` · ${item.creator}` : ''}</>}
                rating={<span className="flex flex-wrap gap-1">
                  <RatingPill value={item.rating!} who={person.displayName} />
                  <RatingPill value={mine.get(item.key)!.rating!} who="Você" />
                </span>} />
            ))}
          </ul>
        </Panel>
      )}

      {groups.filter(g => g.list.length).map(g => (
        <Panel key={g.title}>
          <PanelTitle right={`${g.list.length}`}>{g.title}</PanelTitle>
          <ul className="grid gap-2 2xl:grid-cols-2 3xl:grid-cols-3">
            {g.list.map(item => (
              <ItemRow key={item.key} item={item} mine={mine.get(item.key)} onAdded={onAdded}
                line={<>{KIND_LABEL[item.kind].one}{item.progress ? ` · ${item.progress}` : ''}{item.date ? ` · ${fmtWhen(item.date)}` : ''}</>}
                rating={item.rating != null && item.status !== 'queued' ? <RatingPill value={item.rating} who={person.displayName} /> : null} />
            ))}
          </ul>
        </Panel>
      ))}

      {items.length === 0 && <Panel><Empty>Nada nessa categoria.</Empty></Panel>}
    </div>
  );
}

// ── linha de item ────────────────────────────────────────────────────────────

function ItemRow({ item, line, rating, mine, onAdded, canAdd }: {
  item: SocialItem; line: ReactNode; rating?: ReactNode;
  mine?: SocialItem; onAdded?: (i: SocialItem) => void; canAdd?: boolean;
}) {
  const showAdd = onAdded && (canAdd || !mine);
  return (
    <li className="flex items-start gap-3 rounded-2xl bg-paper-2 px-3 py-2.5">
      <Cover item={item} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-extrabold text-ink">{item.name}</p>
        <p className="truncate text-xs font-bold text-ink-3">{line}</p>
        {(rating || mine) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {rating}
            <MineNote mine={mine} />
          </div>
        )}
      </div>
      {showAdd && <AddButton item={item} onAdded={onAdded!} />}
    </li>
  );
}
