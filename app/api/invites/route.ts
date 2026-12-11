import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { getRequestUid } from '@/lib/apiAuth';
import { generateInviteCode, MAX_PENDING_INVITES } from '@/lib/invites';

// GET  /api/invites → convites que você criou
// POST /api/invites → cria um convite novo (até MAX_PENDING_INVITES sem uso)
// Precisa do cabeçalho Authorization: Bearer <ID token>.

async function listInvites(uid: string) {
  const snap = await adminDb.collection('invites').where('createdBy', '==', uid).get();
  return snap.docs
    .map(d => {
      const data = d.data();
      const createdAt = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : 0;
      return { code: d.id, used: !!data.usedEmail, createdAt };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function GET(request: NextRequest) {
  const uid = await getRequestUid(request);
  if (!uid) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  return NextResponse.json({ invites: await listInvites(uid) });
}

export async function POST(request: NextRequest) {
  const uid = await getRequestUid(request);
  if (!uid) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

  const current = await listInvites(uid);
  if (current.filter(i => !i.used).length >= MAX_PENDING_INVITES) {
    return NextResponse.json(
      { error: `Você já tem ${MAX_PENDING_INVITES} convites sem uso.` },
      { status: 400 },
    );
  }

  // create() falha se o código já existir; tenta de novo com outro.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateInviteCode();
    try {
      await adminDb.collection('invites').doc(code).create({
        createdBy: uid, createdAt: FieldValue.serverTimestamp(),
      });
      return NextResponse.json({ code });
    } catch (e) {
      if ((e as { code?: number }).code !== 6) throw e; // 6 = ALREADY_EXISTS
    }
  }
  return NextResponse.json({ error: 'Não foi possível gerar o convite.' }, { status: 500 });
}
