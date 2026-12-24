import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
} from "firebase/messaging";
import { friendlyError } from "./errorMessages";
import {
  ref,
  remove,
  set,
  query,
  limitToLast,
  onChildAdded,
} from "firebase/database";
import { db } from "../firebase";

// Web push requires a VAPID key from Firebase Console > Cloud Messaging >
// Web Push certificates. It is a PUBLIC key, so it is safe to ship it as a
// fallback when the build environment does not define it.
const VAPID_KEY =
  process.env.REACT_APP_FCM_VAPID_KEY ||
  "BBG4S8EaulSDpKebamls_snuvaMX2tMVRQG9WrukM6y6QeQ05eL9VYlxrpqQJjPMA8jp0CV6sb0bl6kBY5tlEbs";
const TOKEN_KEY = "Global:pushToken";

export const isPushConfigured = () => Boolean(VAPID_KEY);

export const pushSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  typeof Notification !== "undefined";

export const isPushEnabled = () => {
  try {
    return Boolean(localStorage.getItem(TOKEN_KEY));
  } catch (e) {
    return false;
  }
};

const registerServiceWorker = () =>
  navigator.serviceWorker.register("/firebase-messaging-sw.js");

export const enablePush = async (uid) => {
  if (!uid) return { error: "You must be signed in." };
  if (!VAPID_KEY) {
    return { error: "Push notifications are not configured on this deployment." };
  }
  if (!pushSupported() || !(await isSupported())) {
    return { error: "Push notifications are not supported on this device." };
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        error:
          "Notifications were blocked. Allow them in your browser settings.",
      };
    }

    await registerServiceWorker();
    const registration = await navigator.serviceWorker.ready;
    const token = await getToken(getMessaging(), {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    if (!token) return { error: "Could not obtain a push token." };

    await set(ref(db, `postit/pushTokens/${uid}/${token}`), {
      at: Date.now(),
      ua: (navigator.userAgent || "").slice(0, 180),
    });
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch (e) {
      // Storage unavailable: the subscription still works for this session.
    }
    return { token };
  } catch (err) {
    return {
      error: friendlyError(err),
    };
  }
};

export const disablePush = async (uid) => {
  if (!uid) return;
  let token = null;
  try {
    token = localStorage.getItem(TOKEN_KEY);
  } catch (e) {
    token = null;
  }
  if (token) {
    await remove(ref(db, `postit/pushTokens/${uid}/${token}`)).catch(() => {});
  }
  try {
    await deleteToken(getMessaging());
  } catch (e) {
    // Messaging may not be initialised: the stored token is already gone.
  }
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch (e) {
    // Nothing else to clean.
  }
};

// Local notifications without a server: while a Global tab is open (even in
// the background), show a system notification for each new in-app
// notification. Cloud Functions would be needed to reach a closed app.
export const listenForLocalNotifications = (uid) => {
  if (!uid) return () => {};
  if (typeof Notification === "undefined" || Notification.permission !== "granted") {
    return () => {};
  }
  const q = query(
    ref(db, `postit/notifications/${uid}`),
    limitToLast(1)
  );
  let initial = true;
  const unsubscribe = onChildAdded(q, (snap) => {
    // The first event is the existing last notification, not a new one.
    if (initial) {
      initial = false;
      return;
    }
    const notif = snap.val() || {};
    if (notif.read === true) return;
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      return;
    }
    const url =
      notif.url ||
      (notif.postId
        ? `/p/${notif.postId}`
        : notif.actorPseudo
        ? `/@${notif.actorPseudo}`
        : "/notifications");
    const title = "Global";
    const body = notif.text || "Nouvelle notification";
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready
          .then((registration) =>
            registration.showNotification(title, {
              body,
              icon: "/assets/images/icon-192.png",
              badge: "/assets/images/icon-192.png",
              data: { url },
            })
          )
          .catch(() => {});
      } else {
        new Notification(title, { body, icon: "/assets/images/icon-192.png" });
      }
    } catch (e) {
      // Notification display is best effort.
    }
  });
  return () => unsubscribe();
};

// Shows a notification for messages received while the app is open.
export const listenForegroundPush = () => {
  let unsubscribe = () => {};
  if (!VAPID_KEY || !pushSupported()) return unsubscribe;

  isSupported().then((ok) => {
    if (!ok) return;
    try {
      unsubscribe = onMessage(getMessaging(), (payload) => {
        const notif = payload.notification || {};
        if (Notification.permission === "granted") {
          new Notification(notif.title || "Global", {
            body: notif.body || "",
            icon: "/assets/images/icon-192.png",
          });
        }
      });
    } catch (e) {
      // Messaging unavailable: keep the default no-op unsubscribe.
    }
  });

  return () => unsubscribe();
};
