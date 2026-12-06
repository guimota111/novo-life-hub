'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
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

  useEffect(() => {
    if (localStorage.getItem(DISMISS_KEY)) return;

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
    localStorage.setItem(DISMISS_KEY, '1');
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    setVisible(false);
  };

  if (!user || !visible || !deferred) return null;

  return (
    <div className="dialog fixed bottom-24 left-4 right-4 z-40 mx-auto flex max-w-sm items-center gap-3 p-3 md:bottom-6 md:left-6 md:right-auto">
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
