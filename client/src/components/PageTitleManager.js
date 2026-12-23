import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import {
  getPageTitle,
  setPageTitle,
  subscribePageTitle,
} from "../helpers/pageTitle";
import { applySeo } from "../helpers/seo";

// Plain helper (not a component): it receives the translator instead of
// calling the useI18n hook itself.
const routeTitle = (pathname, t) => {
  if (pathname === "/") return "Global";
  if (pathname.startsWith("/create") || pathname.startsWith("/posts/create"))
    return t("common.newPost");
  if (pathname.startsWith("/p/") || pathname.startsWith("/posts/"))
    return t("postView.pageTitle");
  if (pathname.startsWith("/messages") || pathname.startsWith("/messenger"))
    return t("nav.messages");
  if (pathname.startsWith("/search")) return t("nav.search");
  if (pathname.startsWith("/notifications")) return t("nav.notifications");
  if (pathname.startsWith("/saved")) return t("nav.saved");
  if (pathname.startsWith("/settings")) return t("nav.settings");
  if (pathname.startsWith("/@") || pathname.startsWith("/users/"))
    return t("nav.profile");
  if (pathname.startsWith("/colibri-plus")) return t("nav.plus");
  if (pathname.startsWith("/login")) return t("auth.login");
  if (pathname.startsWith("/signup")) return t("auth.signup");
  if (pathname.startsWith("/privacy")) return t("settings.legalPrivacy");
  if (pathname.startsWith("/terms")) return t("settings.legalTerms");
  if (pathname.startsWith("/cookies")) return t("footer.cookies");
  if (pathname.startsWith("/legal")) return t("settings.legalNotice");
  return "Global";
};

// Keeps document.title = "(N) Page name" — N = unread messages count.
const PageTitleManager = () => {
  const { t } = useI18n();
  const location = useLocation();
  const [unread, setUnread] = useState(0);
  const [pageName, setPageName] = useState(() => getPageTitle());
  const [uid, setUid] = useState(() => {
    const u = isLoggedIn();
    return u && u.userId;
  });
  const hiddenRef = useRef(new Set());

  // Route change -> default page name (views may override via setPageTitle)
  // and matching SEO metadata (canonical, description, Open Graph, robots).
  useEffect(() => {
    const title = routeTitle(location.pathname, t);
    setPageTitle(title);
    applySeo(t, location.pathname, title);
  }, [location.pathname, t]);

  useEffect(() => subscribePageTitle(setPageName), []);

  // Session restores asynchronously — poll until a user appears
  useEffect(() => {
    if (uid) return;
    const t = setInterval(() => {
      const u = isLoggedIn();
      if (u && u.userId) {
        setUid(u.userId);
        clearInterval(t);
      }
    }, 2000);
    return () => clearInterval(t);
  }, [uid]);

  // Unread messages (same logic as the Navbar badge: hidden chats excluded)
  useEffect(() => {
    if (!uid) {
      setUnread(0);
      return;
    }
    const unsubHidden = onValue(
      ref(db, `postit/hiddenChats/${uid}`),
      (snap) => {
        const ids = new Set();
        snap.forEach((child) => {
          ids.add(child.key);
        });
        hiddenRef.current = ids;
      }
    );
    const unsub = onValue(ref(db, `postit/userChats/${uid}`), (snap) => {
      let total = 0;
      snap.forEach((child) => {
        if (!hiddenRef.current.has(child.key)) {
          total += child.val().unread || 0;
        }
      });
      setUnread(total);
    });
    return () => {
      unsub();
      unsubHidden();
    };
  }, [uid]);

  useEffect(() => {
    document.title = unread > 0 ? `(${unread}) ${pageName}` : pageName;
  }, [unread, pageName]);

  return null;
};

export default PageTitleManager;
