/* Notification click: focus an open Ghiraas window (or open one) at the reminder's link. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || '/';
  // app routes ('/quran') are relative to where the app is served (it may live under a sub-path)
  const url = new URL(String(link).replace(/^\//, ''), self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if (new URL(w.url).origin === self.location.origin && 'focus' in w) {
          return w.focus().then(() => ('navigate' in w ? w.navigate(url) : undefined));
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

/* Web Push (when a backend sends one): show it quietly, RTL. */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data && event.data.text() };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'غِراس', {
      body: data.body || '',
      icon: 'icon.svg',
      badge: 'icon.svg',
      dir: 'rtl',
      lang: 'ar',
      silent: true,
      data: { link: data.link || '/' },
    }),
  );
});
