import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { resolveUserByToken } from '@/lib/device';
import { getTodaySP } from '@/lib/dates';
import { isLinkPreview } from '@/lib/linkPreview';

// Chamado pelo Atalho NFC do iPhone:
// GET /api/creatina/toggle?token=<nfc_token>
// Marca a creatina de hoje (fuso de São Paulo) para o dono do token.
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

  if (existing.exists && existing.data()?.creatine_done === true) {
    return NextResponse.json({ taken: true, date: today, message: '✅ Já registrada hoje!' });
  }

  await docRef.set({ creatine_done: true, updatedAt: new Date() }, { merge: true });
  return NextResponse.json({ taken: true, date: today, message: '✅ Creatina registrada!' });
}
