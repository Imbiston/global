import { Alert, Button, Card, Container, Stack, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ref, get } from "firebase/database";
import { db } from "../../firebase";
import { useI18n } from "../../helpers/i18n";
import { translateError } from "../../helpers/errorMessages";
import { getAllPosts, postToJSON } from "../../api/posts";
import { getBlockedUids, getMutedUids } from "../../helpers/blocks";
import GridLayout from "../GridLayout";
import Navbar from "../Navbar";
import PostCard from "../PostCard";
import { PostCardSkeleton } from "../SkeletonLoader";
import Sidebar from "../Sidebar";

const TagView = () => {
  const { tag } = useParams();
  const { t } = useI18n();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      const tagLower = String(tag || "").toLowerCase().trim();
      try {
        const [blocked, muted] = await Promise.all([
          getBlockedUids().catch(() => new Set()),
          getMutedUids().catch(() => new Set()),
        ]);
        const isHidden = (post) => {
          const uid = post && (post.posterId || (post.poster && (post.poster.userId || post.poster._id)));
          return uid && (blocked.has(uid) || muted.has(uid));
        };
        const idxSnap = await get(ref(db, `postit/hashtags/${tagLower}/posts`));
        if (!cancelled && idxSnap.exists()) {
          const ids = Object.keys(idxSnap.val() || {});
          const results = await Promise.all(
            ids.map(async (id) => {
              try {
                const pSnap = await get(ref(db, `postit/posts/${id}`));
                return pSnap.exists() ? postToJSON(id, pSnap.val()) : null;
              } catch {
                return null;
              }
            })
          );
          const list = results.filter(Boolean).filter((p) => !isHidden(p)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          setPosts(list);
          setLoading(false);
          return;
        }
        // Fallback when the hashtag index has no entry: scan the posts the
        // viewer is allowed to read (private/blocked content is filtered by
        // the database rules before it reaches us).
        const all = await getAllPosts();
        if (cancelled) return;
        const list = [];
        all
          .sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0))
          .slice(0, 120)
          .forEach((val) => {
          const hashtagsArr = Array.isArray(val.hashtags) ? val.hashtags.map(h => String(h).toLowerCase()) : null;
          let found = false;
          if (hashtagsArr) {
            found = hashtagsArr.includes(tagLower);
          } else {
            const text = ((val.title || "") + " " + (val.content || "")).toLowerCase();
            const matches = text.match(/#[\p{L}\p{N}_]+/gu) || [];
            found = matches.some((m) => m.replace(/[.,!?;:)}\]]+$/g, "") === `#${tagLower}`);
          }
          if (found) list.push(postToJSON(val.id, val));
        });
        const filtered = list.filter((p) => !isHidden(p));
        filtered.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setPosts(filtered);
      } catch (e) {
        if (!cancelled) setError(translateError(t, e) || t("post.translateError"));
        setPosts([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [tag]);

  return (
    <Container component="main">
      <Navbar hideOnLg />
      <GridLayout
        left={
          <Stack spacing={2}>
            <Card sx={{ p: 3 }}>
              <Typography variant="h5" sx={{ fontWeight: 800 }}>
                #{tag}
              </Typography>
              <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                {loading ? t("tag.loading") : t("tag.postsFound", { count: posts.length })}
              </Typography>
            </Card>
            {error && <Alert severity="error">{error}</Alert>}
            {loading ? (
              <>
                <PostCardSkeleton />
                <PostCardSkeleton />
                <PostCardSkeleton />
              </>
            ) : posts.length === 0 ? (
              <Card sx={{ p: 3 }}>
                <Typography color="text.secondary">{t("tag.none")}</Typography>
                <Button component={Link} to="/search" sx={{ mt: 2, textTransform: "none" }} variant="outlined">
                  {t("tag.search")}
                </Button>
              </Card>
            ) : (
              posts.map((post) => <PostCard key={post._id} post={post} preview="primary" />)
            )}
          </Stack>
        }
        right={<Sidebar />}
      />
    </Container>
  );
};

export default TagView;
