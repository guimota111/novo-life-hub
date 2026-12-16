'use client';

import { authedFetch } from '@/lib/authedFetch';
import { copyText } from '@/lib/platform';

/** Chama uma rota de rivalidade e lança Error com a mensagem do servidor. */
export async function rivalryApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await authedFetch(path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Algo deu errado.');
  return data as T;
}

export function todaySP(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function fmtDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export const STATUS_LABEL = { upcoming: 'Vai começar', active: 'Valendo', finished: 'Encerrada' } as const;
export const STATUS_TONE = { upcoming: 'part', active: 'done', finished: 'ink' } as const;

export async function shareRivalry(code: string, name: string): Promise<'shared' | 'copied'> {
  const url = `${window.location.origin}/rivalidade?entrar=${code}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: name, text: `Entra na competição "${name}" no Tamagochi! Código: ${code}`, url });
      return 'shared';
    } catch (e) {
      // Cancelado pelo usuário: não copia (o Safari recusaria sem o toque).
      if ((e as DOMException)?.name === 'AbortError') return 'shared';
    }
  }
  await copyText(url);
  return 'copied';
}
