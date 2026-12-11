'use client';

import { auth } from '@/lib/firebase';

// fetch que envia o ID token do usuário logado, para as rotas que usam
// getRequestUid (lib/apiAuth.ts).
export async function authedFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = await auth.currentUser?.getIdToken();
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  return fetch(input, { ...init, headers });
}
