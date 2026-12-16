'use client';

import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { isIOS, isStandalone } from '@/lib/platform';
import { useAuth } from '@/contexts/AuthContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'install-prompt-dismissed';

export default function InstallPrompt() {
  const { user } = useAuth();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  // iPhone/iPad não dispara beforeinstallprompt: mostra como instalar pelo Safari.
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try { dismissed = !!localStorage.getItem(DISMISS_KEY); } catch { /* modo privado */ }
    if (dismissed) return;
    if (isIOS() && !isStandalone()) {
      setIosHint(true);
      setVisible(true);
      return;
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const dismiss = () => {
    setVisible(false);
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* modo privado */ }
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    setVisible(false);
  };

  if (!user || !visible) return null;

  if (iosHint) {
    return (
      <div className="dialog fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-4 right-4 z-40 mx-auto flex max-w-sm items-center gap-3 p-3 md:bottom-6 md:left-6 md:right-auto">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-ink bg-ink text-paper">
          <Share size={18} strokeWidth={2.4} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="label">Instalar no iPhone</p>
          <p className="mt-0.5 text-xs font-medium text-ink-2">
            No Safari, toque em Compartilhar e depois em &ldquo;Adicionar à Tela de Início&rdquo;. Assim chegam as notificações.
          </p>
        </div>
        <button onClick={dismiss} aria-label="Dispensar" className="btn btn-icon shrink-0">
          <X size={14} />
        </button>
      </div>
    );
  }

  if (!deferred) return null;

  return (
    <div className="dialog fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-4 right-4 z-40 mx-auto flex max-w-sm items-center gap-3 p-3 md:bottom-6 md:left-6 md:right-auto">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-ink bg-ink text-paper">
        <Download size={18} strokeWidth={2.4} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="label">Instalar Tamagochi Me</p>
        <p className="mt-0.5 text-xs font-medium text-ink-2">Acesso rápido direto da tela inicial</p>
      </div>
      <button onClick={install} className="btn-solid btn-sm shrink-0">
        Instalar
      </button>
      <button onClick={dismiss} aria-label="Dispensar" className="btn btn-icon shrink-0">
        <X size={14} />
      </button>
    </div>
  );
}
