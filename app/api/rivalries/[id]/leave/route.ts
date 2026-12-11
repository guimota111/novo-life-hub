import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getRequestUid } from '@/lib/apiAuth';
import { rivalriesCol, RivalryDoc } from '@/lib/rivalryServer';

// POST /api/rivalries/{id}/leave → sai da competição (quem criou apaga em vez de sair)
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const uid = await getRequestUid(request);
  if (!uid) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  const ref = rivalriesCol().doc(params.id);
  const r = (await ref.get()).data() as RivalryDoc | undefined;
  if (!r || !r.members.includes(uid)) return NextResponse.json({ error: 'Competição não encontrada.' }, { status: 404 });
  if (r.createdBy === uid) return NextResponse.json({ error: 'Quem criou não sai: apague a competição.' }, { status: 400 });
  await ref.update({ members: FieldValue.arrayRemove(uid) });
  return NextResponse.json({ ok: true });
}
