// Gera o arquivo .md de preferências para colar em uma IA e pedir indicações.
// Reúne notas, gêneros, status e observações de filmes, séries, jogos e livros.

import { MEDIA_CONFIGS, type MediaItem, type MediaKind } from './media';

export type PreferenceKind = MediaKind | 'books';

export interface BookItem {
  id: string;
  name: string;
  author: string;
  genres: string[];
  totalPages: number;
  startDate?: string;
  finishDate?: string;
  rating?: number;
  status: 'reading' | 'finished';
  notes?: string;
}

export interface PreferencesData {
  movies?: MediaItem[];
  series?: MediaItem[];
  games?: MediaItem[];
  books?: BookItem[];
}

export interface PreferencesOptions {
  /** Inclui itens na fila / backlog (para a IA não repetir indicações). */
  includeQueued: boolean;
  /** Inclui abandonados (sinal negativo útil). */
  includeDropped: boolean;
  /** Inclui observações pessoais por item. */
  includeNotes: boolean;
}

export const DEFAULT_PREF_OPTIONS: PreferencesOptions = {
  includeQueued: true,
  includeDropped: true,
  includeNotes: true,
};

export const KIND_LABEL: Record<PreferenceKind, string> = {
  movies: 'Filmes',
  series: 'Séries',
  games: 'Jogos',
  books: 'Livros',
};

const KIND_ORDER: PreferenceKind[] = ['movies', 'series', 'games', 'books'];

function fmtDate(s?: string) {
  if (!s) return '';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}
function fmtRating(r?: number) {
  return r == null ? '–' : `${r}/10`;
}
function esc(s: string) {
  return s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

interface Row {
  name: string;
  creator: string;
  genres: string[];
  rating?: number;
  status: 'queued' | 'active' | 'done' | 'dropped';
  date?: string;
  extra: string;
  notes?: string;
}

function mediaRows(kind: MediaKind, items: MediaItem[]): Row[] {
  const cfg = MEDIA_CONFIGS[kind];
  return items.map(m => {
    const parts: string[] = [];
    if (kind === 'movies' && m.metric) parts.push(cfg.metric.format(m.metric));
    if (kind === 'series') {
      if (m.seasonsWatched != null || m.totalSeasons) parts.push(`T${m.seasonsWatched ?? 0}${m.totalSeasons ? `/${m.totalSeasons}` : ''}`);
      if (m.metric) parts.push(`${m.metric} ep`);
      if (m.network) parts.push(m.network);
    }
    if (kind === 'games') {
      if (m.platform) parts.push(m.platform);
      if (m.metric) parts.push(cfg.metric.format(m.metric));
    }
    return {
      name: m.name, creator: m.creator, genres: m.genres, rating: m.rating, status: m.status,
      date: m.doneDate, extra: parts.join(' · '), notes: m.notes,
    };
  });
}

function bookRows(items: BookItem[]): Row[] {
  return items.map(b => ({
    name: b.name, creator: b.author, genres: b.genres, rating: b.rating,
    status: b.status === 'finished' ? 'done' : 'active',
    date: b.finishDate, extra: b.totalPages ? `${b.totalPages} pág.` : '', notes: b.notes,
  }));
}

function genreAffinity(rows: Row[]): { genre: string; count: number; avg: number | null }[] {
  const acc: Record<string, { count: number; sum: number; rated: number }> = {};
  rows.filter(r => r.status === 'done').forEach(r => {
    r.genres.forEach(g => {
      const a = (acc[g] ??= { count: 0, sum: 0, rated: 0 });
      a.count += 1;
      if (r.rating != null) { a.sum += r.rating; a.rated += 1; }
    });
  });
  return Object.entries(acc)
    .map(([genre, a]) => ({ genre, count: a.count, avg: a.rated ? Math.round((a.sum / a.rated) * 10) / 10 : null }))
    .sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0) || b.count - a.count);
}

function creatorAffinity(rows: Row[]): { creator: string; count: number; avg: number | null }[] {
  const acc: Record<string, { count: number; sum: number; rated: number }> = {};
  rows.filter(r => r.status === 'done' && r.creator).forEach(r => {
    const a = (acc[r.creator] ??= { count: 0, sum: 0, rated: 0 });
    a.count += 1;
    if (r.rating != null) { a.sum += r.rating; a.rated += 1; }
  });
  return Object.entries(acc)
    .filter(([, a]) => a.count >= 2)
    .map(([creator, a]) => ({ creator, count: a.count, avg: a.rated ? Math.round((a.sum / a.rated) * 10) / 10 : null }))
    .sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0) || b.count - a.count)
    .slice(0, 10);
}

function section(kind: PreferenceKind, rows: Row[], opts: PreferencesOptions, labels: { creator: string; creatorPlural: string; allLabel: string; singular: string; plural: string; doneLabel: string; activeLabel: string; queuedLabel: string; droppedLabel: string }): string {
  const out: string[] = [];
  const done = rows.filter(r => r.status === 'done').sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (b.date ?? '').localeCompare(a.date ?? ''));
  const active = rows.filter(r => r.status === 'active');
  const queued = rows.filter(r => r.status === 'queued');
  const dropped = rows.filter(r => r.status === 'dropped');
  const rated = done.filter(r => r.rating != null);
  const avg = rated.length ? Math.round((rated.reduce((s, r) => s + (r.rating ?? 0), 0) / rated.length) * 10) / 10 : null;

  out.push(`## ${KIND_LABEL[kind]}`);
  out.push('');
  out.push(`- ${labels.doneLabel}: **${done.length}**${avg != null ? ` · nota média **${avg}/10**` : ''}`);
  if (active.length) out.push(`- ${labels.activeLabel}: ${active.length}`);
  if (queued.length) out.push(`- ${labels.queuedLabel}: ${queued.length}`);
  if (dropped.length) out.push(`- ${labels.droppedLabel}: ${dropped.length}`);
  out.push('');

  const favs = done.filter(r => (r.rating ?? 0) >= 9).slice(0, 15);
  if (favs.length) {
    out.push(`### Favoritos (nota ≥ 9)`);
    out.push('');
    favs.forEach(r => out.push(`- **${r.name}**${r.creator ? ` (${r.creator})` : ''} — ${fmtRating(r.rating)}${r.genres.length ? ` · ${r.genres.join(', ')}` : ''}`));
    out.push('');
  }

  const worst = done.filter(r => r.rating != null && r.rating <= 5).slice(-10).reverse();
  if (worst.length) {
    out.push(`### Não gostei (nota ≤ 5)`);
    out.push('');
    worst.forEach(r => out.push(`- **${r.name}**${r.creator ? ` (${r.creator})` : ''} — ${fmtRating(r.rating)}${r.genres.length ? ` · ${r.genres.join(', ')}` : ''}`));
    out.push('');
  }

  const genres = genreAffinity(rows);
  if (genres.length) {
    out.push(`### Gêneros (${labels.plural} ${labels.doneLabel.toLowerCase()})`);
    out.push('');
    out.push('| Gênero | Qtd. | Nota média |');
    out.push('|---|---:|---:|');
    genres.forEach(g => out.push(`| ${esc(g.genre)} | ${g.count} | ${g.avg != null ? g.avg : '–'} |`));
    out.push('');
  }

  const creators = creatorAffinity(rows);
  if (creators.length) {
    out.push(`### ${labels.creatorPlural} recorrentes`);
    out.push('');
    creators.forEach(c => out.push(`- ${c.creator}: ${c.count} ${c.count === 1 ? labels.singular : labels.plural}${c.avg != null ? `, média ${c.avg}/10` : ''}`));
    out.push('');
  }

  if (done.length) {
    out.push(`### ${labels.allLabel}`);
    out.push('');
    out.push(`| ${labels.singular[0].toUpperCase() + labels.singular.slice(1)} | ${labels.creator} | Gêneros | Nota | Data | Detalhes |`);
    out.push('|---|---|---|---:|---|---|');
    done.forEach(r => out.push(`| ${esc(r.name)} | ${esc(r.creator)} | ${esc(r.genres.join(', '))} | ${fmtRating(r.rating)} | ${fmtDate(r.date)} | ${esc(r.extra)} |`));
    out.push('');
  }

  if (active.length) {
    out.push(`### ${labels.activeLabel}`);
    out.push('');
    active.forEach(r => out.push(`- ${r.name}${r.creator ? ` (${r.creator})` : ''}${r.extra ? ` · ${r.extra}` : ''}`));
    out.push('');
  }

  if (opts.includeQueued && queued.length) {
    out.push(`### ${labels.queuedLabel} (já na minha lista, não precisa indicar)`);
    out.push('');
    queued.forEach(r => out.push(`- ${r.name}${r.creator ? ` (${r.creator})` : ''}`));
    out.push('');
  }

  if (opts.includeDropped && dropped.length) {
    out.push(`### ${labels.droppedLabel}`);
    out.push('');
    dropped.forEach(r => out.push(`- ${r.name}${r.creator ? ` (${r.creator})` : ''}${r.rating != null ? ` — ${fmtRating(r.rating)}` : ''}${r.extra ? ` · ${r.extra}` : ''}`));
    out.push('');
  }

  if (opts.includeNotes) {
    const noted = rows.filter(r => r.notes);
    if (noted.length) {
      out.push(`### Observações`);
      out.push('');
      noted.forEach(r => out.push(`- **${r.name}**: ${r.notes}`));
      out.push('');
    }
  }

  return out.join('\n');
}

const LABELS: Record<PreferenceKind, Parameters<typeof section>[3]> = {
  movies: { creator: 'Diretor', creatorPlural: 'Diretores', allLabel: 'Todos os filmes assistidos', singular: 'filme', plural: 'filmes', doneLabel: 'Assistidos', activeLabel: 'Assistindo', queuedLabel: 'Watchlist', droppedLabel: 'Abandonados' },
  series: { creator: 'Criador', creatorPlural: 'Criadores', allLabel: 'Todas as séries concluídas', singular: 'série', plural: 'séries', doneLabel: 'Concluídas', activeLabel: 'Assistindo agora', queuedLabel: 'Watchlist', droppedLabel: 'Abandonadas' },
  games:  { creator: 'Estúdio', creatorPlural: 'Estúdios', allLabel: 'Todos os jogos zerados', singular: 'jogo', plural: 'jogos', doneLabel: 'Zerados', activeLabel: 'Jogando agora', queuedLabel: 'Backlog', droppedLabel: 'Abandonados' },
  books:  { creator: 'Autor', creatorPlural: 'Autores', allLabel: 'Todos os livros lidos', singular: 'livro', plural: 'livros', doneLabel: 'Lidos', activeLabel: 'Lendo agora', queuedLabel: 'Para ler', droppedLabel: 'Abandonados' },
};

export function buildPreferencesMarkdown(data: PreferencesData, opts: PreferencesOptions = DEFAULT_PREF_OPTIONS): string {
  const kinds = KIND_ORDER.filter(k => data[k] != null);
  const names = kinds.map(k => KIND_LABEL[k].toLowerCase());
  const today = new Date().toLocaleDateString('pt-BR');

  const out: string[] = [];
  out.push(`# Minhas preferências de ${names.join(', ')}`);
  out.push('');
  out.push(`Exportado do Tamagochi Me em ${today}. Notas de 0 a 10. Use este histórico para me recomendar ${names.length === 1 ? names[0] : 'coisas novas'}: priorize o que combina com meus favoritos e gêneros bem avaliados, evite o que já está nas listas abaixo e explique brevemente cada indicação.`);
  out.push('');

  kinds.forEach(k => {
    const rows = k === 'books' ? bookRows(data.books ?? []) : mediaRows(k, data[k] ?? []);
    out.push(section(k, rows, opts, LABELS[k]));
  });

  return out.join('\n').trim() + '\n';
}

export function preferencesFileName(kinds: PreferenceKind[]): string {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const part = kinds.length === 4 ? 'tudo' : kinds.map(k => KIND_LABEL[k].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')).join('-');
  return `preferencias-${part}-${stamp}.md`;
}
