// Lazer dos amigos: tipos e regras comuns ao servidor e à página /amigos.
//
// Cada usuário escolhe se mostra o próprio lazer (filmes, séries, livros e
// jogos, com as notas de 0 a 10) aos outros usuários do app. A escolha fica em
// users/{uid}/settings/sharing { lazer: boolean }. Quem nunca escolheu segue
// SHARING_DEFAULT. As anotações escritas (campo notes) nunca saem do dono.
//
// Os dados de um usuário só chegam aos outros pela rota /api/social/lazer, que
// usa o Admin SDK; as regras do Firestore continuam "cada um lê só o seu".

import type { MediaStatus } from '@/lib/media';

export type SocialKind = 'movies' | 'series' | 'books' | 'games';

/** Vale para quem nunca mexeu na opção "Mostrar meu lazer". */
export const SHARING_DEFAULT = false;

/** Vale para quem nunca mexeu na opção "Mostrar meus hábitos" (escolha à parte). */
export const HABITS_SHARING_DEFAULT = false;

export interface SocialItem {
  kind: SocialKind;
  /** Chave para achar o mesmo título em listas de pessoas diferentes. */
  key: string;
  name: string;
  creator: string;
  genres: string[];
  coverUrl?: string;
  status: MediaStatus;
  rating?: number;      // 0–10
  /** Data mais recente do item: conclusão, início ou cadastro (YYYY-MM-DD). */
  date: string;
  /** Texto curto de progresso, como "T2 · 14 ep" ou "120 p." */
  progress?: string;
}

export interface SocialPerson {
  uid: string;
  displayName: string;
  items: SocialItem[];
}

export interface SocialFeed {
  me: { sharing: boolean; items: SocialItem[] };
  people: SocialPerson[];
}

export const KIND_LABEL: Record<SocialKind, { one: string; many: string }> = {
  movies: { one: 'Filme', many: 'Filmes' },
  series: { one: 'Série', many: 'Séries' },
  books:  { one: 'Livro', many: 'Livros' },
  games:  { one: 'Jogo',  many: 'Jogos' },
};

/** "Ana está assistindo", "Ana terminou"… */
export const STATUS_VERB: Record<SocialKind, Record<MediaStatus, string>> = {
  movies: { queued: 'quer assistir', active: 'está assistindo', done: 'assistiu', dropped: 'largou' },
  series: { queued: 'quer assistir', active: 'está assistindo', done: 'terminou', dropped: 'largou' },
  books:  { queued: 'quer ler',      active: 'está lendo',      done: 'leu',       dropped: 'largou' },
  games:  { queued: 'quer jogar',    active: 'está jogando',    done: 'zerou',     dropped: 'largou' },
};

/** Normaliza o título: sem acento, caixa baixa, só letras e números. */
export function titleKey(kind: SocialKind, name: string): string {
  const norm = name
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return `${kind}:${norm}`;
}

// ── Hábitos dos amigos ───────────────────────────────────────────────────────
// Cada um escolhe à parte se mostra os hábitos (users/{uid}/settings/sharing
// { habitos: boolean }). Só saem números por dia; metas pessoais, anotações,
// treinos, sessões e saúde detalhada ficam na conta. "Metas batidas" é calculado
// no servidor com as metas de cada um, que não são enviadas.

export type HabitKey = 'goals' | 'steps' | 'water_ml' | 'reading_pages' | 'study_minutes' | 'meditation_minutes' | 'gym';

/** Um dia de hábitos (mesma ordem de `days`). */
export type HabitDay = Record<HabitKey, number>;

export interface HabitPerson {
  uid: string;
  displayName: string;
  daily: HabitDay[];
}

export interface HabitsFeed {
  /** Datas AAAA-MM-DD, da mais antiga até hoje (fuso de São Paulo). */
  days: string[];
  me: { sharing: boolean; daily: HabitDay[] };
  people: HabitPerson[];
}

export const HABIT_DAYS = 56; // 4 semanas + as 4 anteriores, para comparar períodos

export const HABIT_METRICS: { key: HabitKey; label: string; unit: string }[] = [
  { key: 'goals',              label: 'Metas batidas', unit: 'metas' },
  { key: 'steps',              label: 'Passos',        unit: 'passos' },
  { key: 'water_ml',           label: 'Água',          unit: 'ml' },
  { key: 'reading_pages',      label: 'Leitura',       unit: 'páginas' },
  { key: 'study_minutes',      label: 'Estudo',        unit: 'min' },
  { key: 'meditation_minutes', label: 'Meditação',     unit: 'min' },
  { key: 'gym',                label: 'Academia',      unit: 'dias' },
];

export function formatHabit(key: HabitKey, value: number): string {
  if (key === 'water_ml') return value >= 1000 ? `${(value / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L` : `${Math.round(value)} ml`;
  if (key === 'study_minutes' || key === 'meditation_minutes') {
    const h = Math.floor(value / 60), m = Math.round(value % 60);
    return h > 0 ? `${h}h${m ? ` ${m}min` : ''}` : `${m} min`;
  }
  if (key === 'gym') return `${value} ${value === 1 ? 'dia' : 'dias'}`;
  if (key === 'goals') return `${value} ${value === 1 ? 'meta' : 'metas'}`;
  return Math.round(value).toLocaleString('pt-BR');
}
