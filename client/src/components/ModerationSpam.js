import {
  Card,
  Chip,
  CircularProgress,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import { WarningOctagon } from "@phosphor-icons/react";
import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useModT } from "./moderationI18n";

const MIN_DUPLICATE_LENGTH = 20;
const LINK_THRESHOLD = 5;
const REPORT_THRESHOLD = 3;
const MAX_ROWS = 10;

const normalizeContent = (value) =>
  String(value || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");

// Heuristic spam view: identical post content, accounts posting many links
// and accounts receiving many reports. Read-only, nothing is written.
const ModerationSpam = ({ posts = [], userReportRows = [], loading = false }) => {
  const mt = useModT();

  const analysis = useMemo(() => {
    const groups = new Map();
    const linksByAuthor = new Map();
    const pseudoByAuthor = new Map();

    (posts || []).forEach((post) => {
      const author = post.posterId || "unknown";
      if (!pseudoByAuthor.has(author)) {
        pseudoByAuthor.set(author, post.posterPseudo || author);
      }

      const content = String(post.content || "");
      const linkCount = (content.match(/https?:\/\//gi) || []).length;
      if (linkCount) {
        linksByAuthor.set(author, (linksByAuthor.get(author) || 0) + linkCount);
      }

      const normalized = normalizeContent(content);
      if (normalized.length >= MIN_DUPLICATE_LENGTH) {
        if (!groups.has(normalized)) groups.set(normalized, []);
        groups.get(normalized).push(post);
      }
    });

    const duplicates = [...groups.values()]
      .filter((group) => group.length > 1)
      .map((group) => ({
        count: group.length,
        author: group[0].posterPseudo || group[0].posterId || "unknown",
        excerpt: String(group[0].content || "").trim().slice(0, 160),
        postId: group[0].id,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, MAX_ROWS);

    const linkOffenders = [...linksByAuthor.entries()]
      .filter(([, count]) => count >= LINK_THRESHOLD)
      .map(([uid, count]) => ({
        uid,
        count,
        pseudo: pseudoByAuthor.get(uid) || uid,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, MAX_ROWS);

    const reportsByTarget = new Map();
    (userReportRows || []).forEach((row) => {
      reportsByTarget.set(
        row.targetUid,
        (row.reports || []).length
      );
    });
    const reportOffenders = [...reportsByTarget.entries()]
      .filter(([, count]) => count >= REPORT_THRESHOLD)
      .map(([uid, count]) => {
        const row = (userReportRows || []).find((r) => r.targetUid === uid);
        const first = row && row.reports && row.reports[0];
        return {
          uid,
          count,
          pseudo:
            (first && first.targetUsername) ||
            (row && row.reports && row.reports.length
              ? row.reports[0].targetUsername
              : null) ||
            uid,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, MAX_ROWS);

    return { duplicates, linkOffenders, reportOffenders };
  }, [posts, userReportRows]);

  const nothing =
    !loading &&
    analysis.duplicates.length === 0 &&
    analysis.linkOffenders.length === 0 &&
    analysis.reportOffenders.length === 0;

  return (
    <Card sx={{ p: 2 }}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        <WarningOctagon size={20} />
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {mt("mod.spam.title")}
        </Typography>
      </Stack>

      {loading ? (
        <Stack direction="row" spacing={1} alignItems="center">
          <CircularProgress size={16} />
          <Typography variant="body2" color="text.secondary">
            {mt("mod.spam.loading")}
          </Typography>
        </Stack>
      ) : nothing ? (
        <Typography variant="body2" color="text.secondary">
          {mt("mod.spam.empty")}
        </Typography>
      ) : (
        <Stack spacing={1.5}>
          {analysis.duplicates.length > 0 && (
            <Stack spacing={1}>
              {analysis.duplicates.map((group) => (
                <Stack
                  key={group.postId + group.excerpt}
                  spacing={0.5}
                  sx={{ p: 1, borderRadius: 1, bgcolor: "action.hover" }}
                >
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    flexWrap="wrap"
                  >
                    <Chip
                      size="small"
                      color="warning"
                      label={mt("mod.spam.duplicates", { count: group.count })}
                    />
                    <Typography variant="caption" color="text.secondary">
                      {mt("mod.spam.author", { username: group.author })}
                    </Typography>
                    <Link
                      to={`/p/${group.postId}`}
                      style={{ fontSize: 12, marginLeft: "auto" }}
                    >
                      {mt("mod.spam.openPost")}
                    </Link>
                  </Stack>
                  <Typography variant="body2" sx={{ wordBreak: "break-word" }}>
                    {group.excerpt || mt("mod.spam.excerptFallback")}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          )}

          {analysis.linkOffenders.length > 0 && (
            <>
              {analysis.duplicates.length > 0 && <Divider />}
              <Typography variant="caption" sx={{ fontWeight: 700 }}>
                {mt("mod.spam.linksTitle")}
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" >
                {analysis.linkOffenders.map((row) => (
                  <Chip
                    key={row.uid}
                    size="small"
                    color="error"
                    variant="outlined"
                    label={`@${row.pseudo} · ${mt("mod.spam.links", {
                      count: row.count,
                    })}`}
                  />
                ))}
              </Stack>
            </>
          )}

          {analysis.reportOffenders.length > 0 && (
            <>
              {(analysis.duplicates.length > 0 ||
                analysis.linkOffenders.length > 0) && <Divider />}
              <Typography variant="caption" sx={{ fontWeight: 700 }}>
                {mt("mod.spam.reportsTitle")}
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" >
                {analysis.reportOffenders.map((row) => (
                  <Chip
                    key={row.uid}
                    size="small"
                    color="error"
                    label={`@${row.pseudo} · ${mt("mod.spam.reports", {
                      count: row.count,
                    })}`}
                  />
                ))}
              </Stack>
            </>
          )}
        </Stack>
      )}
    </Card>
  );
};

export default ModerationSpam;
