'use client';

import AppShell from '@/components/AppShell';
import PassosStats from '@/components/PassosStats';
import { Footprints } from 'lucide-react';

export default function PassosPage() {
  return (
    <AppShell
      title="Passos e Distância"
      subtitle="Sincronizado com Apple Saúde via Health Auto Export."
      icon={Footprints}
    >
      <PassosStats />
    </AppShell>
  );
}
