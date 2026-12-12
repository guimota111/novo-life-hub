import { NextRequest, NextResponse } from 'next/server';
import { getRequestUid } from '@/lib/apiAuth';
import { buildSocialFeed } from '@/lib/socialServer';

export const dynamic = 'force-dynamic';

// GET /api/social/lazer → seu lazer + o de quem escolheu mostrar o próprio
// (títulos, situação e notas; nunca as anotações escritas).
export async function GET(request: NextRequest) {
  const uid = await getRequestUid(request);
  if (!uid) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  try {
    return NextResponse.json(await buildSocialFeed(uid));
  } catch (e) {
    console.error('social/lazer', e);
    return NextResponse.json({ error: 'Não deu para carregar o lazer dos amigos.' }, { status: 500 });
  }
}
