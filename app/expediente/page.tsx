'use client';

import AppShell from '@/components/AppShell';
import ExpedientePage from '@/components/ExpedientePage';
import { Timer } from 'lucide-react';

export default function Page() {
  return (
    <AppShell
      title="Expediente"
      subtitle="Divide o seu período em blocos e encaixa o estudo no meio do trabalho."
      icon={Timer}
    >
      <ExpedientePage />
    </AppShell>
  );
}
