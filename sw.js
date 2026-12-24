// ささら記録 Service Worker
// サーバー（Cloud Functions）から届いたプッシュを通知として表示する。
// iPhoneは届いたプッシュを必ず通知として表示しないと、通知の許可を取り消すため、必ず showNotification する。

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = {}; }

  // FCM の data メッセージは payload.data に入る
  const data = payload.data || payload;
  const n = payload.notification || {};
  const title = data.title || n.title || "ささら記録";
  const body = data.body || n.body || "";

  event.waitUntil(self.registration.showNotification(title, {
    body,
    tag: data.tag || "sasara-milk",
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 200, 400, 200, 400],
    data: { url: data.url || "./" }
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "./", self.registration.scope).href;

  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of all) {
      if ("navigate" in client) {
        await client.navigate(url).catch(() => {});
        return client.focus();
      }
    }
    return self.clients.openWindow(url);
  })());
});
