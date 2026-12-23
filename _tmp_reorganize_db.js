const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');
const path = require('path');
const sa = require(path.join(process.cwd(), 'admin', 'serviceAccount.json'));
if (!getApps().length) initializeApp({ credential: cert(sa), databaseURL: 'https://wouaff-default-rtdb.europe-west1.firebasedatabase.app' });
const db = getDatabase();
const KEEP = new Set(['go4lqjbzYNatYMv5AISH4CcqQcQ2','iqq3aP5UGlT8vhyu0ZN59vf78Ks2','qd4gkWxA2Nevp08DGqLl99GkXN23']);
const isDel = (uid) => uid && !KEEP.has(uid);
const updates = {};
const mark = (p) => { updates[p] = null; };

(async () => {
  const root = (await db.ref('/').once('value')).val() || {};
  const p = root.postit || {};

  // valid posts = posts whose poster is a kept account
  const validPostIds = new Set();
  for (const [pid, post] of Object.entries(p.posts || {})) {
    if (isDel(post && post.posterId)) mark(`postit/posts/${pid}`);
    else validPostIds.add(pid);
  }

  // 1) profils: remove unused/duplicate fields; keep the canonical field set
  for (const [uid, prof] of Object.entries(root.profils || {})) {
    for (const f of ['avatar','banner','contacts','ownedBadges','badgeIds','displayBadgeId','messageTheme','notifEnabled','profileVisibility']) {
      if (prof && Object.prototype.hasOwnProperty.call(prof, f)) mark(`profils/${uid}/${f}`);
    }
    // global has a legacy Discord avatar URL in avatar -> migrate to avatarUrl if avatarUrl empty
    if (prof && prof.avatar && !prof.avatarUrl) {
      updates[`profils/${uid}/avatarUrl`] = prof.avatar;
    }
  }

  // 2) posts: drop likePreview and empty title; drop viewCount if absent? keep.
  for (const pid of validPostIds) {
    const post = p.posts[pid] || {};
    if (Object.prototype.hasOwnProperty.call(post, 'likePreview')) mark(`postit/posts/${pid}/likePreview`);
    if (post.title === '') mark(`postit/posts/${pid}/title`);
    if (post.edited === false) mark(`postit/posts/${pid}/edited`);
  }

  // 3) postIndex: drop entries for deleted posts/users, keep only posterId + createdAt
  for (const [pid, entry] of Object.entries(p.postIndex || {})) {
    if (!validPostIds.has(pid) || isDel(entry && entry.posterId)) { mark(`postit/postIndex/${pid}`); continue; }
  }
  // add missing postIndex entries for valid posts
  for (const pid of validPostIds) {
    if (!(p.postIndex || {})[pid]) {
      updates[`postit/postIndex/${pid}`] = {
        posterId: p.posts[pid].posterId,
        createdAt: p.posts[pid].createdAt || Date.now(),
      };
    }
  }

  // 4) postLikes / userPostLikes: drop likes by deleted users + likes on deleted posts; drop `pseudo` (resolved from profils)
  for (const [pid, likers] of Object.entries(p.postLikes || {})) {
    if (!validPostIds.has(pid)) { mark(`postit/postLikes/${pid}`); continue; }
    for (const [uid, val] of Object.entries(likers || {})) {
      if (isDel(uid)) mark(`postit/postLikes/${pid}/${uid}`);
      else if (val && Object.prototype.hasOwnProperty.call(val, 'pseudo')) mark(`postit/postLikes/${pid}/${uid}/pseudo`);
    }
  }
  for (const [uid, liked] of Object.entries(p.userPostLikes || {})) {
    if (isDel(uid)) { mark(`postit/userPostLikes/${uid}`); continue; }
    for (const pid of Object.keys(liked || {})) if (!validPostIds.has(pid)) mark(`postit/userPostLikes/${uid}/${pid}`);
  }

  // 5) postViews + userPostViews: drop unknown posts/users; collapse to { views, lastCountedViewAt }
  for (const [pid, viewers] of Object.entries(p.postViews || {})) {
    if (!validPostIds.has(pid)) { mark(`postit/postViews/${pid}`); continue; }
    for (const [uid, v] of Object.entries(viewers || {})) {
      if (isDel(uid)) { mark(`postit/postViews/${pid}/${uid}`); continue; }
      for (const f of ['dwellMs','lastViewAt','lastCountedViewAt']) {
        if (v && Object.prototype.hasOwnProperty.call(v, f) && f !== 'lastCountedViewAt') mark(`postit/postViews/${pid}/${uid}/${f}`);
      }
      if (v && v.lastCountedViewAt == null && v.views != null) {
        // keep only coherent entries: lastCountedViewAt required going forward
        mark(`postit/postViews/${pid}/${uid}/views`);
      }
    }
  }
  mark('postit/userPostViews'); // redundant mirror, computed from postViews if ever needed

  // 6) postComments + commentIndex + userPostComments: remove orphan posts & deleted commenters
  for (const [pid, comments] of Object.entries(p.postComments || {})) {
    if (!validPostIds.has(pid)) { mark(`postit/postComments/${pid}`); continue; }
    for (const [cid, c] of Object.entries(comments || {})) {
      if (isDel(c && c.commenterId)) mark(`postit/postComments/${pid}/${cid}`);
    }
    if (Object.keys(comments || {}).length === 0) mark(`postit/postComments/${pid}`);
  }
  const validComments = new Set();
  for (const [pid, comments] of Object.entries(p.postComments || {})) {
    if (!validPostIds.has(pid)) continue;
    for (const cid of Object.keys(comments || {})) validComments.add(cid);
  }
  for (const cid of Object.keys(p.commentIndex || {})) {
    if (!validComments.has(cid)) mark(`postit/commentIndex/${cid}`);
  }
  for (const [uid, comments] of Object.entries(p.userPostComments || {})) {
    if (isDel(uid)) { mark(`postit/userPostComments/${uid}`); continue; }
    for (const cid of Object.keys(comments || {})) if (!validComments.has(cid)) mark(`postit/userPostComments/${uid}/${cid}`);
  }

  // 7) follows / followers: keep only edges among kept accounts (and mirror both ways)
  const validFollows = {};
  for (const [uid, targets] of Object.entries(p.follows || {})) {
    if (isDel(uid)) { mark(`postit/follows/${uid}`); continue; }
    for (const [target, v] of Object.entries(targets || {})) {
      if (isDel(target)) mark(`postit/follows/${uid}/${target}`);
      else validFollows[uid+'>'+target] = v;
    }
  }
  for (const [uid, followers] of Object.entries(p.followers || {})) {
    if (isDel(uid)) { mark(`postit/followers/${uid}`); continue; }
    for (const follower of Object.keys(followers || {})) {
      if (isDel(follower) || !validFollows[follower+'>'+uid]) mark(`postit/followers/${uid}/${follower}`);
    }
  }
  for (const [uid, targets] of Object.entries(p.follows || {})) {
    if (isDel(uid)) continue;
    for (const [target, v] of Object.entries(targets || {})) {
      if (isDel(target)) continue;
      if (!(p.followers?.[target]?.[uid])) updates[`postit/followers/${target}/${uid}`] = v || true;
    }
  }

  // 8) notifications: drop notifications involving deleted actors, compact read:true
  for (const [uid, notifs] of Object.entries(p.notifications || {})) {
    if (isDel(uid)) { mark(`postit/notifications/${uid}`); continue; }
    for (const [nid, n] of Object.entries(notifs || {})) {
      if (isDel(n && n.actorUid)) mark(`postit/notifications/${uid}/${nid}`);
    }
  }

  // 9) userChats: drop lastMessage (derived from chats/{id}/msgs), clean invalid/unknown chats
  const validChatIds = new Set(Object.keys(root.chats || {}));
  for (const [uid, chats] of Object.entries(p.userChats || {})) {
    if (isDel(uid)) { mark(`postit/userChats/${uid}`); continue; }
    for (const [cid, entry] of Object.entries(chats || {})) {
      const parts = String(cid).split('_');
      if (!validChatIds.has(cid) || parts.some(isDel)) { mark(`postit/userChats/${uid}/${cid}`); continue; }
      if (entry && Object.prototype.hasOwnProperty.call(entry, 'lastMessage')) mark(`postit/userChats/${uid}/${cid}/lastMessage`);
    }
  }

  // 10) stale maps keyed by uid
  for (const bucket of ['e2eKeys','pubkeys','pubkeyHistory','pushTokens','hiddenChats','moderation','auditLog','blocks','mutes','certWarnings','certificationRequests','subscriptionTier','business','businessInvites','businessMembers','moderationAppeals','securityLog','supportTickets','userReports','postReports','hashtags']) {
    const node = p[bucket];
    if (!node || typeof node !== 'object') continue;
    for (const k of Object.keys(node)) {
      if (isDel(k)) mark(`postit/${bucket}/${k}`);
    }
  }
  // nested stale uid references
  for (const [code, uid] of Object.entries(p.inviteCodes?.byUid || {})) {
    if (isDel(uid)) { mark(`postit/inviteCodes/byUid/${code}`); mark(`postit/inviteCodes/codes/${code}`); }
  }
  for (const [code, uid] of Object.entries(p.inviteCodes?.codes || {})) {
    if (isDel(uid)) mark(`postit/inviteCodes/codes/${code}`);
  }
  for (const entry of Object.values(p.auditLog || {})) {
    if (entry && entry.entryId && isDel(entry.targetUid)) mark(`postit/auditLog/${entry.entryId}`);
  }

  // 11) root-level obsolete nodes
  mark('fcmTokens');        // obsolete: postit/pushTokens is the active one
  mark('postit/devProgram'); // unused in client
  // chats: keep only chats between kept accounts (already 3)
  for (const chatId of Object.keys(root.chats || {})) {
    if (chatId.split('_').some(isDel)) mark(`chats/${chatId}`);
  }
  // chats/{id}/msgs: drop `deleted:false`, `edited:false`; compress certSystem true -> true (keep)
  for (const [chatId, chat] of Object.entries(root.chats || {})) {
    for (const [mid, msg] of Object.entries(chat?.msgs || {})) {
      if (msg.deleted === false) mark(`chats/${chatId}/msgs/${mid}/deleted`);
      if (msg.edited === false) mark(`chats/${chatId}/msgs/${mid}/edited`);
      if (msg.deletedAt != null) mark(`chats/${chatId}/msgs/${mid}/deletedAt`);
    }
  }

  const paths = Object.keys(updates);
  console.log('DB cleanup paths:', paths.length);
  for (let i=0; i<paths.length; i+=400) {
    const chunk = {};
    for (const pth of paths.slice(i,i+400)) chunk[pth] = updates[pth];
    await db.ref('/').update(chunk);
    console.log('applied chunk', Math.floor(i/400)+1, Object.keys(chunk).length);
  }
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
