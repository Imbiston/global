// Static-host SPA fallback: 404.html stores the requested path and sends the
// visitor to index.html, which restores the real URL here before React Router
// starts. Kept in its own file so index.html needs no inline script (CSP).
(function () {
  try {
    var path = sessionStorage.getItem("spa:redirect");
    if (path && path !== "/") {
      sessionStorage.removeItem("spa:redirect");
      history.replaceState(null, "", path);
    }
  } catch (e) {
    // Storage may be unavailable (private mode) - optional.
  }
})();
