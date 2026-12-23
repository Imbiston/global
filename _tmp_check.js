const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');
const sa = require('./admin/serviceAccount.json');
if(!getApps().length) initializeApp({ credential: cert(sa), databaseURL:'https://wouaff-default-rtdb.europe-west1.firebasedatabase.app' });
const db=getDatabase();
(async()=>{
 const r=(await db.ref('/').once('value')).val()||{};
 console.log('staff', JSON.stringify(r.staff));
 console.log('profils', JSON.stringify(r.profils,null,2));
 console.log('postit keys', Object.keys(r.postit||{}));
 console.log('postit/posts', Object.keys((r.postit||{}).posts||{}).length);
 console.log('postit/postViews', JSON.stringify((r.postit||{}).postViews));
 console.log('postit/userChats', JSON.stringify((r.postit||{}).userChats,null,2).slice(0,1400));
 console.log('chats sample', JSON.stringify(Object.entries(r.chats||{})[0],null,2).slice(0,1400));
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
