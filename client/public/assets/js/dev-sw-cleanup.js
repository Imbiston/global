// Removes service workers left over from old builds, so a reload never serves
// stale assets (fonts, JS chunks...). The Firebase messaging worker used for
// push notifications is kept. On local hosts the caches are cleared too.
(function () {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  var host = window.location.hostname;
  var isLocal = host === "localhost" || host === "127.0.0.1";

  navigator.serviceWorker
    .getRegistrations()
    .then(function (registrations) {
      registrations.forEach(function (registration) {
        var worker =
          registration.active ||
          registration.waiting ||
          registration.installing;
        var url = (worker && worker.scriptURL) || "";
        if (isLocal || url.indexOf("firebase-messaging-sw") === -1) {
          registration.unregister();
        }
      });
    })
    .catch(function () {});

  if (isLocal && window.caches && caches.keys) {
    caches
      .keys()
      .then(function (keys) {
        keys.forEach(function (key) {
          caches.delete(key);
        });
      })
      .catch(function () {});
  }
})();
