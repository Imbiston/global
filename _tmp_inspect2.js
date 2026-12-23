const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');
const path = require('path');
const sa = require(path.join(process.cwd(), 'admin', 'serviceAccount.json'));
if (!getApps().length) initializeApp({ credential: cert(sa), databaseURL: 'https://wouaff-default-rtdb.europe-west1.firebasedatabase.app' });
const db = getDatabase();
(async()=>{
  const root = (await db.ref('/').once('value')).val() || {};
  const p = root.postit||{};
  const show = (label, obj, max=1400)=>console.log('===',label,'===\n'+JSON.stringify(obj,null,2).slice(0,max));
  // list any map containing old deleted uid keys
  const KEEP = new Set(['go4lqjbzYNatYMv5AISH4CcqQcQ2','iqq3aP5UGlT8vhyu0ZN59vf78Ks2','qd4gkWxA2Nevp08DGqLl99GkXN23']);
  const walk=(obj,path='')=>{
    if(!obj || typeof obj!=='object') return;
    for(const [k,v] of Object.entries(obj)){
      if(typeof v==='string' && /^[A-Za-z0-9]{28}$/.test(v) && !KEEP.has(v)) console.log('STALE UID STRING:', path+'/'+k, '=', v);
      if(KEEP.has(k) && path) { /* ok */ }
      else if(/^[A-Za-z0-9]{28}$/.test(k) && !KEEP.has(k) && path) console.log('STALE UID KEY:', path+'/'+k);
      walk(v, path+'/'+k);
    }
  };
  walk(root);
  show('fcmTokens', root.fcmTokens, 900);
  show('postit/follows', p.follows, 900);
  show('postit/followers', p.followers, 900);
  show('postit/business', p.business, 700);
  show('postit/businessInvites', p.businessInvites, 700);
  show('postit/businessMembers', p.businessMembers, 700);
  show('postit/hiddenChats', p.hiddenChats, 700);
  show('postit/pushTokens', p.pushTokens, 700);
  show('postit/e2eKeys keys+priv presence', Object.fromEntries(Object.entries(p.e2eKeys||{}).map(([k,v])=>[k,Object.keys(v||{})])), 700);
  show('postit/pubkeys', Object.fromEntries(Object.entries(p.pubkeys||{}).map(([k,v])=>[k,typeof v])), 700);
  show('postit/pubkeyHistory', Object.fromEntries(Object.entries(p.pubkeyHistory||{}).map(([k,v])=>[k,typeof v])), 700);
  show('postit/postViews sample', Object.fromEntries(Object.entries(p.postViews||{}).slice(0,3)), 700);
  show('postit/userPostViews sample', Object.fromEntries(Object.entries(p.userPostViews||{}).map(([k,v])=>[k,Object.keys(v||{}).length])), 700);
  show('postit/postComments', p.postComments, 900);
  show('postit/postLikes', p.postLikes, 900);
  show('postit/userPostLikes', p.userPostLikes, 900);
  show('postit/postIndex sample', Object.fromEntries(Object.entries(p.postIndex||{}).slice(0,3)), 900);
  show('postit/inviteCodes', p.inviteCodes, 900);
  show('postit/devProgram', p.devProgram, 900);
  show('postit/images sample', Object.fromEntries(Object.entries(p.images||{}).slice(0,2).map(([k,v])=>[k, {...v, data: (v.data||'').slice(0,60)+'...('+(v.data||'').length+')'}])), 900);
  show('postit/notifications', p.notifications, 900);
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
