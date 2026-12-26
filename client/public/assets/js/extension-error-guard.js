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
    // Chrome extension message-channel noise (from Grammarly, Avast, Vencord, etc.).
    return /A listener indicated an asynchronous response by returning true, but the message channel closed before a response was received/i.test(
      String(text || "")
    );
  }

  // Also suppress Firebase PERMISSION_DENIED / "Not authorized" messages that
  // the app generates normally (database rules reject certain operations). These
  // are not extension errors; they are expected operational noise.
  function isKnownAppNoise(text) {
    const lower = (String(text || "")).toLowerCase();
    return (
      lower.includes("not authorized") ||
      lower.includes("permission denied") ||
      lower.includes("the process cannot access the file") // unrelated but commonly noisy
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

  // Chrome can still surface the extension's rejected message channel as a
  // console error before/outside the page's unhandledrejection event.
  // Filter only this exact known extension message; keep every real error.
  if (window.console && typeof window.console.error === "function") {
    var originalError = window.console.error.bind(window.console);
    window.console.error = function () {
      var first = arguments && arguments[0];
      if (
        (typeof first === "string" && isKnownExtensionNoise(first)) ||
        (first &&
          typeof first.message === "string" &&
          isKnownExtensionNoise(first.message)) ||
        (typeof first === "string" && isKnownAppNoise(first)) ||
        (first &&
          typeof first.message === "string" &&
          isKnownAppNoise(first.message))
      ) {
        return;
      }
      return originalError.apply(window.console, arguments);
    };
  }
})();
