// Finds profiles similar to a given member: authors sharing the same topics
// (hashtags / interests), completed with the general recommendations.

import { getAllPosts } from "./posts";
import { getRecommendedUsers } from "./users";
import { fetchProfile } from "../helpers/authHelper";

const HASHTAG_RE = /#[\p{L}\p{N}_]+/gu;

const tagsOf = (text) =>
  (String(text || "").toLowerCase().match(HASHTAG_RE) || []).map((tag) =>
    tag.slice(1)
  );

export const getSimilarProfiles = async (uid, limit = 12) => {
  if (!uid) return [];

  const [profile, posts, recommended] = await Promise.all([
    fetchProfile(uid).catch(() => null),
    getAllPosts().catch(() => []),
    getRecommendedUsers({ size: 20 }).catch(() => []),
  ]);

  const myTopics = new Set(
    String((profile && profile.interests) || "")
      .split(",")
      .map((topic) => topic.trim().toLowerCase())
      .filter(Boolean)
  );
  posts
    .filter((post) => post.posterId === uid)
    .forEach((post) => tagsOf(post.content).forEach((tag) => myTopics.add(tag)));

  // Score the other authors by the topics they share with this member.
  const scores = new Map();
  posts.forEach((post) => {
    if (!post.posterId || post.posterId === uid) return;
    const shared = tagsOf(post.content).filter((tag) => myTopics.has(tag)).length;
    if (shared) {
      scores.set(post.posterId, (scores.get(post.posterId) || 0) + shared);
    }
  });

  const ordered = [];
  const seen = new Set([uid]);
  [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .forEach(([posterUid]) => {
      if (seen.has(posterUid)) return;
      seen.add(posterUid);
      ordered.push({ uid: posterUid, username: "" });
    });
  (recommended || []).forEach((person) => {
    const personUid = person._id || person.userId;
    if (!personUid || seen.has(personUid)) return;
    seen.add(personUid);
    ordered.push({ uid: personUid, username: person.username || "" });
  });

  const selected = ordered.slice(0, limit);
  // Resolve the pseudo and @wouaffId for every entry so the similar-profiles
  // band can show both to the right of the avatar.
  const resolved = await Promise.all(
    selected.map(async (entry) => {
      const p = await fetchProfile(entry.uid).catch(() => null);
      const pseudo = entry.username || (p && p.pseudo) || "";
      const wouaffId = (p && p.wouaffId) || "";
      return { ...entry, username: pseudo, wouaffId };
    })
  );
  return resolved.filter((entry) => entry.username);
};
