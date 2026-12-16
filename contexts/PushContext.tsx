'use client';

import {
  createContext, useContext, useEffect, useState, useCallback, ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import { db } from '@/lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { authedFetch } from '@/lib/authedFetch';
import { isIOS, isStandalone } from '@/lib/platform';

interface PushContextValue {
  permission: NotificationPermission | 'unsupported';
  /** iPhone/iPad numa aba do Safari: precisa instalar o app para ter notificação. */
  needsInstall: boolean;
  subscription: PushSubscription | null;
  requesting: boolean;
  enable: () => Promise<void>;
  sendPush: (title: string, body: string, url?: string) => Promise<void>;
}

const PushContext = createContext<PushContextValue | null>(null);

export function usePush() {
  const ctx = useContext(PushContext);
  if (!ctx) throw new Error('usePush must be used inside PushProvider');
  return ctx;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

/** Id estável por aparelho: hash do endpoint da inscrição. */
async function subscriptionId(endpoint: string): Promise<string> {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
    return Array.from(new Uint8Array(buf).slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    let h = 0;
    for (let i = 0; i < endpoint.length; i++) h = (h * 31 + endpoint.charCodeAt(i)) | 0;
    return `h${(h >>> 0).toString(16)}${endpoint.length}`;
  }
}

async function saveSubscription(uid: string, sub: PushSubscription) {
  const data = JSON.parse(JSON.stringify(sub));
  const id = await subscriptionId(sub.endpoint);
  await Promise.all([
    setDoc(doc(db, 'users', uid, 'push_subscriptions', id), { ...data, updatedAt: new Date() }),
    // Documento antigo (último aparelho), mantido para compatibilidade.
    setDoc(doc(db, 'users', uid, 'settings', 'push_subscription'), data),
  ]);
}

export function PushProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [swReg, setSwReg] = useState<ServiceWorkerRegistration | null>(null);

  const [needsInstall, setNeedsInstall] = useState(false);

  // Registra o service worker uma vez. Sem SW ou PushManager (WebView, Safari
  // numa aba no iPhone) marca 'unsupported' em vez de deixar o botão mudo.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const ios = isIOS();
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    // iPhone só recebe notificação com o app instalado na tela inicial (iOS 16.4+).
    setNeedsInstall(ios && !isStandalone());
    if (!('serviceWorker' in navigator)) { setPermission('unsupported'); return; }
    setPermission(supported ? Notification.permission : 'unsupported');

    navigator.serviceWorker.register('/sw.js').then(reg => {
      setSwReg(reg);
      return reg.pushManager?.getSubscription() ?? null;
    }).then(sub => {
      if (sub) setSubscription(sub);
    }).catch(() => {/* sw registration failed silently */});
  }, []);

  // Cada aparelho guarda a própria inscrição em push_subscriptions/{id}; antes
  // havia um documento só, e ativar no iPhone apagava o do computador. Aqui o
  // aparelho que já tinha notificação ativa se registra na lista nova.
  useEffect(() => {
    if (!user || !subscription) return;
    saveSubscription(user.uid, subscription).catch(() => {});
  }, [user, subscription]);

  const enable = useCallback(async () => {
    if (!('Notification' in window) || !swReg) return;
    setRequesting(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') return;

      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!;
      const sub = await swReg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as unknown as ArrayBuffer,
      });
      setSubscription(sub);

      // Guarda a inscrição deste aparelho (o efeito acima também cobre isso).
      if (user) await saveSubscription(user.uid, sub);
    } finally {
      setRequesting(false);
    }
  }, [swReg, user]);

  // Vai para todos os aparelhos com notificação ativa, mesmo que este não tenha.
  const sendPush = useCallback(async (title: string, body: string, url?: string) => {
    if (!user) return;
    try {
      // O servidor usa a inscrição salva no Firestore e só envia para o próprio usuário.
      const res = await authedFetch('/api/push', {
        method: 'POST',
        body: JSON.stringify({ title, body, url }),
      });
      if (res.status === 410) {
        // Subscription expirada — o servidor já limpou o documento
        setSubscription(null);
      }
    } catch {
      // Push failures are non-fatal
    }
  }, [subscription, user]);

  return (
    <PushContext.Provider value={{ permission, needsInstall, subscription, requesting, enable, sendPush }}>
      {children}
    </PushContext.Provider>
  );
}
