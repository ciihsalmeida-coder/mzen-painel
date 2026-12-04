// Service worker do Mzen Lab: recebe os avisos no celular e abre a tela certa ao tocar.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = {texto: e.data && e.data.text()}; }
  e.waitUntil(self.registration.showNotification(m.titulo || 'Mzen Lab', {
    body: m.texto || '', icon: '/assets/icone.png', badge: '/assets/icone.png', tag: m.tag || undefined, renotify: !!m.tag,
    data: {url: m.url || '/'}}));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    for (const c of abertas) if (new URL(c.url).origin === self.location.origin) { await c.focus(); return c.navigate(url).catch(() => null); }
    return self.clients.openWindow(url);
  })());
});
