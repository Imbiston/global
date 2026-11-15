import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import { isLoggedIn } from "../helpers/authHelper";
import {
  getPageTitle,
  setPageTitle,
  subscribePageTitle,
} from "../helpers/pageTitle";

const routeTitle = (pathname) => {
  if (pathname === "/") return "Colibri";
  if (pathname.startsWith("/posts/create")) return "New post";
  if (pathname.startsWith("/posts/")) return "Post";
  if (pathname.startsWith("/messenger")) return "Messages";
  if (pathname.startsWith("/search")) return "Search";
  if (pathname.startsWith("/users/")) return "Profile";
  if (pathname.startsWith("/colibri-plus")) return "Colibri Plus";
  if (pathname.startsWith("/login")) return "Log in";
  if (pathname.startsWith("/signup")) return "Sign up";
  if (pathname.startsWith("/privacy")) return "Privacy Policy";
  if (pathname.startsWith("/terms")) return "Terms of Service";
  if (pathname.startsWith("/cookies")) return "Cookies";
  return "Colibri";
};

// Keeps document.title = "(N) Page name" — N = unread messages count.
const PageTitleManager = () => {
  const location = useLocation();
  const [unread, setUnread] = useState(0);
  const [pageName, setPageName] = useState(() => getPageTitle());
  const [uid, setUid] = useState(() => {
    const u = isLoggedIn();
    return u && u.userId;
  });
  const hiddenRef = useRef(new Set());

  // Route change -> default page name (views may override via setPageTitle)
  useEffect(() => {
    setPageTitle(routeTitle(location.pathname));
  }, [location.pathname]);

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
        snap.forEach((child) => ids.add(child.key));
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
