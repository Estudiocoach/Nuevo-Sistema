/* Cleanup script to unregister any legacy Workbox /sw.js from prior deploys */
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            return caches.delete(key);
          })
        );
      })
      .catch(function () {})
      .then(function () {
        return self.registration.unregister();
      })
      .catch(function () {})
  );
});
