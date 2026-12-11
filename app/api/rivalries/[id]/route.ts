import { NextRequest, NextResponse } from 'next/server';
import { getRequestUid } from '@/lib/apiAuth';
import { buildDetail, rivalriesCol, RivalryDoc } from '@/lib/rivalryServer';

// GET    /api/rivalries/{id} → ranking e valores diários (só para participantes)
// DELETE /api/rivalries/{id} → apaga a competição (só quem criou)
async function load(request: NextRequest, id: string) {
  const uid = await getRequestUid(request);
  if (!uid) return { error: NextResponse.json({ error: 'Não autenticado' }, { status: 401 }) };
  const snap = await rivalriesCol().doc(id).get();
  const r = snap.data() as RivalryDoc | undefined;
  if (!r || !r.members.includes(uid)) {
    return { error: NextResponse.json({ error: 'Competição não encontrada.' }, { status: 404 }) };
  }
  return { uid, r, ref: snap.ref };
}

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const res = await load(request, params.id);
  if ('error' in res) return res.error;
  return NextResponse.json(await buildDetail(params.id, res.r, res.uid));
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  const res = await load(request, params.id);
  if ('error' in res) return res.error;
  if (res.r.createdBy !== res.uid) return NextResponse.json({ error: 'Só quem criou pode apagar.' }, { status: 403 });
  await res.ref.delete();
  return NextResponse.json({ ok: true });
}
