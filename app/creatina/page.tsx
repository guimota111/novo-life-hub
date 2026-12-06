'use client';

import { useState } from 'react';
import { Flame } from 'lucide-react';
import AppShell from '@/components/AppShell';
import CreatinaCalendar from '@/components/CreatinaCalendar';

export default function CreatinaPage() {
  const [streak, setStreak] = useState(0);
  return (
    <AppShell
      title="Creatina"
      subtitle="sua dose diária de pó mágico"
      right={
        <span className="inline-flex items-center gap-1.5 rounded-full bg-paper-2 px-3.5 py-2 text-[12px] font-extrabold text-ink-2">
          <Flame size={14} className={streak > 0 ? 'text-done' : 'text-ink-3'} />
          {streak} {streak === 1 ? 'dia' : 'dias'} sem furar
        </span>
      }
    >
      <CreatinaCalendar onStreak={setStreak} />
    </AppShell>
  );
}
