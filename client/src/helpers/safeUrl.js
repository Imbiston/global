// Reject javascript:, data:, file: and insecure http:// URLs before using them
// in <img src> or <a href>. Only https:// URLs (and relative /i/<id> image
// references resolved by useResolvedImage) are allowed.
export const safeHttpUrl = (raw) => {
  try {
    const url = new URL(String(raw || ""));
    return url.protocol === "https:" ? url.href : "";
  } catch (e) {
    return "";
  }
};

export default safeHttpUrl;
