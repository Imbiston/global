// Privacy settings stored per profile at /profils/{uid}/privacy.
//
// Values are deliberately small enums so the database rules can validate
// them and every screen can share the same interpretation.

export const PRIVACY_DEFAULTS = {
  privateProfile: false,
  // Who can start a conversation with me.
  messages: "everyone", // everyone | following | followers | nobody
  // Who can see my avatar and banner.
  media: "everyone", // everyone | followers | nobody
  // Show my online status / last seen.
  showActivity: true,
};

export const MESSAGE_POLICIES = [
  { value: "everyone", label: "Everyone" },
  { value: "following", label: "People I follow" },
  { value: "followers", label: "My followers" },
  { value: "nobody", label: "Nobody" },
];

export const MEDIA_POLICIES = [
  { value: "everyone", label: "Everyone" },
  { value: "followers", label: "My followers" },
  { value: "nobody", label: "Nobody" },
];

const MESSAGE_VALUES = MESSAGE_POLICIES.map((o) => o.value);
const MEDIA_VALUES = MEDIA_POLICIES.map((o) => o.value);

// Turn whatever is stored in RTDB into a complete, safe settings object.
export const normalizePrivacy = (raw) => {
  const p = raw && typeof raw === "object" ? raw : {};
  return {
    privateProfile: p.privateProfile === true,
    messages: MESSAGE_VALUES.includes(p.messages)
      ? p.messages
      : PRIVACY_DEFAULTS.messages,
    media: MEDIA_VALUES.includes(p.media) ? p.media : PRIVACY_DEFAULTS.media,
    showActivity: p.showActivity !== false,
  };
};

// Relationship shape used by the helpers below:
//   { isSelf, viewerFollows, targetFollows }
// viewerFollows: the viewer follows the profile owner
// targetFollows: the profile owner follows the viewer
export const RELATIONSHIP_NONE = {
  isSelf: false,
  viewerFollows: false,
  targetFollows: false,
};

const rel = (relationship) => relationship || RELATIONSHIP_NONE;

export const canViewProfile = (privacy, relationship) => {
  const p = normalizePrivacy(privacy);
  const r = rel(relationship);
  if (r.isSelf) return true;
  if (!p.privateProfile) return true;
  return !!r.viewerFollows;
};

// Avatars and banners are always public: they identify an account and are
// shown to everyone (including logged-out visitors), like on most networks.
export const canViewMedia = () => true;

export const canMessage = (privacy, relationship) => {
  const p = normalizePrivacy(privacy);
  const r = rel(relationship);
  if (r.isSelf) return true;
  if (p.messages === "everyone") return true;
  if (p.messages === "followers") return !!r.viewerFollows;
  if (p.messages === "following") return !!r.targetFollows;
  return false;
};
