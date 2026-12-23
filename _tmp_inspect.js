const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');
const path = require('path');
const sa = require(path.join(process.cwd(), 'admin', 'serviceAccount.json'));
if (!getApps().length) initializeApp({ credential: cert(sa), databaseURL: 'https://wouaff-default-rtdb.europe-west1.firebasedatabase.app' });
const db = getDatabase();
(async()=>{
  const snap = await db.ref('/').once('value');
  const root = snap.val() || {};
  const summarize = (v, depth=0)=>{
    if (v===null) return 'null';
    if (Array.isArray(v)) return `Array(${v.length})`;
    if (typeof v === 'object') {
      const keys = Object.keys(v);
      if (depth===0) return `{${keys.length} keys: ${keys.join(', ')}}`;
      return `{${keys.length}}`;
    }
    return typeof v;
  };
  console.log('=== ROOT KEYS ===');
  for (const [k,v] of Object.entries(root)) console.log(k, summarize(v));
  console.log('=== postit KEYS ===');
  const p = root.postit||{};
  for (const [k,v] of Object.entries(p)) console.log('postit/'+k, summarize(v));
  // deep field census for key collections
  const census = (label, obj, sample=200)=>{
    const fields = {};
    let count=0;
    const walk=(v,path='')=>{
      if (v && typeof v==='object' && !Array.isArray(v)) {
        for (const [k,val] of Object.entries(v)) {
          const fp = path?path+'.'+k:k;
          fields[fp]=(fields[fp]||0)+1;
          if (count<sample) walk(val,fp);
        }
      }
    };
    walk(obj);
    const n = Object.keys(obj||{}).length;
    console.log('=== CENSUS', label, 'top-level items:', n,'===');
    for (const [k,c] of Object.entries(fields).sort((a,b)=>b[1]-a[1]).slice(0,60)) console.log(' ',k,c);
  };
  census('profils', root.profils||{});
  census('postit.posts', p.posts||{});
  census('chats', root.chats||{});
  census('postit.userChats', p.userChats||{});
  console.log('=== RAW SAMPLES ===');
  console.log('profils sample:', JSON.stringify(Object.entries(root.profils||{}).slice(0,2),null,2).slice(0,2500));
  console.log('postit.posts sample:', JSON.stringify(Object.entries(p.posts||{}).slice(0,2),null,2).slice(0,2500));
  console.log('chats sample:', JSON.stringify(Object.entries(root.chats||{}).slice(0,1),null,2).slice(0,2500));
  console.log('postit.userChats sample:', JSON.stringify(Object.entries(p.userChats||{}).slice(0,2),null,2).slice(0,2500));
  console.log('postit.auditLog:', JSON.stringify(p.auditLog||{},null,2).slice(0,1500));
  console.log('postit.moderation:', JSON.stringify(p.moderation||{},null,2).slice(0,1500));
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
