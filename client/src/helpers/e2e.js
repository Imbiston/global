import { ref, get, set } from "firebase/database";
import { db } from "../firebase";

const PRIV_PREFIX = "colobri_e2e_";
const PUB_CACHE_TTL_MS = 5 * 60 * 1000;
const pubKeyCache = {};
const pubHistoryCache = {};
const sharedKeyCache = {};
const myPairsCache = {};

const cacheGet = (cache, key, ttl = PUB_CACHE_TTL_MS) => {
  const entry = cache[key];
  if (entry && Date.now() - entry.t < ttl) return entry.v;
  delete cache[key];
  return null;
};

const cacheSet = (cache, key, value) => {
  cache[key] = { t: Date.now(), v: value };
};

const b64encode = (bytes) => {
  let s = "";
  bytes.forEach((b) => {
    s += String.fromCharCode(b);
  });
  return btoa(s);
};

const b64decode = (b64) =>
  Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

const readStoredKeys = (uid) => {
  try {
    const raw = localStorage.getItem(PRIV_PREFIX + uid);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
};

const storeLocalKeys = (uid, keys) => {
  try {
    localStorage.setItem(PRIV_PREFIX + uid, JSON.stringify(keys));
  } catch (err) {
    // Storage full or unavailable; the encrypted backup remains the fallback.
  }
};

const pairId = (pair) =>
  pair && pair.priv && pair.pub
    ? `${pair.pub.x || ""}:${pair.pub.y || ""}`.slice(0, 40)
    : null;

const pubId = (pub) =>
  pub ? `${pub.x || ""}:${pub.y || ""}`.slice(0, 40) : null;

// All private keypairs we know for this account: the current pair stored
// in Firebase, archived previous pairs, and any divergent localStorage
// pair. Trying every pair on decrypt is what makes old messages readable
// again after a device change or key rotation.
const getMyKeyPairs = async (uid) => {
  if (myPairsCache[uid]) return myPairsCache[uid];
  const pairs = [];
  const seen = new Set();
  const push = (p) => {
    const id = pairId(p);
    if (id && !seen.has(id)) {
      seen.add(id);
      pairs.push(p);
    }
  };

  // Legacy one-time migration: older accounts synced their private key via
  // postit/e2eKeys. New keys are never uploaded there (no server escrow).
  try {
    const snap = await get(ref(db, `postit/e2eKeys/${uid}`));
    if (snap.exists()) {
      const val = snap.val() || {};
      if (val.priv && val.pub) push({ priv: val.priv, pub: val.pub });
      if (val.prev && typeof val.prev === "object") {
        Object.values(val.prev).forEach((p) => {
          if (p && p.priv && p.pub) push(p);
        });
      }
    }
  } catch (err) {
    // Legacy node unavailable - local keys and encrypted backup still work.
  }

  const local = readStoredKeys(uid);
  if (local && local.priv && local.pub) push(local);
  try {
    const archived = JSON.parse(
      localStorage.getItem(PRIV_PREFIX + uid + ":archive") || "[]"
    );
    if (Array.isArray(archived)) {
      archived.forEach((p) => {
        if (p && p.priv && p.pub) push(p);
      });
    }
  } catch (err) {
    // Local archive optional.
  }

  myPairsCache[uid] = pairs;
  return pairs;
};

// Every public key ever published for a user: current + archived history.
const getPublicKeys = async (uid, myUid) => {
  if (!uid) return [];
  if (myUid && uid === myUid) {
    const pairs = await getMyKeyPairs(myUid);
    return pairs.map((p) => p.pub).filter(Boolean);
  }

  const pubs = [];
  const seen = new Set();
  const push = (pub) => {
    const id = pubId(pub);
    if (id && !seen.has(id)) {
      seen.add(id);
      pubs.push(pub);
    }
  };

  const cached = cacheGet(pubKeyCache, uid);
  if (cached) push(cached);

  const histCached = cacheGet(pubHistoryCache, uid);
  if (histCached) histCached.forEach(push);

  if (!cached || !histCached) {
    try {
      const [snap, histSnap] = await Promise.all([
        get(ref(db, `postit/pubkeys/${uid}`)),
        get(ref(db, `postit/pubkeyHistory/${uid}`)),
      ]);
      if (snap.exists()) {
        const pub = snap.val();
        push(pub);
        cacheSet(pubKeyCache, uid, pub);
      }
      const hist = [];
      if (histSnap.exists()) {
        histSnap.forEach((child) => {
          hist.push(child.val());
        });
      }
      cacheSet(pubHistoryCache, uid, hist);
      hist.forEach(push);
    } catch (err) {
    }
  }

  return pubs;
};

// Bypass caches — used on decrypt failure in case a participant rotated
// their key pair recently.
const fetchFreshPublicKeys = async (uid) => {
  if (!uid) return [];
  try {
    const [snap, histSnap] = await Promise.all([
      get(ref(db, `postit/pubkeys/${uid}`)),
      get(ref(db, `postit/pubkeyHistory/${uid}`)),
    ]);
    const pubs = [];
    const seen = new Set();
    const push = (pub) => {
      const id = pubId(pub);
      if (id && !seen.has(id)) {
        seen.add(id);
        pubs.push(pub);
      }
    };
    if (snap.exists()) {
      push(snap.val());
      cacheSet(pubKeyCache, uid, snap.val());
    }
    const hist = [];
    if (histSnap.exists()) {
      histSnap.forEach((child) => {
        hist.push(child.val());
      });
    }
    cacheSet(pubHistoryCache, uid, hist);
    hist.forEach(push);
    return pubs;
  } catch (err) {
    return [];
  }
};

const deriveSharedKey = async (privJwk, theirPub, cacheKey) => {
  const cached = cacheGet(sharedKeyCache, cacheKey);
  if (cached) return cached;

  try {
    const privKey = await crypto.subtle.importKey(
      "jwk",
      privJwk,
      { name: "ECDH", namedCurve: "P-256" },
      false,
      ["deriveKey"]
    );
    const pubKey = await crypto.subtle.importKey(
      "jwk",
      theirPub,
      { name: "ECDH", namedCurve: "P-256" },
      false,
      []
    );
    const aesKey = await crypto.subtle.deriveKey(
      { name: "ECDH", public: pubKey },
      privKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
    cacheSet(sharedKeyCache, cacheKey, aesKey);
    return aesKey;
  } catch (err) {
    return null;
  }
};

// Generate (once) an ECDH P-256 key pair and publish ONLY the public key.
// The private JWK never leaves this device: it is kept in localStorage
// (and in the optional passphrase-encrypted backup file). For true end-to-end
// encryption there is no server-side key escrow. Older accounts are migrated
// once from the deprecated postit/e2eKeys node, which is then never written.
export const ensureMyKeyPair = async (uid) => {
  try {
    const pairs = await getMyKeyPairs(uid);
    let keys = pairs.find((p) => p && p.priv && p.pub) || null;

    // No local key yet? One-time migration from a legacy escrowed account.
    if (!keys) {
      const legacy = await get(ref(db, `postit/e2eKeys/${uid}`)).catch(
        () => null
      );
      const rv = legacy && legacy.exists() ? legacy.val() || {} : {};
      if (rv.priv && rv.pub) {
        keys = { priv: rv.priv, pub: rv.pub };
        storeLocalKeys(uid, keys);
      }
    }

    if (!keys || !keys.priv || !keys.pub) {
      const kp = await crypto.subtle.generateKey(
        { name: "ECDH", namedCurve: "P-256" },
        true,
        ["deriveKey"]
      );
      const priv = await crypto.subtle.exportKey("jwk", kp.privateKey);
      const pub = await crypto.subtle.exportKey("jwk", kp.publicKey);
      keys = { priv, pub };
      storeLocalKeys(uid, keys);
    }

    myPairsCache[uid] = [keys];

    // Publish the public key; archive the previous one so peers can still
    // decrypt messages that were sent to it.
    const keyRef = ref(db, `postit/pubkeys/${uid}`);
    const snap = await get(keyRef);
    const existing = snap.exists() ? snap.val() : null;
    if (existing && JSON.stringify(existing) !== JSON.stringify(keys.pub)) {
      await set(
        ref(db, `postit/pubkeyHistory/${uid}/${Date.now()}`),
        existing
      ).catch(() => {});
      cacheSet(pubHistoryCache, uid, [
        ...(cacheGet(pubHistoryCache, uid) || []),
        existing,
      ]);
      await set(keyRef, keys.pub);
      cacheSet(pubKeyCache, uid, keys.pub);
    } else if (!existing) {
      await set(keyRef, keys.pub);
      cacheSet(pubKeyCache, uid, keys.pub);
    }

    return keys.pub;
  } catch (err) {
    return null;
  }
};

// One-time recovery of a legacy escrowed key onto a new device. New accounts
// have no remote private key: use the encrypted backup file to move keys.
export const syncMyKeys = async (uid) => {
  if (!uid) throw new Error("You must be signed in.");
  const snap = await get(ref(db, `postit/e2eKeys/${uid}`));
  if (!snap.exists()) {
    throw new Error(
      "No legacy key on the server. Import your encrypted key backup on this device."
    );
  }
  const value = snap.val() || {};
  if (!value.priv || !value.pub) {
    throw new Error("No current key pair found for this account.");
  }
  storeLocalKeys(uid, { priv: value.priv, pub: value.pub });
  resetKeyCaches();
  return true;
};

// Short safety number to compare out-of-band with the other participant.
// Detects a public key substituted by the server or a compromised account.
export const keyFingerprint = async (pub) => {
  try {
    const raw = String(pub?.x || "") + ":" + String(pub?.y || "");
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(raw)
    );
    return [...new Uint8Array(digest)]
      .slice(0, 4)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  } catch (e) {
    return "";
  }
};

export const getPublicKey = async (uid, myUid) => {
  const pubs = await getPublicKeys(uid, myUid);
  return pubs[0] || null;
};

// Returns base64(iv || ciphertext), or null if encryption is impossible
export const encryptText = async (chatId, otherUid, myUid, plaintext) => {
  if (!plaintext) return null;

  const myPairs = await getMyKeyPairs(myUid);
  if (!myPairs.length) return null;
  const theirPubs = await getPublicKeys(otherUid, myUid);
  if (!theirPubs.length) return null;

  const key = await deriveSharedKey(
    myPairs[0].priv,
    theirPubs[0],
    `${chatId}|${pairId(myPairs[0])}|${pubId(theirPubs[0])}`
  );
  if (!key) return null;

  try {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new TextEncoder().encode(plaintext);
    const ct = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      data
    );
    const blob = new Uint8Array(iv.length + ct.byteLength);
    blob.set(iv, 0);
    blob.set(new Uint8Array(ct), iv.length);
    return b64encode(blob);
  } catch (err) {
    return null;
  }
};

const tryDecryptWith = async (blob, privJwk, theirPub, cacheKey) => {
  const key = await deriveSharedKey(privJwk, theirPub, cacheKey);
  if (!key) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: blob.slice(0, 12) },
      key,
      blob.slice(12)
    );
    return new TextDecoder().decode(plain);
  } catch (err) {
    return null;
  }
};

export const decryptText = async (chatId, otherUid, myUid, b64) => {
  if (!b64) return null;
  const blob = b64decode(b64);

  const attempt = async (fresh) => {
    const myPairs = await getMyKeyPairs(myUid);
    const theirPubs = fresh
      ? await fetchFreshPublicKeys(otherUid)
      : await getPublicKeys(otherUid, myUid);
    for (const pair of myPairs) {
      for (const pub of theirPubs) {
        const result = await tryDecryptWith(
          blob,
          pair.priv,
          pub,
          `${chatId}|${pairId(pair)}|${pubId(pub)}`
        );
        if (result !== null) return result;
      }
    }
    return null;
  };

  // First pass uses caches; second pass refetches pubkeys in case the
  // other party rotated their key pair recently.
  const first = await attempt(false);
  if (first !== null) return first;
  return attempt(true);
};

// --- Encrypted key backup -------------------------------------------------
// The keys are already synced in Firebase for the same account, but a backup
// file survives account loss or migration. It is encrypted locally with
// PBKDF2 + AES-GCM: the passphrase never leaves the device.

const BACKUP_ITERATIONS = 200000;

const deriveBackupKey = async (passphrase, salt, iterations) => {
  const baseKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
};

const resetKeyCaches = () => {
  [myPairsCache, sharedKeyCache].forEach((cache) => {
    Object.keys(cache).forEach((key) => delete cache[key]);
  });
};

export const exportKeyBackup = async (uid, passphrase) => {
  if (!uid) throw new Error("You must be signed in.");
  if (!passphrase || passphrase.length < 8) {
    throw new Error("The passphrase must be at least 8 characters.");
  }
  const pairs = await getMyKeyPairs(uid);
  const usable = pairs.filter((p) => p && p.priv && p.pub);
  if (!usable.length) throw new Error("No encryption keys to back up yet.");

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(passphrase, salt, BACKUP_ITERATIONS);
  const payload = JSON.stringify({
    v: 1,
    uid,
    pairs: usable,
    exportedAt: Date.now(),
  });
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(payload)
  );

  return JSON.stringify({
    app: "Global",
    kind: "e2e-key-backup",
    v: 1,
    kdf: "PBKDF2-SHA256",
    iterations: BACKUP_ITERATIONS,
    salt: b64encode(salt),
    iv: b64encode(iv),
    data: b64encode(new Uint8Array(ciphertext)),
  });
};

export const importKeyBackup = async (uid, passphrase, rawBackup) => {
  if (!uid) throw new Error("You must be signed in.");
  if (!passphrase) throw new Error("Enter the backup passphrase.");

  let backup;
  try {
    backup = JSON.parse(rawBackup);
  } catch (err) {
    throw new Error("This file is not a valid key backup.");
  }
  if (!backup || backup.kind !== "e2e-key-backup" || !backup.data) {
    throw new Error("This file is not a valid key backup.");
  }

  const salt = b64decode(backup.salt || "");
  const iv = b64decode(backup.iv || "");
  const key = await deriveBackupKey(
    passphrase,
    salt,
    backup.iterations || BACKUP_ITERATIONS
  );

  let plain;
  try {
    plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      b64decode(backup.data)
    );
  } catch (err) {
    throw new Error("Wrong passphrase or corrupted backup.");
  }

  const payload = JSON.parse(new TextDecoder().decode(plain));
  const pairs = Array.isArray(payload.pairs)
    ? payload.pairs.filter((p) => p && p.priv && p.pub)
    : [];
  if (!pairs.length) throw new Error("The backup contains no usable keys.");

  // Merge locally only: private keys are never uploaded to Firebase.
  // Keep the current device pair if present and archive restored pairs so
  // old messages stay decryptable.
  const existing = readStoredKeys(uid);
  let archive = [];
  try {
    const raw = JSON.parse(
      localStorage.getItem(PRIV_PREFIX + uid + ":archive") || "[]"
    );
    if (Array.isArray(raw)) archive = raw;
  } catch (err) {
    // Ignore malformed local archive.
  }
  if (existing && existing.priv && existing.pub) archive.push(existing);
  pairs.forEach((pair) => archive.push(pair));
  const seen = new Set();
  const unique = archive.filter((pair) => {
    const id = pairId(pair);
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  try {
    localStorage.setItem(
      PRIV_PREFIX + uid + ":archive",
      JSON.stringify(unique)
    );
  } catch (err) {
    // Storage full - current key still restored below.
  }
  if (!existing || !existing.priv || !existing.pub) {
    storeLocalKeys(uid, pairs[0]);
  }
  await set(ref(db, `postit/pubkeys/${uid}`), pairs[0].pub).catch(() => {});
  resetKeyCaches();
  return pairs.length;
};
