import { useEffect, useState } from "react";
import { getPostImage, imageIdFromUrl } from "../api/images";
import { safeHttpUrl } from "../helpers/safeUrl";

// Internal Global images are stored in RTDB and referenced by a page URL
// (/i/<id>): <img src> cannot render that URL directly, so resolve it to the
// underlying data URL. External http(s) URLs are returned unchanged.
const cache = new Map();

const load = async (id) => {
  if (cache.has(id)) return cache.get(id);
  const data = await getPostImage(id);
  const url = data && data.url ? data.url : "";
  cache.set(id, url);
  return url;
};

export const useResolvedImage = (src) => {
  const [url, setUrl] = useState(() => {
    const id = imageIdFromUrl(src);
    return id ? cache.get(id) || "" : safeHttpUrl(src);
  });

  useEffect(() => {
    let cancelled = false;
    const id = imageIdFromUrl(src);
    if (!id) {
      setUrl(safeHttpUrl(src));
      return undefined;
    }
    load(id)
      .then((resolved) => {
        if (!cancelled) setUrl(resolved);
      })
      .catch(() => {
        if (!cancelled) setUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  return url;
};

export default useResolvedImage;
