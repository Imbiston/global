import { CssBaseline } from "@mui/material";
import { ThemeProvider } from "@mui/material/styles";

import {
  BrowserRouter,
  Route,
  Routes,
} from "react-router-dom";
import { Suspense, lazy, useEffect } from "react";
import theme from "./theme";

import ExploreView from "./components/views/ExploreView";
import PrivateRoute from "./components/PrivateRoute";
import Loading from "./components/Loading";
import CookieConsent from "./components/CookieConsent";
import PageTitleManager from "./components/PageTitleManager";
import { restoreSession, isLoggedIn } from "./helpers/authHelper";
import { flushPendingLikes } from "./api/posts";
import { checkCertificationHealth } from "./api/users";

const PostView = lazy(() => import("./components/views/PostView"));
const CreatePostView = lazy(
  () => import("./components/views/CreatePostView")
);
const ProfileView = lazy(() => import("./components/views/ProfileView"));
const LoginView = lazy(() => import("./components/views/LoginView"));
const SignupView = lazy(() => import("./components/views/SignupView"));
const SearchView = lazy(() => import("./components/views/SearchView"));
const MessengerView = lazy(
  () => import("./components/views/MessengerView")
);
const LegalView = lazy(() => import("./components/views/LegalView"));
const ColibriPlusView = lazy(
  () => import("./components/views/ColibriPlusView")
);
const ImageView = lazy(() => import("./components/views/ImageView"));

function App() {
  useEffect(() => {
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

  return (
    <ThemeProvider theme={theme}>
      <BrowserRouter>
        <CssBaseline />
        <PageTitleManager />
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<ExploreView />} />
            <Route path="/posts/:id" element={<PostView />} />
            <Route path="/img/:id" element={<ImageView />} />
            <Route
              path="/posts/create"
              element={
                <PrivateRoute>
                  <CreatePostView />
                </PrivateRoute>
              }
            />
            <Route
              path="/messenger"
              element={
                <PrivateRoute>
                  <MessengerView />
                </PrivateRoute>
              }
            />
            <Route path="/search" element={<SearchView />} />
            <Route path="/users/:id" element={<ProfileView />} />
            <Route path="/login" element={<LoginView />} />
            <Route path="/signup" element={<SignupView />} />
            <Route path="/colibri-plus" element={<ColibriPlusView />} />
            <Route path="/privacy" element={<LegalView page="privacy" />} />
            <Route path="/terms" element={<LegalView page="terms" />} />
            <Route path="/cookies" element={<LegalView page="cookies" />} />
          </Routes>
        </Suspense>
        <CookieConsent />
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
