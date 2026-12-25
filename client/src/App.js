import { CssBaseline } from "@mui/material";
import { ThemeProvider } from "@mui/material/styles";

import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useParams,
} from "react-router-dom";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { buildTheme } from "./theme";
import { ColorModeContext } from "./helpers/colorMode";
import { I18nProvider } from "./helpers/i18n";

import ExploreView from "./components/views/ExploreView";
import PrivateRoute from "./components/PrivateRoute";
import Loading from "./components/Loading";
import CookieConsent from "./components/CookieConsent";
import UpdateNotifier from "./components/UpdateNotifier";
import EmailVerificationGate, {
  VerifyEmailRedirect,
} from "./components/EmailVerificationGate";
import OnboardingDialog from "./components/OnboardingDialog";
import ExternalLinkGuard from "./components/ExternalLinkGuard";
import ErrorBoundary from "./components/ErrorBoundary";
import NotFound from "./components/views/NotFound";
import PageTitleManager from "./components/PageTitleManager";
import { restoreSession, isLoggedIn } from "./helpers/authHelper";
import { flushPendingLikes } from "./api/posts";
import { checkCertificationHealth } from "./api/users";
import {
  listenForegroundPush,
  listenForLocalNotifications,
} from "./helpers/push";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./firebase";
import KeyboardShortcuts from "./helpers/useKeyboardShortcuts";

const PostView = lazy(() => import("./components/views/PostView"));
const CreatePostView = lazy(
  () => import("./components/views/CreatePostView")
);
const ProfileView = lazy(() => import("./components/views/ProfileView"));
const LoginView = lazy(() => import("./components/views/LoginView"));
const SignupView = lazy(() => import("./components/views/SignupView"));
const SearchView = lazy(() => import("./components/views/SearchView"));
const NotificationsView = lazy(
  () => import("./components/views/NotificationsView")
);
const SavedView = lazy(() => import("./components/views/SavedView"));
const JoinView = lazy(() => import("./components/views/JoinView"));
const SettingsView = lazy(() => import("./components/views/SettingsView"));
const MessengerView = lazy(
  () => import("./components/views/MessengerView")
);
const LegalView = lazy(() => import("./components/views/LegalView"));
const TransparencyView = lazy(
  () => import("./components/views/TransparencyView")
);
const GlobalPlusView = lazy(
  () => import("./components/views/ColibriPlusView")
);
const TagView = lazy(() => import("./components/views/TagView"));
const ImageView = lazy(() => import("./components/views/ImageView"));
const EmbedView = lazy(() => import("./components/views/EmbedView"));
const FollowingView = lazy(() => import("./components/views/FollowingView"));
const ModerationView = lazy(() => import("./components/views/ModerationView"));
const SetupView = lazy(() => import("./components/views/SetupView"));
const SoonView = lazy(() => import("./components/views/SoonView"));
const WikiView = lazy(() => import("./components/views/WikiView"));
const HelpView = lazy(() => import("./components/views/HelpView"));
const ModerationRulesView = lazy(() => import("./components/views/ModerationRulesView"));
// Keeps old shared links working: /users/foo -> /@foo, /posts/1 -> /p/1 ...
const LegacyRedirect = ({ base }) => {
  const params = useParams();
  const value = Object.values(params)[0];
  if (!value) return <NotFound />;
  return <Navigate to={base + encodeURIComponent(value)} replace />;
};

function App() {
  // Embedded posts live in third-party iframes: they must render ONLY the
  // post (EmbedView), never the app's global dialogs, update notices,
  // shortcuts, session restore or service worker.
  const isEmbedRoute =
    typeof window !== "undefined" &&
    window.location.pathname.startsWith("/embed/");

  const [preference, setPreference] = useState(
    () => localStorage.getItem("Global:theme") || "dark"
  );
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia("(prefers-color-scheme: dark)").matches
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = (e) => setSystemDark(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const mode =
    preference === "system" ? (systemDark ? "dark" : "light") : preference;
  const activeTheme = useMemo(() => buildTheme(mode), [mode]);
  const colorMode = useMemo(
    () => ({
      preference,
      mode,
      setPreference: (next) => {
        localStorage.setItem("Global:theme", next);
        setPreference(next);
      },
    }),
    [preference, mode]
  );

  // Warm the heaviest route chunks once the browser is idle so navigation
  // (messages, profile, certification...) feels instant.
  useEffect(() => {
    if (isEmbedRoute) return undefined;
    const prefetch = () => {
      import("./components/views/MessengerView");
      import("./components/views/ProfileView");
      import("./components/views/ColibriPlusView");
    };
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 2000));
    const handle = idle(prefetch);
    return () => {
      if (window.cancelIdleCallback && typeof handle === "number") {
        window.cancelIdleCallback(handle);
      }
    };
  }, []);

  // Foreground push messages; background ones are handled by the service
  // worker (public/firebase-messaging-sw.js).
  useEffect(() => (isEmbedRoute ? undefined : listenForegroundPush()), []);

  // Without Cloud Functions there is no server to send push to a closed app,
  // so show local notifications while a tab is open (even in background).
  useEffect(() => {
    if (isEmbedRoute) return undefined;
    let stopLocal = () => {};
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      stopLocal();
      stopLocal = user ? listenForLocalNotifications(user.uid) : () => {};
    });
    return () => {
      stopLocal();
      unsubscribe();
    };
  }, []);

  // Motion preference ("system" | "reduce" | "full"), applied via
  // html[data-motion] and the CSS in index.css.
  useEffect(() => {
    if (isEmbedRoute) return undefined;
    const apply = () => {
      let value = "system";
      try {
        value = localStorage.getItem("Global:motion") || "system";
      } catch (e) {
        value = "system";
      }
      document.documentElement.setAttribute("data-motion", value);
    };
    apply();
    window.addEventListener("Global:motion-changed", apply);
    return () => window.removeEventListener("Global:motion-changed", apply);
  }, []);

  // Register the service worker in production for offline support and
  // background push (it is a no-op in development).
  useEffect(() => {
    if (isEmbedRoute) return undefined;
    if (process.env.NODE_ENV !== "production") return undefined;
    if (!("serviceWorker" in navigator)) return undefined;
    navigator.serviceWorker
      .register("/firebase-messaging-sw.js")
      .catch(() => {});
    return undefined;
  }, []);

  useEffect(() => {
    if (isEmbedRoute) return undefined;
    restoreSession();

    // Replay like/unlike actions queued while offline: once at startup
    // (after the session restore delay), whenever the browser regains
    // connectivity, and periodically while the queue is non-empty.
    const flush = () => {
      const user = isLoggedIn();
      if (user) flushPendingLikes(user);
    };
    const startupTimer = setTimeout(flush, 4000);
    const interval = setInterval(flush, 60000);
    window.addEventListener("online", flush);

    // Certification retention: warns certified members who no longer
    // meet the requirements, then revokes the badge after the grace
    // period. Runs once shortly after load, then hourly.
    const health = () => {
      const user = isLoggedIn();
      if (user) checkCertificationHealth(user);
    };
    const healthTimer = setTimeout(health, 12000);
    const healthInterval = setInterval(health, 60 * 60 * 1000);

    return () => {
      clearTimeout(startupTimer);
      clearInterval(interval);
      clearTimeout(healthTimer);
      clearInterval(healthInterval);
      window.removeEventListener("online", flush);
    };
  }, []);

  if (isEmbedRoute) {
    return (
      <I18nProvider>
        <BrowserRouter
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <Suspense fallback={null}>
            <Routes>
              <Route path="/embed/p/:id" element={<EmbedView />} />
              <Route path="*" element={<EmbedView />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </I18nProvider>
    );
  }

  return (
    <I18nProvider>
    <ColorModeContext.Provider value={colorMode}>
    <ThemeProvider theme={activeTheme}>
      <BrowserRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <CssBaseline />
        <KeyboardShortcuts />
        <PageTitleManager />
        <ErrorBoundary>
          <Suspense fallback={<Loading minHeight="60vh" />}>
          <EmailVerificationGate>
          <Routes>
            <Route path="/" element={<ExploreView />} />

            {/* Canonical URLs */}
            <Route path="/@:username" element={<ProfileView />} />
            <Route path="/@:username/:tab" element={<ProfileView />} />
            <Route path="/:username/:tab" element={<ProfileView />} />
            <Route path="/p/:id" element={<PostView />} />
            <Route path="/embed/p/:id" element={<EmbedView />} />
            <Route path="/i/:id" element={<ImageView />} />
            <Route
              path="/verify-email"
              element={<VerifyEmailRedirect />}
            />
            <Route
              path="/create"
              element={
                <PrivateRoute>
                  <CreatePostView />
                </PrivateRoute>
              }
            />
            <Route
              path="/messages"
              element={
                <PrivateRoute>
                  <MessengerView />
                </PrivateRoute>
              }
            />
            <Route
              path="/messages/:username"
              element={
                <PrivateRoute>
                  <MessengerView />
                </PrivateRoute>
              }
            />
            <Route
              path="/saved"
              element={
                <PrivateRoute>
                  <SavedView />
                </PrivateRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <PrivateRoute>
                  <SettingsView />
                </PrivateRoute>
              }
            />
            <Route path="/moderation" element={<PrivateRoute><ModerationView /></PrivateRoute>} />
            <Route path="/setup" element={<PrivateRoute><SetupView /></PrivateRoute>} />
            {/* Preview of the setup steps without creating an account */}
            <Route path="/setup-demo" element={<SetupView demo />} />
            <Route
              path="/settings/:category"
              element={
                <PrivateRoute>
                  <SettingsView />
                </PrivateRoute>
              }
            />
            <Route path="/search" element={<SearchView />} />
            {/* Standalone waiting page, not linked from the app */}
            <Route path="/soon" element={<SoonView />} />
            <Route path="/wiki" element={<WikiView />} />
            <Route path="/wiki/:section" element={<WikiView />} />
            <Route path="/help" element={<HelpView />} />
            <Route path="/moderation-rules" element={<ModerationRulesView />} />
            <Route path="/join/:code" element={<JoinView />} />
            <Route
              path="/notifications"
              element={
                <PrivateRoute>
                  <NotificationsView />
                </PrivateRoute>
              }
            />
            <Route
              path="/following"
              element={
                <PrivateRoute>
                  <FollowingView />
                </PrivateRoute>
              }
            />
            <Route path="/login" element={<LoginView />} />
            <Route path="/signup" element={<SignupView />} />
            <Route path="/tag/:tag" element={<TagView />} />
            <Route path="/global-plus" element={<GlobalPlusView />} />
            <Route path="/privacy" element={<LegalView page="privacy" />} />
            <Route path="/terms" element={<LegalView page="terms" />} />
            <Route path="/cookies" element={<LegalView page="cookies" />} />
            <Route path="/legal" element={<LegalView page="legal" />} />
            <Route path="/transparency" element={<TransparencyView />} />

            {/* Legacy URLs kept working for old shared links */}
            <Route path="/users/:id" element={<LegacyRedirect base="/@" />} />
            <Route
              path="/posts/create"
              element={<Navigate to="/create" replace />}
            />
            <Route path="/posts/:id" element={<LegacyRedirect base="/p/" />} />
            <Route path="/img/:id" element={<LegacyRedirect base="/i/" />} />
            <Route
              path="/messenger"
              element={
                <PrivateRoute>
                  <MessengerView />
                </PrivateRoute>
              }
            />

            {/* Fallback: /username also opens a profile (the @ is optional) */}
            <Route path="/:username" element={<ProfileView />} />

            <Route path="*" element={<NotFound />} />
          </Routes>
          </EmailVerificationGate>
        </Suspense>
        </ErrorBoundary>
        <ExternalLinkGuard />
        <CookieConsent />
        <UpdateNotifier />
        <OnboardingDialog />
      </BrowserRouter>
    </ThemeProvider>
    </ColorModeContext.Provider>
    </I18nProvider>
  );
}

export default App;
