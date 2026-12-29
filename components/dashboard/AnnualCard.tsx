'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { CalendarRange } from 'lucide-react';
import AnnualMascot from '@/components/AnnualMascot';
import { allProgress, buildInsights, type AnnualDailyGoals, type AnnualDay } from '@/lib/annualGoals';
import { useAnnualTargets, useLogsRange } from '@/lib/useAnnualGoals';

// Cartão "Metas do ano" da aba Hoje. Em dezembro, quem não tem metas no ano
// atual já vê o convite para o ano que vem.

const dayBefore = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

export default function AnnualCard({ uid, today, goals, getDay, dataStart, loaded }: {
  uid?: string;
  today: string;
  goals: AnnualDailyGoals;
  /** Dias que o dashboard já carregou, de dataStart até hoje. */
  getDay: (key: string) => AnnualDay;
  dataStart: string;
  loaded: boolean;
}) {
  const thisYear = Number(today.slice(0, 4));
  const isDecember = today.slice(5, 7) === '12';
  const current = useAnnualTargets(uid, thisYear);
  const next = useAnnualTargets(isDecember ? uid : undefined, thisYear + 1);
  const year = current.targets === null && isDecember ? thisYear + 1 : thisYear;
  const { targets, error } = year === thisYear ? current : next;

  // O dashboard já tem os últimos 6 meses; só busca o começo do ano que faltar.
  const older = useLogsRange(targets && year === thisYear ? uid : undefined, `${thisYear}-01-01`, dayBefore(dataStart));

  const insights = useMemo(() => {
    if (!targets || (year === thisYear && (!loaded || !older.logs))) return [];
    const logs: Record<string, Partial<AnnualDay>> = { ...older.logs };
    if (year === thisYear) {
      const d = new Date(`${dataStart < `${year}-01-01` ? `${year}-01-01` : dataStart}T00:00:00Z`);
      for (let k = d.toISOString().slice(0, 10); k <= today; k = d.toISOString().slice(0, 10)) {
        logs[k] = getDay(k);
        d.setUTCDate(d.getUTCDate() + 1);
      }
    }
    return buildInsights(allProgress(targets, logs, goals, year, today), year, today);
  }, [targets, older.logs, loaded, year, thisYear, dataStart, today, goals, getDay]);

  return (
    <section className="bento-card sm:col-span-2 lg:col-span-4 3xl:-order-1">
      <div className="card-head">
        <span className="card-chip"><CalendarRange size={14} strokeWidth={2.6} /></span>
        <span className="label">Metas de {year}</span>
        <Link href="/metas-anuais" className="card-meta hover:text-ink">ver mais</Link>
      </div>
      {insights.length > 0 ? (
        <AnnualMascot insights={insights} />
      ) : targets === null || (targets && Object.values(targets).every(t => t === null)) ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold text-ink-2">Escolha quanto de cada hábito você quer cumprir em {year}.</p>
          <Link href="/metas-anuais" className="btn-solid">Definir metas de {year}</Link>
        </div>
      ) : (
        <p className="text-sm font-bold text-ink-2">{error || older.error ? 'Não consegui carregar suas metas do ano.' : 'Calculando suas metas do ano…'}</p>
      )}
    </section>
  );
}
