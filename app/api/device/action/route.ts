import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import {
  getMetric, getTodaySP, resolveUserByToken, loadGoals,
} from '@/lib/device';

// POST /api/device/action?token=<device_token>
// Body: { "metric": "agua", "amount": 250 }        (num  -> incrementa)
//    ou: { "metric": "academia", "value": 1 }       (bool -> define feito=1/nao=0)
//   - num  : incrementa o campo por `amount` (aceita negativo; não passa de 0)
//   - bool : define o valor absoluto por `value` (0/1). Se `value` ausente, alterna.
//            (o valor absoluto evita conflito ao sincronizar acoes feitas offline)
// Retorna o novo valor: { metric, atual, meta, date }
export async function POST(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token');
  const uid = await resolveUserByToken(token);
  if (!uid) {
    return NextResponse.json(
      { error: token ? 'Token inválido' : 'Token ausente' },
      { status: token ? 401 : 400 },
    );
  }

  let body: { metric?: string; amount?: number; value?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const m = getMetric(body.metric ?? '');
  if (!m) return NextResponse.json({ error: 'Métrica desconhecida' }, { status: 400 });
  if (m.readonly) {
    return NextResponse.json({ error: `'${m.key}' é somente leitura` }, { status: 403 });
  }

  let amount = 0;
  if (m.type === 'num') {
    amount = Number(body.amount ?? 0);
    if (!Number.isFinite(amount)) {
      return NextResponse.json({ error: 'amount inválido' }, { status: 400 });
    }
  }

  const today = getTodaySP();
  const ref = adminDb.collection('users').doc(uid).collection('daily_logs').doc(today);

  // Transação: dois toques rápidos no aparelho (ou o app e o aparelho ao mesmo
  // tempo) não podem se sobrescrever. Antes era ler-somar-gravar sem trava.
  const atual = await adminDb.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const log = (snap.exists ? snap.data() : {}) as Record<string, unknown>;
    if (m.type === 'bool') {
      const novo = body.value !== undefined ? !!Number(body.value) : !(log[m.field] === true);
      tx.set(ref, { [m.field]: novo, updatedAt: new Date() }, { merge: true });
      return novo ? 1 : 0;
    }
    const novo = Math.max(0, (Number(log[m.field] ?? 0) || 0) + amount);
    tx.set(ref, { [m.field]: novo, updatedAt: new Date() }, { merge: true });
    return novo;
  });

  let meta = 1;
  if (m.type === 'num') {
    const goals = await loadGoals(uid);
    meta = m.goalField ? Number(goals[m.goalField] ?? 1) || 1 : 1;
  }

  return NextResponse.json({ metric: m.key, atual, meta, date: today });
}
