import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';
import { PushProvider } from '@/contexts/PushContext';
import WakeLock from '@/components/WakeLock';
import QuickLogFab from '@/components/QuickLogFab';
import InstallPrompt from '@/components/InstallPrompt';

export const metadata: Metadata = {
  title: 'Tamagochi Me',
  description: 'Seus hábitos com evolução Tamagochi e dashboard central.',
  applicationName: 'Tamagochi Me',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Tamagochi Me',
  },
};

export const viewport: Viewport = {
  themeColor: '#faf6ef',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Nunito:wght@500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="text-ink antialiased">
        <AuthProvider>
          <PushProvider>
            {children}
            <Suspense fallback={null}>
              <QuickLogFab />
            </Suspense>
            <InstallPrompt />
          </PushProvider>
        </AuthProvider>
        <WakeLock />
      </body>
    </html>
  );
}
