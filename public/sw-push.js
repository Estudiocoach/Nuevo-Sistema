/* Service Worker Web Push (VAPID) handler for Estudio Coach (no fetch/HTML caching) */

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys
            .filter(function (key) {
              return key.indexOf('workbox-') === 0;
            })
            .map(function (key) {
              return caches.delete(key);
            })
        );
      })
      .catch(function () {})
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('push', function (event) {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch (_err) {
      try {
        payload = {
          title: 'Estudio Coach',
          body: event.data.text() || 'Tienes una nueva notificación.'
        };
      } catch (_e2) {
        payload = {
          title: 'Estudio Coach',
          body: 'Tienes una nueva notificación.'
        };
      }
    }
  }

  const title = payload.title || 'Estudio Coach';
  const body = payload.body || 'Tienes una nueva notificación en tu espacio de trabajo.';
  const notificationId = payload.notificationId || '';
  const targetContentId = payload.targetContentId || '';
  const clientId = payload.clientId || '';
  const tag = payload.tag || (notificationId ? `ec-notif-${notificationId}` : `ec-push-${Date.now()}`);
  const url = payload.url || '/';
  const isTest = Boolean(payload.isTest);

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        let hasFocusedVisibleClient = false;

        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          if (client.visibilityState === 'visible' && client.focused) {
            hasFocusedVisibleClient = true;
            try {
              client.postMessage({
                type: 'PUSH_RECEIVED_FOREGROUND',
                payload: {
                  title: title,
                  body: body,
                  notificationId: notificationId,
                  targetContentId: targetContentId,
                  clientId: clientId,
                  type: payload.type || 'sistema',
                  url: url,
                  isTest: isTest
                }
              });
            } catch (_e) {}
          }
        }

        if (!hasFocusedVisibleClient || isTest) {
          return self.registration.showNotification(title, {
            body: body,
            icon: '/pwa-192x192.png',
            badge: '/favicon.png',
            tag: tag,
            renotify: true,
            vibrate: [180, 70, 180],
            data: {
              url: url,
              notificationId: notificationId,
              targetContentId: targetContentId,
              clientId: clientId,
              type: payload.type || 'sistema'
            }
          });
        }
      })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};

  const params = new URLSearchParams();
  params.set('openNotif', '1');
  if (data.clientId) params.set('clientId', String(data.clientId));
  if (data.targetContentId) params.set('targetContentId', String(data.targetContentId));
  if (data.notificationId) params.set('notifId', String(data.notificationId));

  const fallbackUrl = data.url && data.url !== '/' ? data.url : '/?' + params.toString();

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        const origin = self.location.origin;

        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          if (client.url && client.url.indexOf(origin) === 0 && 'focus' in client) {
            return client.focus().then(function (focusedClient) {
              if (focusedClient) {
                focusedClient.postMessage({
                  type: 'OPEN_NOTIFICATION',
                  notificationId: data.notificationId || '',
                  targetContentId: data.targetContentId || '',
                  clientId: data.clientId || '',
                  url: fallbackUrl
                });
              }
              return focusedClient;
            });
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(fallbackUrl);
        }
      })
  );
});
