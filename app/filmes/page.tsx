'use client';

import AppShell from '@/components/AppShell';
import MediaPage from '@/components/MediaPage';
import { MOVIES_CONFIG } from '@/lib/media';
import { Film } from 'lucide-react';

export default function Page() {
  return (
    <AppShell title={MOVIES_CONFIG.title} subtitle={MOVIES_CONFIG.subtitle} icon={Film}>
      <MediaPage kind="movies" />
    </AppShell>
  );
}
