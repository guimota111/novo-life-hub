import type { NextRequest } from 'next/server';
import { adminAuth } from '@/lib/firebase-admin';

// Lê o ID token do Firebase do cabeçalho "Authorization: Bearer <token>" e
// devolve o uid de quem chamou, ou null se o token faltar ou for inválido.
// Use nas rotas chamadas pelo próprio app (as rotas de atalho NFC/aparelho
// continuam usando os tokens de automação em nfc_tokens/health_tokens).
export async function getRequestUid(request: NextRequest | Request): Promise<string | null> {
  const header = request.headers.get('authorization') ?? '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(match[1]);
    return decoded.uid;
  } catch {
    return null;
  }
}
