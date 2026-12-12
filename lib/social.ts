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
