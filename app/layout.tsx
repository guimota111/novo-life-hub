import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';
import { PushProvider } from '@/contexts/PushContext';
import { ThemeProvider, THEME_KEY } from '@/contexts/ThemeContext';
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
  themeColor: '#ffffff',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

// Aplica o modo salvo (P&B ou Cor) antes da primeira pintura, sem piscar.
const themeInit = `try{if(localStorage.getItem('${THEME_KEY}')==='bw')document.documentElement.classList.add('bw')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600;700&family=Space+Grotesk:wght@500;700&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="bg-paper text-ink antialiased">
        <ThemeProvider>
          <AuthProvider>
            <PushProvider>
              {children}
              <Suspense fallback={null}>
                <QuickLogFab />
              </Suspense>
              <InstallPrompt />
            </PushProvider>
          </AuthProvider>
        </ThemeProvider>
        <WakeLock />
      </body>
    </html>
  );
}
