import { NextRequest, NextResponse } from 'next/server';
import webpush from 'web-push';
import { adminDb } from '@/lib/firebase-admin';
import { getRequestUid } from '@/lib/apiAuth';

// POST /api/push  body: { title, body, url? }
// Envia uma notificação para todos os aparelhos do próprio usuário logado
// (users/{uid}/push_subscriptions/*; se ainda não houver nenhum, usa o
// documento antigo settings/push_subscription). Precisa do cabeçalho
// Authorization: Bearer <ID token>.
export async function POST(req: NextRequest) {
  const uid = await getRequestUid(req);
  if (!uid) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

  webpush.setVapidDetails(
    process.env.VAPID_EMAIL!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );

  const userRef = adminDb.collection('users').doc(uid);
  const legacyRef = userRef.collection('settings').doc('push_subscription');

  let payload: string;
  try {
    const { title, body, url } = await req.json();
    payload = JSON.stringify({
      title: String(title ?? ''),
      body: String(body ?? ''),
      url: typeof url === 'string' ? url : '/recordes',
    });
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  try {
    const subsSnap = await userRef.collection('push_subscriptions').get();
    const targets: { ref: FirebaseFirestore.DocumentReference; sub: webpush.PushSubscription }[] =
      subsSnap.docs
        .map(d => ({ ref: d.ref, sub: d.data() as webpush.PushSubscription }))
        .filter(t => !!t.sub?.endpoint);

    if (!targets.length) {
      const legacy = (await legacyRef.get()).data() as webpush.PushSubscription | undefined;
      if (legacy?.endpoint) targets.push({ ref: legacyRef, sub: legacy });
    }
    if (!targets.length) {
      return NextResponse.json({ error: 'Notificações não ativadas' }, { status: 400 });
    }

    let sent = 0, expired = 0;
    await Promise.all(targets.map(async t => {
      try {
        await webpush.sendNotification(t.sub, payload);
        sent++;
      } catch (err: any) {
        // 404/410 = inscrição que não existe mais (app removido, permissão retirada)
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          expired++;
          if (t.ref.id === 'push_subscription') await t.ref.set({});
          else await t.ref.delete();
        } else {
          console.error('[push]', err?.statusCode ?? err);
        }
      }
    }));

    if (!sent && expired === targets.length) {
      return NextResponse.json({ error: 'subscription expirada', expired: true }, { status: 410 });
    }
    return NextResponse.json({ ok: true, sent, expired });
  } catch (err) {
    console.error('[push]', err);
    return NextResponse.json({ error: 'Erro ao enviar notificação' }, { status: 500 });
  }
}
