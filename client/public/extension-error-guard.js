// Ignore runtime errors that come from browser extensions (not from this app).
// Some injected content scripts throw on pages that expose message APIs and
// React's development error overlay then displays them as app errors.
(function () {
  function isExtensionError(text) {
    return /chrome-extension:\/\/|moz-extension:\/\/|extension:\/\//i.test(
      String(text || "")
    );
  }

  function isKnownExtensionNoise(text) {
    return /A listener indicated an asynchronous response by returning true, but the message channel closed before a response was received/i.test(
      String(text || "")
    );
  }

  function fromExtension(event) {
    if (isExtensionError(event.filename)) return true;
    const err = event.error || event.reason;
    const message = err && (err.message || err.stack) ? (err.message || err.stack) : event.message || event.reason;
    if (isKnownExtensionNoise(message)) return true;
    if (!err) return false;
    if (isExtensionError(err.stack) || isExtensionError(err.message)) return true;
    return false;
  }

  window.addEventListener(
    "error",
    function (event) {
      if (fromExtension(event)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );

  window.addEventListener(
    "unhandledrejection",
    function (event) {
      if (fromExtension(event)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
})();
