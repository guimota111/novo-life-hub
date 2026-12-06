'use client';

import AppShell from '@/components/AppShell';
import LeituraPage from '@/components/LeituraPage';
import { BookOpen } from 'lucide-react';

export default function Page() {
  return (
    <AppShell title="Leitura" subtitle="Livros, sessões e progresso de leitura." icon={BookOpen}>
      <LeituraPage />
    </AppShell>
  );
}
