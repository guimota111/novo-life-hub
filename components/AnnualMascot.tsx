'use client';

import Image from 'next/image';
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { cx } from '@/components/ui';
import { insightMascot, type AnnualInsight } from '@/lib/annualGoals';

// Mascote falando sobre as metas do ano: uma fala por vez, a mais importante
// primeiro, e um botão para a próxima.
export default function AnnualMascot({ insights, plain = false }: { insights: AnnualInsight[]; /** Sem a caixa bege, para usar direto num cartão. */ plain?: boolean }) {
  const [index, setIndex] = useState(0);
  if (!insights.length) return null;
  const i = index % insights.length;
  const current = insights[i];

  return (
    <div className={cx('flex items-center gap-4', !plain && 'inset')}>
      <div className="mascot-float relative h-20 w-20 shrink-0">
        <Image src={insightMascot(current.tone)} alt="" fill sizes="80px" className="object-contain" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold leading-snug text-ink" aria-live="polite">{current.text}</p>
        {insights.length > 1 && (
          <button type="button" onClick={() => setIndex(i + 1)} className="btn btn-sm mt-2">
            Próximo insight <span className="text-ink-2">{i + 1}/{insights.length}</span> <ChevronRight size={13} />
          </button>
        )}
      </div>
    </div>
  );
}
