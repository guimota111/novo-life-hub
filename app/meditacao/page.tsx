'use client';

import AppShell from '@/components/AppShell';
import MeditacaoPage from '@/components/MeditacaoPage';
import { Wind } from 'lucide-react';

export default function Page() {
  return (
    <AppShell title="Meditação" subtitle="Registre suas sessões de meditação e acompanhe a sequência diária." icon={Wind}>
      <MeditacaoPage />
    </AppShell>
  );
}
