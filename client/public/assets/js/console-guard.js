// Production console hygiene: quiet the noisy console channels so casual
// inspection is less informative. Errors are kept. This is friction, not
// security: anyone can bypass it, so never rely on it to protect secrets.
(function () {
  if (typeof window === "undefined" || !window.console) return;
  var c = window.console;
  [
    "log",
    "info",
    "debug",
    "warn",
    "trace",
    "table",
    "group",
    "groupCollapsed",
    "groupEnd",
    "time",
    "timeEnd",
  ].forEach(function (key) {
    try {
      c[key] = function () {};
    } catch (e) {
      // ignore
    }
  });
})();
