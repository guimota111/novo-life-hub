import { NextRequest, NextResponse } from 'next/server';
import webpush from 'web-push';
import { adminDb } from '@/lib/firebase-admin';
import { getRequestUid } from '@/lib/apiAuth';

// POST /api/push  body: { title, body, url? }
// Envia uma notificação para o próprio usuário logado, usando a inscrição
// salva em users/{uid}/settings/push_subscription. Precisa do cabeçalho
// Authorization: Bearer <ID token>.
export async function POST(req: NextRequest) {
  const uid = await getRequestUid(req);
  if (!uid) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

  webpush.setVapidDetails(
    process.env.VAPID_EMAIL!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );

  const subRef = adminDb.collection('users').doc(uid).collection('settings').doc('push_subscription');

  try {
    const { title, body, url } = await req.json();
    const subscription = (await subRef.get()).data();

    if (!subscription?.endpoint) {
      return NextResponse.json({ error: 'Notificações não ativadas' }, { status: 400 });
    }

    await webpush.sendNotification(
      subscription as webpush.PushSubscription,
      JSON.stringify({ title: String(title ?? ''), body: String(body ?? ''), url: typeof url === 'string' ? url : '/recordes' }),
    );

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    // 410 = subscription expired / unsubscribed
    if (err?.statusCode === 410) {
      await subRef.set({});
      return NextResponse.json({ error: 'subscription expirada', expired: true }, { status: 410 });
    }
    console.error('[push]', err);
    return NextResponse.json({ error: 'Erro ao enviar notificação' }, { status: 500 });
  }
}
