const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');
const path = require('path');
const sa = require(path.join(process.cwd(), 'admin', 'serviceAccount.json'));
if (!getApps().length) initializeApp({ credential: cert(sa), databaseURL: 'https://wouaff-default-rtdb.europe-west1.firebasedatabase.app' });
const db = getDatabase();
(async()=>{
 const root=(await db.ref('/').once('value')).val()||{}; const p=root.postit||{};
 let total=0;
 const add=(n)=>{total+=n};
 for(const k of ['postViews','userPostViews','postIndex','postLikes','userPostLikes','postComments','commentIndex','userPostComments','images','notifications','hiddenChats','follows','followers','inviteCodes','business','businessInvites','businessMembers','devProgram','e2eKeys','pubkeys','pubkeyHistory','pushTokens','auditLog','userChats']) add(Object.keys(p[k]||{}).length);
 add(Object.keys(root.fcmTokens||{}).length);
 add(Object.keys(root.chats||{}).length);
 add(Object.keys(root.badges||{}).length);
 console.log('total top-level-ish keys in DB:',total);
 // count all nodes recursively
 let nodes=0, bytes=0;
 const walk=(v)=>{ nodes++; if(typeof v==='string') bytes+=Buffer.byteLength(v); else if(typeof v==='number') bytes+=8; else if(v&&typeof v==='object') for(const x of Object.values(v)) walk(x); };
 walk(root);
 console.log('total nodes:',nodes,'approx payload bytes:',bytes);
 // breakdown by root
 for(const [k,v] of Object.entries(root)){ let n=0,b=0; const w=(x)=>{n++; if(typeof x==='string') b+=Buffer.byteLength(x); else if(typeof x==='number') b+=8; else if(x&&typeof x==='object') Object.values(x).forEach(w);}; w(v); console.log(k,'nodes',n,'bytes',b); }
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
