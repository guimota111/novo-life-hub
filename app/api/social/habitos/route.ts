import { NextRequest, NextResponse } from 'next/server';
import { getRequestUid } from '@/lib/apiAuth';
import { buildHabitsFeed } from '@/lib/socialHabitsServer';

export const dynamic = 'force-dynamic';

// GET /api/social/habitos → seus hábitos das últimas 8 semanas + os de quem
// escolheu "Mostrar meus hábitos" (só números por dia; metas e anotações não saem).
export async function GET(request: NextRequest) {
  const uid = await getRequestUid(request);
  if (!uid) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  try {
    return NextResponse.json(await buildHabitsFeed(uid));
  } catch (e) {
    console.error('social/habitos', e);
    return NextResponse.json({ error: 'Não deu para carregar os hábitos dos amigos.' }, { status: 500 });
  }
}
