// Shared page-title state: views can override the route-derived title
// (e.g. "Discussion avec @biston"), PageTitleManager combines it with
// the unread-messages count for the browser tab.
let current = "Colibri";
const listeners = new Set();

export const setPageTitle = (name) => {
  current = name || "Colibri";
  listeners.forEach((l) => l(current));
};

export const getPageTitle = () => current;

export const subscribePageTitle = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
