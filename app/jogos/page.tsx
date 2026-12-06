'use client';

import AppShell from '@/components/AppShell';
import MediaPage from '@/components/MediaPage';
import { GAMES_CONFIG } from '@/lib/media';
import { Gamepad2 } from 'lucide-react';

export default function Page() {
  return (
    <AppShell title={GAMES_CONFIG.title} subtitle={GAMES_CONFIG.subtitle} icon={Gamepad2}>
      <MediaPage kind="games" />
    </AppShell>
  );
}
