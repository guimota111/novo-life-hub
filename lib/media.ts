// Modelo comum das coleções de lazer (filmes, séries, jogos).
// Cada coleção guarda os docs no Firestore com nomes de campo próprios (os de
// filmes são os já existentes); aqui tudo é normalizado em MediaItem para a
// página genérica (components/MediaPage.tsx) e a exportação em Markdown.

import type { ElementType } from 'react';
import { Film, Tv, Gamepad2 } from 'lucide-react';

export type MediaKind = 'movies' | 'series' | 'games';

/** Estado normalizado: na fila → em andamento → concluído; ou abandonado. */
export type MediaStatus = 'queued' | 'active' | 'done' | 'dropped';

export interface MediaItem {
  id: string;
  name: string;
  creator: string;          // diretor / criador / estúdio
  genres: string[];
  coverUrl?: string;
  /** Minutos (filmes), episódios vistos (séries) ou horas jogadas (jogos). */
  metric: number;
  status: MediaStatus;
  rating?: number;          // 0–10
  addedDate: string;        // YYYY-MM-DD
  startDate?: string;
  doneDate?: string;        // data em que foi concluído
  // séries
  totalSeasons?: number;
  seasonsWatched?: number;
  totalEpisodes?: number;
  network?: string;
  // jogos
  platform?: string;
  notes?: string;
}

export interface MediaConfig {
  kind: MediaKind;
  collection: string;
  icon: ElementType;
  title: string;
  subtitle: string;
  singular: string;          // "filme"
  plural: string;            // "filmes"
  article: 'o' | 'a';
  none: string;              // "Nenhum" / "Nenhuma"
  doneAdj: string;           // "assistido" / "concluída" / "zerado"
  doneAdjPlural: string;     // "assistidos" / "concluídas" / "zerados"
  /** Estados que existem nesta coleção, na ordem de exibição. */
  statuses: { value: MediaStatus; stored: string; label: string; listTitle: string }[];
  /** Texto do botão que conclui ("Marcar assistido"). */
  doneAction: string;
  doneDateLabel: string;
  creatorLabel: string;
  creatorPlaceholder: string;
  namePlaceholder: string;
  genres: string[];
  metric: {
    label: string;
    unit: 'min' | 'ep' | 'h';
    required: boolean;
    placeholder: string;
    /** Como somar no painel de estatísticas. */
    totalLabel: string;
    format: (n: number) => string;
  };
  hasProgress?: boolean;     // temporadas / episódios
  platforms?: string[];      // jogos
  search?: { endpoint: string; placeholder: string };
  /** Mapeia o doc do Firestore para MediaItem. */
  fromDoc: (id: string, data: Record<string, unknown>) => MediaItem;
  /** Campos do Firestore a partir de um MediaItem (sem id). */
  toDoc: (item: Omit<MediaItem, 'id'>) => Record<string, unknown>;
}

export const MOVIE_GENRES = [
  'Ação', 'Aventura', 'Animação', 'Comédia', 'Crime', 'Documentário',
  'Drama', 'Fantasia', 'Ficção Científica', 'Terror', 'Suspense', 'Thriller',
  'Romance', 'Musical', 'Biografia', 'Histórico', 'Guerra', 'Mistério', 'Western',
];

export const SERIES_GENRES = [
  'Ação', 'Animação', 'Comédia', 'Crime', 'Documentário', 'Drama', 'Fantasia',
  'Ficção Científica', 'Terror', 'Suspense', 'Thriller', 'Romance', 'Mistério',
  'Histórico', 'Guerra', 'Família', 'Reality', 'Sitcom', 'Anime', 'Minissérie', 'Western',
];

export const GAME_GENRES = [
  'Ação', 'Aventura', 'RPG', 'Estratégia', 'Plataforma', 'Metroidvania', 'Roguelike',
  'Souls-like', 'Tiro', 'Puzzle', 'Simulação', 'Esporte', 'Corrida', 'Luta', 'Terror',
  'Mundo aberto', 'Indie', 'Narrativo', 'Sandbox', 'Multiplayer', 'Cozy',
];

export const GAME_PLATFORMS = ['PC', 'PS5', 'PS4', 'Xbox', 'Switch', 'Steam Deck', 'Mobile', 'Outro'];

export function fmtMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h > 0 ? `${h}h${m > 0 ? ` ${m}min` : ''}` : `${m}min`;
}

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const opt = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
const optNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const arr = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).filter((x): x is string => typeof x === 'string') : []);

function statusFromStored(cfg: Pick<MediaConfig, 'statuses'>, stored: unknown): MediaStatus {
  return cfg.statuses.find(s => s.stored === stored)?.value ?? cfg.statuses[0].value;
}
function storedFromStatus(cfg: Pick<MediaConfig, 'statuses'>, status: MediaStatus): string {
  return cfg.statuses.find(s => s.value === status)?.stored ?? cfg.statuses[0].stored;
}

// ── Filmes (mantém os campos já gravados: director, durationMinutes, watchDate) ─

const movieStatuses: MediaConfig['statuses'] = [
  { value: 'queued', stored: 'watchlist', label: 'Watchlist',   listTitle: 'Para assistir' },
  { value: 'done',   stored: 'watched',   label: 'Já assistido', listTitle: 'Assistidos' },
];

export const MOVIES_CONFIG: MediaConfig = {
  kind: 'movies',
  collection: 'movies',
  icon: Film,
  title: 'Filmes',
  subtitle: 'Filmes assistidos, watchlist e estatísticas.',
  singular: 'filme',
  plural: 'filmes',
  article: 'o',
  none: 'Nenhum',
  doneAdj: 'assistido',
  doneAdjPlural: 'assistidos',
  statuses: movieStatuses,
  doneAction: 'Marcar assistido',
  doneDateLabel: 'Data assistido',
  creatorLabel: 'Diretor',
  creatorPlaceholder: 'Ex: Christopher Nolan',
  namePlaceholder: 'Digite para buscar. Ex: Interestelar',
  genres: MOVIE_GENRES,
  metric: {
    label: 'Duração (minutos)', unit: 'min', required: true, placeholder: '169',
    totalLabel: 'Horas assistidas', format: fmtMinutes,
  },
  search: { endpoint: '/api/movies/search', placeholder: 'Digite para buscar. Ex: Interestelar' },
  fromDoc: (id, d) => ({
    id,
    name: str(d.name),
    creator: str(d.director),
    genres: arr(d.genres),
    coverUrl: opt(d.coverUrl),
    metric: num(d.durationMinutes),
    status: statusFromStored({ statuses: movieStatuses }, d.status),
    rating: optNum(d.rating),
    addedDate: str(d.addedDate),
    doneDate: opt(d.watchDate),
    notes: opt(d.notes),
  }),
  toDoc: (m) => ({
    name: m.name,
    director: m.creator,
    genres: m.genres,
    coverUrl: m.coverUrl ?? null,
    durationMinutes: m.metric,
    status: storedFromStatus({ statuses: movieStatuses }, m.status),
    watchDate: m.status === 'done' ? (m.doneDate ?? null) : null,
    rating: m.status === 'done' && m.rating != null ? m.rating : null,
    addedDate: m.addedDate,
    notes: m.notes ?? null,
  }),
};

// ── Séries ────────────────────────────────────────────────────────────────────

const seriesStatuses: MediaConfig['statuses'] = [
  { value: 'queued',  stored: 'watchlist', label: 'Watchlist',  listTitle: 'Para assistir' },
  { value: 'active',  stored: 'watching',  label: 'Assistindo', listTitle: 'Assistindo agora' },
  { value: 'done',    stored: 'finished',  label: 'Concluída',  listTitle: 'Concluídas' },
  { value: 'dropped', stored: 'dropped',   label: 'Abandonada', listTitle: 'Abandonadas' },
];

export const SERIES_CONFIG: MediaConfig = {
  kind: 'series',
  collection: 'series',
  icon: Tv,
  title: 'Séries',
  subtitle: 'Séries em andamento, concluídas e estatísticas.',
  singular: 'série',
  plural: 'séries',
  article: 'a',
  none: 'Nenhuma',
  doneAdj: 'concluída',
  doneAdjPlural: 'concluídas',
  statuses: seriesStatuses,
  doneAction: 'Marcar concluída',
  doneDateLabel: 'Data de conclusão',
  creatorLabel: 'Criador',
  creatorPlaceholder: 'Ex: Vince Gilligan',
  namePlaceholder: 'Digite para buscar. Ex: Breaking Bad',
  genres: SERIES_GENRES,
  metric: {
    label: 'Episódios assistidos', unit: 'ep', required: false, placeholder: '62',
    totalLabel: 'Episódios vistos', format: (n) => `${n} ep`,
  },
  hasProgress: true,
  search: { endpoint: '/api/series/search', placeholder: 'Digite para buscar. Ex: Breaking Bad' },
  fromDoc: (id, d) => ({
    id,
    name: str(d.name),
    creator: str(d.creator),
    genres: arr(d.genres),
    coverUrl: opt(d.coverUrl),
    metric: num(d.episodesWatched),
    status: statusFromStored({ statuses: seriesStatuses }, d.status),
    rating: optNum(d.rating),
    addedDate: str(d.addedDate),
    startDate: opt(d.startDate),
    doneDate: opt(d.finishDate),
    totalSeasons: optNum(d.totalSeasons),
    seasonsWatched: optNum(d.seasonsWatched),
    totalEpisodes: optNum(d.totalEpisodes),
    network: opt(d.network),
    notes: opt(d.notes),
  }),
  toDoc: (m) => ({
    name: m.name,
    creator: m.creator,
    genres: m.genres,
    coverUrl: m.coverUrl ?? null,
    episodesWatched: m.metric,
    status: storedFromStatus({ statuses: seriesStatuses }, m.status),
    startDate: m.startDate ?? null,
    finishDate: m.status === 'done' || m.status === 'dropped' ? (m.doneDate ?? null) : null,
    rating: m.rating ?? null,
    addedDate: m.addedDate,
    totalSeasons: m.totalSeasons ?? null,
    seasonsWatched: m.seasonsWatched ?? null,
    totalEpisodes: m.totalEpisodes ?? null,
    network: m.network ?? null,
    notes: m.notes ?? null,
  }),
};

// ── Jogos ─────────────────────────────────────────────────────────────────────

const gameStatuses: MediaConfig['statuses'] = [
  { value: 'queued',  stored: 'backlog',  label: 'Backlog',    listTitle: 'Para jogar' },
  { value: 'active',  stored: 'playing',  label: 'Jogando',    listTitle: 'Jogando agora' },
  { value: 'done',    stored: 'finished', label: 'Zerado',     listTitle: 'Zerados' },
  { value: 'dropped', stored: 'dropped',  label: 'Abandonado', listTitle: 'Abandonados' },
];

export const GAMES_CONFIG: MediaConfig = {
  kind: 'games',
  collection: 'games',
  icon: Gamepad2,
  title: 'Jogos',
  subtitle: 'Jogos em andamento, zerados, backlog e estatísticas.',
  singular: 'jogo',
  plural: 'jogos',
  article: 'o',
  none: 'Nenhum',
  doneAdj: 'zerado',
  doneAdjPlural: 'zerados',
  statuses: gameStatuses,
  doneAction: 'Marcar zerado',
  doneDateLabel: 'Data que zerou',
  creatorLabel: 'Estúdio / desenvolvedora',
  creatorPlaceholder: 'Ex: FromSoftware',
  namePlaceholder: 'Ex: Elden Ring',
  genres: GAME_GENRES,
  metric: {
    label: 'Horas jogadas', unit: 'h', required: false, placeholder: '40',
    totalLabel: 'Horas jogadas', format: (n) => `${Math.round(n * 10) / 10}h`,
  },
  platforms: GAME_PLATFORMS,
  fromDoc: (id, d) => ({
    id,
    name: str(d.name),
    creator: str(d.developer),
    genres: arr(d.genres),
    coverUrl: opt(d.coverUrl),
    metric: num(d.hoursPlayed),
    status: statusFromStored({ statuses: gameStatuses }, d.status),
    rating: optNum(d.rating),
    addedDate: str(d.addedDate),
    startDate: opt(d.startDate),
    doneDate: opt(d.finishDate),
    platform: opt(d.platform),
    notes: opt(d.notes),
  }),
  toDoc: (m) => ({
    name: m.name,
    developer: m.creator,
    genres: m.genres,
    coverUrl: m.coverUrl ?? null,
    hoursPlayed: m.metric,
    status: storedFromStatus({ statuses: gameStatuses }, m.status),
    startDate: m.startDate ?? null,
    finishDate: m.status === 'done' || m.status === 'dropped' ? (m.doneDate ?? null) : null,
    rating: m.rating ?? null,
    addedDate: m.addedDate,
    platform: m.platform ?? null,
    notes: m.notes ?? null,
  }),
};

export const MEDIA_CONFIGS: Record<MediaKind, MediaConfig> = {
  movies: MOVIES_CONFIG,
  series: SERIES_CONFIG,
  games: GAMES_CONFIG,
};

export function statusLabel(cfg: MediaConfig, status: MediaStatus) {
  return cfg.statuses.find(s => s.value === status)?.label ?? status;
}
