import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Container,
  Divider,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import {
  ShieldWarning,
  MagnifyingGlass,
  UserCircle,
  Prohibit,
  SealCheck,
  Trash,
} from "@phosphor-icons/react";
import Moment from "react-moment";
import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { push, ref } from "firebase/database";
import {
  deletePost,
  dismissAllReportsForPost,
  dismissReport,
  dismissUserReport,
  getAllPosts,
  getPost,
  getReports,
  getUserReports,
  setReportStatus,
} from "../../api/posts";
import {
  getCertificationRequestsList,
  getUser,
  revokeCertification,
  setCertificationDirect,
  setUserBan,
  setUserSuspension,
  warnUser,
  setUserRestriction,
} from "../../api/users";
import { isLoggedIn, isStaff } from "../../helpers/authHelper";
import { useI18n } from "../../helpers/i18n";
import { db } from "../../firebase";
import GridLayout from "../GridLayout";
import Navbar from "../Navbar";
import PostCard from "../PostCard";
import Sidebar from "../Sidebar";
import UserAvatar, { invalidateAvatarCache } from "../UserAvatar";
import CertRequestCard from "../CertRequestCard";
import ModerationAppeals from "../ModerationAppeals";
import ModerationAuditLog from "../ModerationAuditLog";
import ModerationSpam from "../ModerationSpam";
import ModerationSupport from "../ModerationSupport";
import { withModFallback } from "../moderationI18n";

const CATEGORIES = [
  { key: "reports", labelKey: "mod.tab.reports" },
  { key: "posts", labelKey: "mod.tab.posts" },
  { key: "users", labelKey: "mod.tab.users" },
  { key: "certs", labelKey: "mod.tab.certs" },
  { key: "appeals", labelKey: "mod.tab.appeals" },
  { key: "support", labelKey: "mod.tab.support" },
  { key: "audit", labelKey: "mod.tab.audit" },
];

const oldestReportAt = (reports) =>
  (reports || []).reduce(
    (min, r) => Math.min(min, r.createdAt || Number.MAX_SAFE_INTEGER),
    Number.MAX_SAFE_INTEGER
  );

const matchesReportFilter = (item, needle) => {
  if (!needle) return true;
  const hay = [];
  if (item.kind === "post") {
    hay.push(item.row.postId);
    if (item.row.post) {
      hay.push(item.row.post.content || "");
      hay.push((item.row.post.poster && item.row.post.poster.username) || "");
      hay.push(item.row.post.posterId || "");
    }
  } else {
    hay.push(item.row.targetUid);
  }
  (item.reports || []).forEach((r) => {
    hay.push(
      r.reason || "",
      r.reporter || "",
      r.targetUsername || "",
      r.uid || ""
    );
  });
  return hay.join(" ").toLowerCase().includes(needle);
};

const ModerationView = () => {
  const navigate = useNavigate();
  const user = isLoggedIn();
  const { t, lang } = useI18n();
  const mt = (key, vars) => withModFallback(t, lang, key, vars);

  const [allowed, setAllowed] = useState(null);
  const [tab, setTab] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");

  // Reports
  const [reportRows, setReportRows] = useState([]);
  const [userReportRows, setUserReportRows] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportKind, setReportKind] = useState("all");
  const [reportText, setReportText] = useState("");
  const [allPosts, setAllPosts] = useState([]);
  const [spamLoading, setSpamLoading] = useState(false);

  // Posts
  const [postQuery, setPostQuery] = useState("");
  const [postResult, setPostResult] = useState(null);

  // Users
  const [userQuery, setUserQuery] = useState("");
  const [userResult, setUserResult] = useState(null);

  // Certifications
  const [certRows, setCertRows] = useState([]);
  const [certLoading, setCertLoading] = useState(false);

  // Audit log (reloads when an action is logged)
  const [auditRefresh, setAuditRefresh] = useState(0);

  const category = CATEGORIES[tab] && CATEGORIES[tab].key;

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      if (!user) {
        navigate("/login");
        return;
      }
      const staffOk = !!user.isAdmin || (await isStaff(user.userId));
      if (cancelled) return;
      setAllowed(staffOk);
    };
    check();
    return () => {
      cancelled = true;
    };
  }, [user && user.userId]);

  const loadReports = async () => {
    if (!user) return;
    setReportsLoading(true);
    setSpamLoading(true);
    setError("");
    const [postRes, userRes, postsRes] = await Promise.all([
      getReports(user),
      getUserReports(user),
      getAllPosts().catch(() => []),
    ]);
    if (postRes.error) setError(postRes.error);
    else setReportRows(postRes.data || []);
    if (!userRes.error) setUserReportRows(userRes.data || []);
    setAllPosts(postsRes || []);
    setSpamLoading(false);
    setReportsLoading(false);
  };

  const loadCertifications = async () => {
    if (!user) return;
    setCertLoading(true);
    setError("");
    const res = await getCertificationRequestsList(user);
    if (res.error) setError(res.error);
    else setCertRows(res.data || []);
    setCertLoading(false);
  };

  useEffect(() => {
    if (allowed !== true) return;
    if (category === "reports") loadReports();
    if (category === "certs") loadCertifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, category]);

  const flash = (text) => {
    setNotice(text);
    setTimeout(() => setNotice(""), 2500);
  };

  // Every staff action is appended to postit/auditLog. Best effort: a
  // logging failure must never block the moderation action itself.
  const logStaffAction = async ({ action, targetUid, detail }) => {
    if (!user || !user.userId) return;
    try {
      await push(ref(db, "postit/auditLog"), {
        actorUid: user.userId,
        actorPseudo: user.username || "",
        action: String(action || "").slice(0, 64),
        targetUid: String(targetUid || "").slice(0, 128),
        detail: String(detail || "").slice(0, 500),
        at: Date.now(),
      });
      setAuditRefresh((n) => n + 1);
    } catch (e) {
      // ignored: the action already succeeded
    }
  };

  const handleDismissOne = async (postId, uid) => {
    setBusy(`${postId}:${uid}`);
    const res = await dismissReport(postId, uid, user);
    setBusy("");
    if (res.error) setError(res.error);
    else await loadReports();
  };

  const handleDismissAll = async (postId) => {
    setBusy(postId);
    const res = await dismissAllReportsForPost(postId, user);
    setBusy("");
    if (res.error) setError(res.error);
    else {
      await logStaffAction({ action: "dismiss_all_reports", targetUid: "", detail: postId });
      await loadReports();
    }
  };

  const handleDeletePost = async (postId, targetUid = "") => {
    if (!window.confirm(mt("mod.post.deleteConfirm"))) return;
    setBusy(postId);
    const res = await deletePost(postId, user);
    setBusy("");
    if (res.error) {
      setError(res.error);
      return;
    }
    flash(mt("mod.post.deleted"));
    await logStaffAction({
      action: "delete_post",
      targetUid: targetUid || "",
      detail: postId,
    });
    if (postResult && postResult._id === postId) setPostResult(null);
    await loadReports();
  };

  const handlePostSearch = async () => {
    const id = postQuery.trim().replace(/^.*\/p\//, "");
    if (!id) return;
    setBusy("post-search");
    setError("");
    const res = await getPost(id);
    setBusy("");
    if (res && res.error) {
      setError(res.error);
      setPostResult(null);
    } else {
      setPostResult(res && !res._id ? { _id: id, ...res } : res);
    }
  };

  const handleUserSearch = async () => {
    const handle = userQuery.trim().replace(/^@/, "");
    if (!handle) return;
    setBusy("user-search");
    setError("");
    const res = await getUser({ id: handle });
    setBusy("");
    if (res.error) {
      setError(res.error);
      setUserResult(null);
    } else {
      setUserResult(res.user);
    }
  };

  const refreshUser = async () => {
    if (!userResult) return;
    const res = await getUser({ id: userResult.username });
    if (!res.error) setUserResult(res.user);
  };

  const handleSuspension = async (suspended) => {
    if (!userResult) return;
    const reason = suspended
      ? window.prompt(mt("mod.user.suspendReasonPrompt"), "") || ""
      : "";
    setBusy("user-action");
    const res = await setUserSuspension(
      user,
      userResult._id,
      suspended,
      reason
    );
    setBusy("");
    if (res.error) setError(res.error);
    else {
      flash(suspended ? mt("mod.user.suspended") : mt("mod.user.unsuspended"));
      await logStaffAction({
        action: suspended ? "suspend" : "unsuspend",
        targetUid: userResult._id,
        detail: reason,
      });
      invalidateAvatarCache(userResult.username);
      await refreshUser();
    }
  };

  const handleBan = async (banned) => {
    if (!userResult) return;
    if (
      banned &&
      !window.confirm(
        mt("mod.user.banConfirm")
      )
    ) {
      return;
    }
    const reason = banned
      ? window.prompt(mt("mod.user.banReasonPrompt"), "") || ""
      : "";
    setBusy("user-action");
    const res = await setUserBan(user, userResult._id, banned, reason);
    setBusy("");
    if (res.error) setError(res.error);
    else {
      flash(banned ? mt("mod.user.banned") : mt("mod.user.unbanned"));
      await logStaffAction({
        action: banned ? "ban" : "unban",
        targetUid: userResult._id,
        detail: reason,
      });
      invalidateAvatarCache(userResult.username);
      await refreshUser();
    }
  };

  const handleRestrict = async () => {
    if (!userResult) return;
    const hoursRaw = window.prompt(mt("mod.user.restrictPrompt"), "24");
    if (hoursRaw === null) return;
    const hours = Number(hoursRaw);
    if (!Number.isFinite(hours) || hours <= 0) { setError(mt("mod.user.restrictInvalid")); return; }
    const reason = window.prompt(mt("mod.user.restrictReasonPrompt"), "") || "";
    const until = Date.now() + Math.round(hours * 60 * 60 * 1000);
    setBusy("user-action");
    const res = await setUserRestriction(user, userResult._id, until, reason);
    setBusy("");
    if (res.error) setError(res.error);
    else {
      flash(mt("mod.user.restricted"));
      await logStaffAction({ action: "restrict", targetUid: userResult._id, detail: hours+"h "+reason });
      await refreshUser();
    }
  };

  const handleWarn = async () => {
    if (!userResult) return;
    const reason = window.prompt(mt("mod.user.warnReasonPrompt"), "") || "";
    if (reason === null) return;
    setBusy("user-action");
    const res = await warnUser(user, userResult._id, reason);
    setBusy("");
    if (res.error) setError(res.error);
    else {
      flash(mt("mod.user.warned"));
      await logStaffAction({
        action: "warn",
        targetUid: userResult._id,
        detail: reason,
      });
    }
  };

  const handleRevokeCert = async () => {
    if (!userResult) return;
    if (!window.confirm(mt("mod.user.revokeCertConfirm"))) return;
    setBusy("user-action");
    const res = await revokeCertification(user, userResult._id);
    setBusy("");
    if (res.error) setError(res.error);
    else {
      flash(mt("mod.user.certRevoked"));
      await logStaffAction({
        action: "revoke_cert",
        targetUid: userResult._id,
        detail: "",
      });
      await refreshUser();
    }
  };

  const handleGrantCert = async (tier) => {
    if (!userResult) return;
    const label =
      tier === "gold" ? mt("mod.user.tierBusiness") : mt("mod.user.tierPlus");
    if (!window.confirm(mt("mod.user.grantCertConfirm", { label }))) return;
    setBusy("user-action");
    const res = await setCertificationDirect(user, userResult._id, tier);
    setBusy("");
    if (res.error) setError(res.error);
    else {
      flash(mt("mod.user.certGranted", { label }));
      await logStaffAction({
        action: "grant_cert",
        targetUid: userResult._id,
        detail: tier,
      });
      await refreshUser();
    }
  };

  // Unified report queue: post and user reports together, filtered by kind
  // and free text, then sorted by number of reports on the same target
  // (descending) and oldest report first.
  const reportQueue = useMemo(() => {
    const items = [];
    if (reportKind !== "user") {
      reportRows.forEach((row) =>
        items.push({
          kind: "post",
          key: "post-" + row.postId,
          reports: row.reports || [],
          oldest: oldestReportAt(row.reports),
          row,
        })
      );
    }
    if (reportKind !== "post") {
      userReportRows.forEach((row) =>
        items.push({
          kind: "user",
          key: "user-" + row.targetUid,
          reports: row.reports || [],
          oldest: oldestReportAt(row.reports),
          row,
        })
      );
    }
    const needle = reportText.trim().toLowerCase();
    return items
      .filter((item) => matchesReportFilter(item, needle))
      .sort(
        (a, b) =>
          b.reports.length - a.reports.length || a.oldest - b.oldest
      );
  }, [reportKind, reportText, reportRows, userReportRows]);

  const priorityChip = (count) => (
    <Chip
      size="small"
      color={count >= 3 ? "error" : count >= 2 ? "warning" : "default"}
      label={mt("mod.priority", { count })}
    />
  );

  const renderUserReportCard = (row) => (
    <Card key={"user-" + row.targetUid} sx={{ p: 2 }}>
      <Stack spacing={1.5}>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          flexWrap="wrap"
          gap={1}
        >
          <Stack direction="row" spacing={1} alignItems="center">
            <UserCircle size={20} />
            <Typography variant="subtitle2" color="text.secondary">
              {mt("mod.report.userTarget", { uid: row.targetUid })}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} alignItems="center">
            {priorityChip((row.reports || []).length)}
            <Button
              size="small"
              component={Link}
              to={`/@${
                (row.reports[0] && row.reports[0].targetUsername) ||
                row.targetUid
              }`}
            >
              {mt("mod.report.openProfile")}
            </Button>
            <Button
              size="small"
              variant="contained"
              color="warning"
              onClick={async () => {
                setBusy(row.targetUid);
                const res = await setUserSuspension(
                  user,
                  row.targetUid,
                  true,
                  "Signalements répétés"
                );
                setBusy("");
                if (res.error) setError(res.error);
                else {
                  flash(mt("mod.user.suspended"));
                  await logStaffAction({
                    action: "suspend",
                    targetUid: row.targetUid,
                    detail: "Signalements répétés",
                  });
                }
              }}
              disabled={busy === row.targetUid}
            >
              {mt("mod.user.suspend")}
            </Button>
          </Stack>
        </Stack>
        {row.reports.map((r) => (
          <Card key={r.uid} variant="outlined" sx={{ p: 1.5 }}>
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="flex-start"
              gap={1}
            >
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {r.reporter || mt("mod.report.unknownUser")}{" "}
                  <Typography
                    component="span"
                    variant="caption"
                    color="text.secondary"
                  >
                    · <Moment fromNow>{r.createdAt}</Moment>
                  </Typography>
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.5 }}
                >
                  {mt("mod.report.reason", {
                    reason: r.reason || mt("mod.report.noReason"),
                  })}
                </Typography>
              </Box>
              <Button
                size="small"
                onClick={async () => {
                  const res = await dismissUserReport(
                    row.targetUid,
                    r.uid,
                    user
                  );
                  if (res.error) setError(res.error);
                  else await loadReports();
                }}
              >
                {mt("mod.report.ignore")}
              </Button>
            </Stack>
          </Card>
        ))}
      </Stack>
    </Card>
  );

  const renderPostReportCard = (row) => (
    <Card key={row.postId} sx={{ p: 2 }}>
      <Stack spacing={1.5}>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          flexWrap="wrap"
          gap={1}
        >
          <Typography variant="subtitle2" color="text.secondary">
            {mt("mod.report.postId", { id: row.postId })} ·{" "}
            {mt("mod.reports.count", { count: row.reports.length })}
          </Typography>
          <Stack direction="row" spacing={1} alignItems="center">
            {priorityChip((row.reports || []).length)}
            <Button
              size="small"
              variant="outlined"
              disabled={busy === row.postId}
              onClick={() => handleDismissAll(row.postId)}
            >
              {mt("mod.report.ignoreAll")}
            </Button>
            <Button
              size="small"
              color="error"
              variant="contained"
              disabled={busy === row.postId}
              onClick={() =>
                handleDeletePost(
                  row.postId,
                  (row.post && row.post.posterId) || ""
                )
              }
            >
              {mt("mod.report.deletePost")}
            </Button>
          </Stack>
        </Stack>
        {row.post ? (
          <>
            <PostCard preview="primary" post={row.post} />
            <Button
              size="small"
              component={Link}
              to={`/p/${row.postId}`}
              sx={{ alignSelf: "flex-start" }}
            >
              {mt("mod.report.openPost")}
            </Button>
          </>
        ) : (
          <Alert severity="warning">
            {mt("mod.report.postDeletedHint")}
          </Alert>
        )}
        <Divider />
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {mt("mod.report.reportsTitle")}
        </Typography>
        {row.reports.map((r) => (
          <Card key={r.uid} variant="outlined" sx={{ p: 1.5 }}>
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="flex-start"
              gap={1}
            >
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {r.reporter || mt("mod.report.unknownUser")}{" "}
                  <Typography
                    component="span"
                    variant="caption"
                    color="text.secondary"
                  >
                    · <Moment fromNow>{r.createdAt}</Moment>
                  </Typography>
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.5 }}
                >
                  {mt("mod.report.reason", {
                    reason: r.reason || mt("mod.report.noReason"),
                  })}
                </Typography>
              </Box>
              <Button
                size="small"
                disabled={busy === `${row.postId}:${r.uid}`}
                onClick={() => handleDismissOne(row.postId, r.uid)}
              >
                {mt("mod.report.ignore")}
              </Button>
            </Stack>
          </Card>
        ))}
      </Stack>
    </Card>
  );

  if (allowed === false) {
    return (
      <Container>
        <Navbar />
        <Alert severity="error">{mt("mod.accessDenied")}</Alert>
      </Container>
    );
  }

  return (
    <Container component="main">
      <Navbar />
      <GridLayout
        left={
          <Stack spacing={2}>
            <Card sx={{ p: 2 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <ShieldWarning size={26} weight="fill" />
                <Typography variant="h6" sx={{ fontWeight: 800 }}>
                  {mt("mod.title")}
                </Typography>
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                {mt("mod.subtitle")}
              </Typography>
              <Tabs
                value={tab}
                onChange={(e, value) => setTab(value)}
                variant="scrollable"
                scrollButtons="auto"
                allowScrollButtonsMobile
                sx={{ mt: 1.5, minHeight: 38 }}
              >
                {CATEGORIES.map((cat) => (
                  <Tab
                    key={cat.key}
                    label={mt(cat.labelKey)}
                  />
                ))}
              </Tabs>
            </Card>

            {error && (
              <Alert severity="error" onClose={() => setError("")}>
                {error}
              </Alert>
            )}
            {notice && <Alert severity="success">{notice}</Alert>}

            {/* ----------------------------- Signalements */}
            {category === "reports" && (
              <>
                {reportsLoading ? (
                  <Card sx={{ p: 3 }}>
                    <Typography color="text.secondary">
                      {mt("mod.loading")}
                    </Typography>
                  </Card>
                ) : (
                  <>
                    <Card sx={{ p: 2 }}>
                      <Stack spacing={1.5}>
                        <TextField
                          fullWidth
                          size="small"
                          placeholder={mt("mod.filter.placeholder")}
                          value={reportText}
                          onChange={(e) => setReportText(e.target.value)}
                        />
                        <Stack
                          direction="row"
                          spacing={1}
                          flexWrap="wrap"
                          
                        >
                          {[
                            ["all", "mod.filter.all"],
                            ["post", "mod.filter.posts"],
                            ["user", "mod.filter.users"],
                          ].map(([key, labelKey]) => (
                            <Chip
                              key={key}
                              clickable
                              label={mt(labelKey)}
                              color={reportKind === key ? "primary" : "default"}
                              variant={
                                reportKind === key ? "filled" : "outlined"
                              }
                              onClick={() => setReportKind(key)}
                            />
                          ))}
                        </Stack>
                      </Stack>
                    </Card>

                    <ModerationSpam
                      posts={allPosts}
                      userReportRows={userReportRows}
                      loading={spamLoading}
                    />

                    {reportRows.length === 0 &&
                      userReportRows.length === 0 && (
                        <Card sx={{ p: 3 }}>
                          <Typography color="text.secondary">
                            {mt("mod.report.empty")}
                          </Typography>
                        </Card>
                      )}

                    {reportRows.length + userReportRows.length > 0 &&
                      reportQueue.length === 0 && (
                        <Card sx={{ p: 3 }}>
                          <Typography color="text.secondary">
                            {mt("mod.filter.empty")}
                          </Typography>
                        </Card>
                      )}

                    {reportQueue.map((item) =>
                      item.kind === "user"
                        ? renderUserReportCard(item.row)
                        : renderPostReportCard(item.row)
                    )}
                  </>
                )}
              </>
            )}

            {/* ----------------------------- Posts */}
            {category === "posts" && (
              <Card sx={{ p: 2 }}>
                <Stack spacing={1.5}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {mt("mod.posts.searchTitle")}
                  </Typography>
                  <Stack direction="row" spacing={1}>
                    <TextField
                      fullWidth
                      size="small"
                      placeholder={mt("mod.posts.searchPlaceholder")}
                      value={postQuery}
                      onChange={(e) => setPostQuery(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handlePostSearch()}
                    />
                    <Button
                      variant="contained"
                      onClick={handlePostSearch}
                      disabled={busy === "post-search"}
                      startIcon={<MagnifyingGlass size={18} />}
                    >
                      {mt("mod.search")}
                    </Button>
                  </Stack>
                  {postResult && (
                    <>
                      <Divider />
                      <PostCard preview="primary" post={postResult} />
                      <Stack direction="row" spacing={1}>
                        <Button
                          size="small"
                          component={Link}
                          to={`/p/${postResult._id}`}
                        >
                          {mt("mod.posts.open")}
                        </Button>
                        <Button
                          size="small"
                          color="error"
                          variant="contained"
                          startIcon={<Trash size={16} />}
                          disabled={busy === postResult._id}
                          onClick={() =>
                            handleDeletePost(
                              postResult._id,
                              postResult.posterId || ""
                            )
                          }
                        >
                          {mt("mod.delete")}
                        </Button>
                      </Stack>
                    </>
                  )}
                </Stack>
              </Card>
            )}

            {/* ----------------------------- Utilisateurs */}
            {category === "users" && (
              <Card sx={{ p: 2 }}>
                <Stack spacing={1.5}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {mt("mod.users.searchTitle")}
                  </Typography>
                  <Stack direction="row" spacing={1}>
                    <TextField
                      fullWidth
                      size="small"
                      placeholder="@pseudo"
                      value={userQuery}
                      onChange={(e) => setUserQuery(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleUserSearch()}
                    />
                    <Button
                      variant="contained"
                      onClick={handleUserSearch}
                      disabled={busy === "user-search"}
                      startIcon={<MagnifyingGlass size={18} />}
                    >
                      {mt("mod.search")}
                    </Button>
                  </Stack>

                  {userResult && (
                    <>
                      <Divider />
                      <Stack
                        direction="row"
                        spacing={1.5}
                        alignItems="center"
                        flexWrap="wrap"
                      >
                        <UserAvatar
                          username={userResult.username}
                          width={48}
                          height={48}
                        />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 700 }}>
                            {userResult.username}{" "}
                            {userResult.suspended && (
                              <Chip
                                size="small"
                                color="warning"
                                label={mt("mod.user.suspendedChip")}
                              />
                            )}{" "}
                            {userResult.banned && (
                              <Chip
                                size="small"
                                color="error"
                                label={mt("mod.user.bannedChip")}
                              />
                            )}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            @{userResult.username} · {userResult._id}
                          </Typography>
                        </Box>
                        <Button
                          size="small"
                          component={Link}
                          to={`/@${userResult.username}`}
                          sx={{ ml: "auto" }}
                        >
                          {mt("mod.report.openProfile")}
                        </Button>
                      </Stack>

                      {(userResult.suspendedReason || userResult.bannedReason) && (
                        <Alert severity="info">
                          {userResult.suspendedReason && (
                            <div>
                              {mt("mod.user.suspendedReason", {
                                reason: userResult.suspendedReason,
                              })}
                            </div>
                          )}
                          {userResult.bannedReason && (
                            <div>
                              {mt("mod.user.bannedReason", {
                                reason: userResult.bannedReason,
                              })}
                            </div>
                          )}
                        </Alert>
                      )}

                      <Stack direction="row" spacing={1} flexWrap="wrap" >
                        <Button
                          size="small"
                          variant={userResult.suspended ? "outlined" : "contained"}
                          color="warning"
                          startIcon={<Prohibit size={16} />}
                          disabled={busy === "user-action"}
                          onClick={() => handleSuspension(!userResult.suspended)}
                        >
                          {userResult.suspended
                            ? mt("mod.user.unsuspend")
                            : mt("mod.user.suspend")}
                        </Button>
                        <Button
                          size="small"
                          variant={userResult.banned ? "outlined" : "contained"}
                          color="error"
                          startIcon={<Prohibit size={16} />}
                          disabled={busy === "user-action"}
                          onClick={() => handleBan(!userResult.banned)}
                        >
                          {userResult.banned
                            ? mt("mod.user.unban")
                            : mt("mod.user.ban")}
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          color="info"
                          disabled={busy === "user-action"}
                          onClick={handleWarn}
                        >
                          {mt("mod.user.warn")}
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          disabled={busy === "user-action"}
                          onClick={handleRestrict}
                        >
                          {mt("mod.user.restrict")}
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<SealCheck size={16} />}
                          disabled={busy === "user-action"}
                          onClick={() => handleGrantCert("plus")}
                        >
                          {mt("mod.user.grantPlus")}
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<SealCheck size={16} />}
                          disabled={busy === "user-action"}
                          onClick={() => handleGrantCert("gold")}
                        >
                          {mt("mod.user.grantBusiness")}
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          startIcon={<Prohibit size={16} />}
                          disabled={busy === "user-action"}
                          onClick={handleRevokeCert}
                        >
                          {mt("mod.user.revokeBadge")}
                        </Button>
                      </Stack>

                      <Typography variant="caption" color="text.secondary">
                        {mt("mod.user.sanctionHelp")}
                      </Typography>
                    </>
                  )}
                </Stack>
              </Card>
            )}

            {/* ----------------------------- Certifications */}
            {category === "certs" && (
              <>
                {certLoading ? (
                  <Card sx={{ p: 3 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <CircularProgress size={18} />
                      <Typography color="text.secondary">
                      {mt("mod.loading")}
                    </Typography>
                    </Stack>
                  </Card>
                ) : certRows.length === 0 ? (
                  <Card sx={{ p: 3 }}>
                    <Typography color="text.secondary">
                      {mt("mod.cert.empty")}
                    </Typography>
                  </Card>
                ) : (
                  certRows.map((row) => (
                    <Card key={row.uid} sx={{ p: 2 }}>
                      <Stack spacing={1.5}>
                        <CertRequestCard certRequest={row} />
                        <Button
                          size="small"
                          component={Link}
                          to={`/@${row.pseudo || row.uid}`}
                          sx={{ alignSelf: "flex-start" }}
                        >
                          {mt("mod.report.openProfile")}
                        </Button>
                      </Stack>
                    </Card>
                  ))
                )}
              </>
            )}

            {/* ----------------------------- Appels */}
            {category === "appeals" && (
              <ModerationAppeals
                user={user}
                onNotice={flash}
                onError={setError}
                logAction={logStaffAction}
              />
            )}

            {/* ----------------------------- Support */}
            {category === "support" && (
              <ModerationSupport user={user} onNotice={flash} onError={setError} logAction={logStaffAction} />
            )}

            {/* ----------------------------- Journal d'audit */}
            {category === "audit" && (
              <ModerationAuditLog refreshKey={auditRefresh} />
            )}
          </Stack>
        }
        right={<Sidebar />}
      />
    </Container>
  );
};

export default ModerationView;
