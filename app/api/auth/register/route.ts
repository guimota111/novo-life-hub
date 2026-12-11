import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { normalizeDisplayName, normalizeInviteCode } from '@/lib/invites';

// POST /api/auth/register  body: { email, password, displayName, invite }
// Cria a conta só com um convite válido e ainda não usado. O cadastro direto
// pelo SDK do Firebase deve ficar desligado no console (Authentication >
// Settings > User actions > "Enable create (sign-up)"); o Admin SDK continua
// podendo criar contas.
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const displayName = normalizeDisplayName(body.displayName);
  const code = normalizeInviteCode(body.invite);

  if (!email || !password) return NextResponse.json({ error: 'Preencha e-mail e senha.' }, { status: 400 });
  if (password.length < 6) return NextResponse.json({ error: 'A senha deve ter pelo menos 6 caracteres.' }, { status: 400 });
  if (!displayName) return NextResponse.json({ error: 'O apelido deve ter entre 2 e 30 caracteres.' }, { status: 400 });
  if (!code) return NextResponse.json({ error: 'Código de convite inválido.' }, { status: 400 });

  const inviteRef = adminDb.collection('invites').doc(code);

  // 1. Reserva o convite numa transação, para dois cadastros não usarem o mesmo código.
  try {
    await adminDb.runTransaction(async tx => {
      const snap = await tx.get(inviteRef);
      if (!snap.exists) throw new Error('invite-not-found');
      if (snap.data()?.usedEmail) throw new Error('invite-used');
      tx.update(inviteRef, { usedEmail: email, usedAt: FieldValue.serverTimestamp() });
    });
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === 'invite-not-found') return NextResponse.json({ error: 'Convite não encontrado.' }, { status: 400 });
    if (msg === 'invite-used') return NextResponse.json({ error: 'Este convite já foi usado.' }, { status: 400 });
    console.error('[auth/register] reserva do convite', e);
    return NextResponse.json({ error: 'Erro ao validar o convite.' }, { status: 500 });
  }

  // 2. Cria a conta. Se falhar, devolve o convite.
  let uid: string;
  try {
    const user = await adminAuth.createUser({ email, password, displayName });
    uid = user.uid;
  } catch (e) {
    await inviteRef.update({ usedEmail: FieldValue.delete(), usedAt: FieldValue.delete() }).catch(() => {});
    const code = (e as { code?: string }).code;
    if (code === 'auth/email-already-exists') return NextResponse.json({ error: 'Este e-mail já está em uso.' }, { status: 400 });
    if (code === 'auth/invalid-email') return NextResponse.json({ error: 'O formato do e-mail é inválido.' }, { status: 400 });
    if (code === 'auth/invalid-password') return NextResponse.json({ error: 'A senha deve ter pelo menos 6 caracteres.' }, { status: 400 });
    console.error('[auth/register] createUser', e);
    return NextResponse.json({ error: 'Erro ao criar conta.' }, { status: 500 });
  }

  // 3. Perfil privado, perfil público e convite marcado com o novo uid.
  const invitedBy = (await inviteRef.get()).data()?.createdBy ?? null;
  const batch = adminDb.batch();
  batch.set(adminDb.collection('users').doc(uid), {
    email, displayName, invitedBy, createdAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  batch.set(adminDb.collection('public_profiles').doc(uid), {
    displayName, updatedAt: FieldValue.serverTimestamp(),
  });
  batch.update(inviteRef, { usedBy: uid });
  await batch.commit();

  return NextResponse.json({ ok: true });
}
