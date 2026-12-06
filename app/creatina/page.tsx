'use client';

import AppShell from '@/components/AppShell';
import CreatinaCalendar from '@/components/CreatinaCalendar';
import { Pill } from 'lucide-react';

export default function CreatinaPage() {
  return (
    <AppShell
      title="Creatina"
      subtitle="Clique no dia para marcar. Use o adesivo NFC para registrar automaticamente."
      icon={Pill}
    >
      <CreatinaCalendar />
    </AppShell>
  );
}
