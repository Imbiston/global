// Helpers to derive a readable title from a post content.
// A title must never be an image/GIF/media markdown or a bare URL: only
// the first real text is kept, otherwise a fallback is used.

const MEDIA_MD_RE = /!\[[^\]]*\]\([^)]*\)/g;
const URL_RE = /https?:\/\/\S+/g;
const LINK_MD_RE = /\[([^\]]*)\]\([^)]*\)/g;

export const stripPostMedia = (content) =>
  String(content || "")
    .replace(MEDIA_MD_RE, " ")
    .replace(URL_RE, " ")
    .replace(LINK_MD_RE, "$1");

export const postTitleFromContent = (content, fallback = "Post") => {
  const line = stripPostMedia(content)
    .split(/\n+/)
    .map((l) =>
      l
        .replace(/[#>*_~`|]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .find((l) => l.length > 1);
  return line ? line.slice(0, 60) : fallback;
};
