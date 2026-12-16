import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  const iconVersion = '20261016-logo2';

  return {
    id: '/',
    name: 'Tamagochi Me',
    short_name: 'Tamagochi Me',
    description: 'Habits tracker com evolução Tamagochi e dashboard central.',
    start_url: '/',
    scope: '/',
    lang: 'pt-BR',
    dir: 'ltr',
    display: 'standalone',
    orientation: 'any',
    background_color: '#faf6ef',
    theme_color: '#faf6ef',
    icons: [
      { src: `/icons/icon-192.png?v=${iconVersion}`, sizes: '192x192', type: 'image/png' },
      { src: `/icons/icon-512.png?v=${iconVersion}`, sizes: '512x512', type: 'image/png' },
      {
        // Versão própria: o maskable passou a ter margem de segurança (16/12).
        src: `/icons/icon-maskable-512.png?v=${iconVersion}-m2`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      { name: 'Registrar água', short_name: 'Água', url: '/?quick=water', icons: [{ src: `/icons/icon-192.png?v=${iconVersion}`, sizes: '192x192', type: 'image/png' }] },
      { name: 'Marcar treino', short_name: 'Treino', url: '/?quick=gym', icons: [{ src: `/icons/icon-192.png?v=${iconVersion}`, sizes: '192x192', type: 'image/png' }] },
      { name: 'Amigos', short_name: 'Amigos', url: '/amigos', icons: [{ src: `/icons/icon-192.png?v=${iconVersion}`, sizes: '192x192', type: 'image/png' }] },
    ],
  };
}
