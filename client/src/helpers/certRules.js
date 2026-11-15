import { ref, get } from "firebase/database";
import { db } from "../firebase";
import { fetchProfile, filter } from "./authHelper";
import { getAllPosts } from "../api/posts";

// --- Requirements ---------------------------------------------------------
// Conditions to obtain AND keep a certification badge. Deliberately
// moderate so badges are not lost too quickly.
export const MIN_ACCOUNT_AGE_DAYS = 7;
export const MIN_FOLLOWERS = 10;
export const MIN_POSTS = 5;
// Once the warning is sent, the member has this long to recover before
// the badge is revoked (checked on app load, client-side).
export const GRACE_PERIOD_MS = 7 * 24 * 60 * 60 * 1000;

const DAY = 24 * 60 * 60 * 1000;

// Gold = known IRL personality or certified organization. The chosen
// reason drives which proofs are required.
export const GOLD_REASONS = {
  public_figure: {
    label:
      "Well-known public figure (influencer, artist, media, athlete…)",
    hint: "Articles, interviews, verified social accounts proving your notability.",
    requireWebsite: false,
  },
  company: {
    label: "Official company or brand",
    hint: "Official website, pro pages, real products or services.",
    requireWebsite: true,
  },
  institution: {
    label: "Official institution or organization",
    hint: "Official website, articles of association, public presence.",
    requireWebsite: true,
  },
  public_official: {
    label: "Political figure or institutional public figure",
    hint: "Official website, institutional page, press articles.",
    requireWebsite: false,
  },
};

export const REASON_LABELS = Object.fromEntries(
  Object.entries(GOLD_REASONS).map(([k, v]) => [k, v.label])
);

// Snapshot of the eligibility stats at a point in time.
export const getEligibilityStats = async (uid) => {
  const [profile, followersSnap, allPosts] = await Promise.all([
    fetchProfile(uid),
    get(ref(db, `postit/followers/${uid}`)),
    getAllPosts(),
  ]);
  const createdAt = profile && profile.createdAt ? profile.createdAt : 0;
  const followers = followersSnap.exists() ? followersSnap.size : 0;
  const posts = allPosts.filter((p) => p.posterId === uid).length;
  return {
    accountAgeDays: createdAt
      ? Math.max(0, Math.floor((Date.now() - createdAt) / DAY))
      : 0,
    followers,
    posts,
  };
};

// Human-readable list of unmet requirements (empty = eligible).
export const missingRequirements = (stats) => {
  const missing = [];
  if (!stats || stats.accountAgeDays < MIN_ACCOUNT_AGE_DAYS) {
    missing.push(
      `account active for at least ${MIN_ACCOUNT_AGE_DAYS} days`
    );
  }
  if (!stats || stats.followers < MIN_FOLLOWERS) {
    missing.push(`at least ${MIN_FOLLOWERS} followers`);
  }
  if (!stats || stats.posts < MIN_POSTS) {
    missing.push(`at least ${MIN_POSTS} posts`);
  }
  return missing;
};

const URL_REGEX = /^https?:\/\/[^\s]{4,496}$/i;

// Validates the Gold application motive + proofs. Returns {proofs} or {error}.
export const validateGoldProofs = (reason, proofs) => {
  const cfg = GOLD_REASONS[reason];
  if (!cfg) return { error: "Please choose a valid application reason." };

  const p = proofs || {};
  const details = String(p.details || "").trim();
  if (details.length < 20) {
    return {
      error:
        "Describe your application in at least 20 characters (who you are, what you do…).",
    };
  }
  if (details.length > 1000) {
    return { error: "Description too long (1000 characters max)." };
  }
  if (filter.isProfane(details)) {
    return { error: "Invalid description." };
  }

  const links = (Array.isArray(p.links) ? p.links : [])
    .map((l) => String(l || "").trim())
    .filter(Boolean);
  if (links.length < 1) {
    return {
      error:
        "Add at least one proof link (article, website, verified profile…).",
    };
  }
  if (links.length > 5) {
    return { error: "Maximum 5 proof links." };
  }
  for (const l of links) {
    if (!URL_REGEX.test(l)) {
      return { error: `Invalid proof link: ${l.slice(0, 60)}` };
    }
  }

  let website = null;
  if (cfg.requireWebsite) {
    website = String(p.website || "").trim();
    if (!URL_REGEX.test(website)) {
      return { error: "Please provide the official website (https://…)." };
    }
  }

  return {
    proofs: {
      details,
      links,
      ...(website ? { website } : {}),
    },
  };
};
