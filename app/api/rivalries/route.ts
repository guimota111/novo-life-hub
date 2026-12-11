import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getRequestUid } from '@/lib/apiAuth';
import { generateInviteCode } from '@/lib/invites';
import { getTodaySP } from '@/lib/dates';
import { getRivalryMetric, isIsoDate, dateRange, MAX_RIVALRY_DAYS } from '@/lib/rivalry';
import { buildDetail, rivalriesCol, RivalryDoc, toSummary } from '@/lib/rivalryServer';

// GET  /api/rivalries → competições de que você participa, com sua posição
// POST /api/rivalries  body: { name, metric, startDate, endDate } → cria e entra
export async function GET(request: NextRequest) {
  const uid = await getRequestUid(request);
  if (!uid) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

  const snap = await rivalriesCol().where('members', 'array-contains', uid).get();
  const details = await Promise.all(snap.docs.map(d => buildDetail(d.id, d.data() as RivalryDoc, uid)));
  const order = { active: 0, upcoming: 1, finished: 2 } as const;
  const rivalries = details
    .map(toSummary)
    .sort((a, b) => order[a.status] - order[b.status] || b.endDate.localeCompare(a.endDate));
  return NextResponse.json({ rivalries });
}

export async function POST(request: NextRequest) {
  const uid = await getRequestUid(request);
  if (!uid) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  const metric = getRivalryMetric(body.metric)?.key;
  const { startDate, endDate } = body;

  if (name.length < 2 || name.length > 40) return NextResponse.json({ error: 'O nome deve ter entre 2 e 40 caracteres.' }, { status: 400 });
  if (!metric) return NextResponse.json({ error: 'Escolha uma métrica.' }, { status: 400 });
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) return NextResponse.json({ error: 'Datas inválidas.' }, { status: 400 });
  if (endDate < startDate) return NextResponse.json({ error: 'O fim deve ser depois do início.' }, { status: 400 });
  if (endDate < getTodaySP()) return NextResponse.json({ error: 'A competição já teria acabado.' }, { status: 400 });
  if (dateRange(startDate, endDate).length > MAX_RIVALRY_DAYS) {
    return NextResponse.json({ error: `A competição pode durar no máximo ${MAX_RIVALRY_DAYS} dias.` }, { status: 400 });
  }

  const doc: RivalryDoc = {
    name, metric, startDate, endDate,
    code: generateInviteCode(),
    createdBy: uid,
    members: [uid],
  };
  const ref = await rivalriesCol().add({ ...doc, createdAt: FieldValue.serverTimestamp() });
  return NextResponse.json({ id: ref.id, code: doc.code });
}
