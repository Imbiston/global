const admin = require('firebase-admin');
const path = require('path');
const sa = require(path.join(__dirname, '..', 'admin', 'serviceAccount.json'));
if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert(sa), databaseURL: 'https://wouaff-default-rtdb.firebaseio.com' });
}
const db = admin.database();
(async () => {
  try {
    const snap = await db.ref('postit/notifications').once('value');
    if (!snap.exists()) { console.log('no notifications'); process.exit(0); }
    const updates = {};
    snap.forEach(userSnap => {
      userSnap.forEach(notifSnap => {
        const v = notifSnap.val() || {};
        if (v.read !== true) {
          updates['postit/notifications/' + userSnap.key + '/' + notifSnap.key + '/read'] = true;
        }
      });
    });
    if (Object.keys(updates).length === 0) { console.log('all already read'); process.exit(0); }
    await db.ref().update(updates);
    console.log('marked read:', Object.keys(updates).length);
    process.exit(0);
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
})();
