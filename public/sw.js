self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Tamagochi Me', body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'Tamagochi Me';
  const options = {
    body: data.body || '',
    icon: '/icons/icon-192.png?v=20261016-logo2',
    badge: '/icons/icon-192.png?v=20261016-logo2',
    // Mesma tag substitui a notificação anterior em vez de empilhar.
    tag: data.tag || data.url || 'tamagochi',
    renotify: true,
    data: { url: data.url || '/' },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  const target = new URL(url, self.location.origin);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
      // Já está aberto nessa página: só traz para a frente.
      const same = clientList.find((c) => {
        const u = new URL(c.url);
        return u.pathname === target.pathname && u.search === target.search;
      });
      if (same) return same.focus();
      // App aberto em outra página: reaproveita a janela em vez de abrir outra.
      const any = clientList.find((c) => new URL(c.url).origin === target.origin);
      if (any) {
        try {
          const focused = await any.focus();
          if (focused && 'navigate' in focused) return focused.navigate(target.href);
        } catch { /* cai no openWindow */ }
      }
      return self.clients.openWindow(target.href);
    })
  );
});
