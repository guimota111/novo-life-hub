'use client';

import AppShell from '@/components/AppShell';
import EstudoPage from '@/components/EstudoPage';
import { GraduationCap } from 'lucide-react';

export default function Page() {
  return (
    <AppShell title="Estudo" subtitle="Sessões de estudo, áreas e progresso de aprendizado." icon={GraduationCap}>
      <EstudoPage />
    </AppShell>
  );
}
