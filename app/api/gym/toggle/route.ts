import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { resolveUserByToken } from '@/lib/device';
import { getTodaySP } from '@/lib/dates';
import { isLinkPreview } from '@/lib/linkPreview';

// GET /api/gym/toggle?token=<nfc_token>
// Marca o treino de hoje (fuso de São Paulo) para o dono do token.
// Mesmo esquema de token de /api/creatina/toggle (coleção nfc_tokens).
export async function GET(request: NextRequest) {
  // Prévia de link (colado no WhatsApp/iMessage) não marca nada.
  if (isLinkPreview(request.headers.get('user-agent'))) {
    return NextResponse.json({ ok: true, preview: true });
  }

  const token = request.nextUrl.searchParams.get('token');
  if (!token) {
    return NextResponse.json({ error: 'Token ausente' }, { status: 400 });
  }

  const userId = await resolveUserByToken(token);
  if (!userId) {
    return NextResponse.json({ error: 'Token inválido' }, { status: 401 });
  }

  const today = getTodaySP();
  const docRef = adminDb.collection('users').doc(userId).collection('daily_logs').doc(today);
  const existing = await docRef.get();

  if (existing.exists && existing.data()?.gym_done === true) {
    return NextResponse.json({ gym_done: true, date: today, message: '✅ Treino já registrado hoje!' });
  }

  await docRef.set({ gym_done: true, updatedAt: new Date() }, { merge: true });
  return NextResponse.json({ gym_done: true, date: today, message: '✅ Treino registrado!' });
}
