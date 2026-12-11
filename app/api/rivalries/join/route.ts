import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { getRequestUid } from '@/lib/apiAuth';
import { normalizeInviteCode } from '@/lib/invites';
import { MAX_RIVALRY_MEMBERS } from '@/lib/rivalry';
import { rivalriesCol, rivalryStatus, RivalryDoc } from '@/lib/rivalryServer';

// POST /api/rivalries/join  body: { code } → entra na competição com esse código
export async function POST(request: NextRequest) {
  const uid = await getRequestUid(request);
  if (!uid) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const code = normalizeInviteCode(body.code);
  if (!code) return NextResponse.json({ error: 'Código inválido.' }, { status: 400 });

  const snap = await rivalriesCol().where('code', '==', code).limit(1).get();
  if (snap.empty) return NextResponse.json({ error: 'Competição não encontrada.' }, { status: 404 });
  const ref = snap.docs[0].ref;

  try {
    await adminDb.runTransaction(async tx => {
      const r = (await tx.get(ref)).data() as RivalryDoc;
      if (r.members.includes(uid)) return;
      if (rivalryStatus(r) === 'finished') throw new Error('finished');
      if (r.members.length >= MAX_RIVALRY_MEMBERS) throw new Error('full');
      tx.update(ref, { members: FieldValue.arrayUnion(uid) });
    });
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === 'finished') return NextResponse.json({ error: 'Essa competição já terminou.' }, { status: 400 });
    if (msg === 'full') return NextResponse.json({ error: `Essa competição já tem ${MAX_RIVALRY_MEMBERS} participantes.` }, { status: 400 });
    throw e;
  }
  return NextResponse.json({ id: ref.id });
}
