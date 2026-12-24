/**
 * Global push sender - free, automatic, no Blaze plan needed.
 *
 * Runs inside Google Apps Script on a 1-minute time trigger:
 *   1. authenticates with the Firebase service account (JWT -> OAuth token)
 *   2. reads new notifications and registered push tokens from RTDB
 *   3. sends a web push per device through FCM HTTP v1
 *   4. prunes tokens that FCM reports as invalid
 *
 * Setup: docs/APPS_SCRIPT_PUSH.md
 */

const PROPS = PropertiesService.getScriptProperties();
const SITE = "https://glo-bal.vercel.app";

const b64url = (input) => {
  const encoded = Utilities.base64EncodeWebSafe(input);
  if (encoded === null) {
    throw new Error(
      "base64url encoding failed. Check that SERVICE_ACCOUNT_JSON contains " +
        "the complete service account JSON (client_email and private_key)."
    );
  }
  return encoded.replace(/=+$/, "");
};

function setup() {
  if (!PROPS.getProperty("SERVICE_ACCOUNT_JSON")) {
    throw new Error("Missing SERVICE_ACCOUNT_JSON in Script properties.");
  }
  if (!PROPS.getProperty("DATABASE_URL")) {
    throw new Error("Missing DATABASE_URL in Script properties.");
  }

  // One trigger only.
  ScriptApp.getProjectTriggers().forEach((trigger) => {
    if (trigger.getHandlerFunction() === "sendPushes") {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger("sendPushes").timeBased().everyMinutes(1).create();

  // Do not replay old notifications on the first run.
  PROPS.setProperty("LAST_SEEN", String(Date.now()));
  console.log("Trigger installed: sendPushes every minute.");
}

function accessToken() {
  const raw = PROPS.getProperty("SERVICE_ACCOUNT_JSON");
  if (!raw) throw new Error("Missing SERVICE_ACCOUNT_JSON in Script properties.");

  let sa;
  try {
    sa = JSON.parse(raw);
  } catch (e) {
    throw new Error("SERVICE_ACCOUNT_JSON is not valid JSON.");
  }
  if (!sa.client_email || !sa.private_key) {
    throw new Error(
      "SERVICE_ACCOUNT_JSON must contain client_email and private_key."
    );
  }
  // Accept both real newlines and escaped \n sequences.
  const privateKey = String(sa.private_key).replace(/\\n/g, "\n");

  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope:
        "https://www.googleapis.com/auth/firebase.database " +
        "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );

  const signature = Utilities.computeRsaSha256Signature(
    header + "." + claims,
    privateKey
  );
  if (!signature) {
    throw new Error(
      "Could not sign the JWT: private_key is invalid or incomplete."
    );
  }
  const jwt = header + "." + claims + "." + b64url(signature);

  const res = UrlFetchApp.fetch("https://oauth2.googleapis.com/token", {
    method: "post",
    contentType: "application/x-www-form-urlencoded",
    payload: {
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    },
    muteHttpExceptions: true,
  });
  const data = JSON.parse(res.getContentText() || "{}");
  if (!data.access_token) {
    throw new Error("OAuth token error: " + res.getContentText());
  }
  return { token: data.access_token, projectId: sa.project_id };
}

function rtdb(path, token, method, payload) {
  const base = PROPS.getProperty("DATABASE_URL").replace(/\/$/, "");
  const res = UrlFetchApp.fetch(base + "/" + path.replace(/^\//, "") + ".json", {
    method: method || "get",
    headers: { Authorization: "Bearer " + token },
    contentType: payload ? "application/json" : undefined,
    payload: payload ? JSON.stringify(payload) : undefined,
    muteHttpExceptions: true,
  });
  return res;
}

function readJson(path, token) {
  const res = rtdb(path, token);
  if (res.getResponseCode() !== 200) {
    throw new Error("RTDB read failed (" + path + "): " + res.getContentText());
  }
  const text = res.getContentText();
  return text ? JSON.parse(text) : null;
}

function sendPushes() {
  const auth = accessToken();
  const notifications = readJson("postit/notifications", auth.token) || {};
  const tokensByUid = readJson("postit/pushTokens", auth.token) || {};

  let lastSeen = Number(PROPS.getProperty("LAST_SEEN") || 0);
  let maxSeen = lastSeen;
  const queue = [];

  Object.keys(notifications).forEach((uid) => {
    const perUser = notifications[uid] || {};
    const tokens = Object.keys(tokensByUid[uid] || {});
    Object.keys(perUser).forEach((id) => {
      const notif = perUser[id] || {};
      const at = Number(notif.createdAt || 0);
      if (!at || at <= lastSeen) return;
      if (at > maxSeen) maxSeen = at;
      if (!tokens.length) return;

      const url =
        notif.url ||
        (notif.postId
          ? "/p/" + notif.postId
          : notif.actorPseudo
            ? "/@" + notif.actorPseudo
            : "/notifications");
      tokens.forEach((token) =>
        queue.push({
          uid,
          token,
          at,
          url,
          body: notif.text || "You have a new notification",
        })
      );
    });
  });

  queue.sort((a, b) => a.at - b.at);

  queue.forEach((item) => {
    const res = UrlFetchApp.fetch(
      "https://fcm.googleapis.com/v1/projects/" +
        auth.projectId +
        "/messages:send",
      {
        method: "post",
        headers: { Authorization: "Bearer " + auth.token },
        contentType: "application/json",
        payload: JSON.stringify({
          message: {
            token: item.token,
            notification: { title: "Global", body: item.body },
            data: { url: item.url },
            webpush: {
              fcm_options: { link: SITE + item.url },
              notification: { icon: SITE + "/assets/images/icon-192.png" },
            },
          },
        }),
        muteHttpExceptions: true,
      }
    );

    const code = res.getResponseCode();
    const text = res.getContentText() || "";
    const invalidToken =
      code === 404 ||
      (code === 400 &&
        /registration token|UNREGISTERED|not a valid FCM/i.test(text));
    if (invalidToken) {
      rtdb(
        "postit/pushTokens/" +
          encodeURIComponent(item.uid) +
          "/" +
          encodeURIComponent(item.token),
        auth.token,
        "delete"
      );
    }
  });

  PROPS.setProperty("LAST_SEEN", String(maxSeen));
}
