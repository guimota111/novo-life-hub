'use client';

import AppShell from '@/components/AppShell';
import MediaPage from '@/components/MediaPage';
import { SERIES_CONFIG } from '@/lib/media';
import { Tv } from 'lucide-react';

export default function Page() {
  return (
    <AppShell title={SERIES_CONFIG.title} subtitle={SERIES_CONFIG.subtitle} icon={Tv}>
      <MediaPage kind="series" />
    </AppShell>
  );
}
