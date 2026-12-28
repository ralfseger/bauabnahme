/* Bauabnahme – Anbindung an PocketBase (ersetzt den Claude-Speicher) */
(()=>{
const pb=new PocketBase(location.origin);pb.autoCancellation(false);window.__pb=pb;
window.__mockBlob=id=>'/blob/'+encodeURIComponent(id);
const ROOT=/^data\/users\/[^/]+\/app/;const norm=p=>p.replace(ROOT,'shared');
const gid=()=>{const a='abcdefghijklmnopqrstuvwxyz0123456789';let s='';for(const x of crypto.getRandomValues(new Uint8Array(15)))s+=a[x%36];return s};
const clone=v=>JSON.parse(JSON.stringify(v??{}));
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const merge=(a,b)=>{for(const k in b){if(isObj(b[k])&&isObj(a[k]))merge(a[k],b[k]);else a[k]=b[k]}return a};
const D=()=>pb.collection('docs');
const byParent=p=>D().getFullList({filter:pb.filter('parent = {:p}',{p}),batch:500});
const lists=new Map();let rt=null;
const emit=L=>L.subs.forEach(f=>{try{f()}catch(e){console.error(e)}});
function startRT(){if(rt)return;rt=D().subscribe('*',e=>{const r=e.record,L=lists.get(r.parent);if(!L)return;if(e.action==='delete')L.map.delete(r.id);else L.map.set(r.id,r.data||{});emit(L)}).catch(e=>{rt=null;console.warn('Realtime',e)})}
// nach Verbindungsabbruch (z. B. Handy im Standby) alles neu laden
pb.realtime.onDisconnect=()=>{setTimeout(()=>{lists.forEach((L,p)=>byParent(p).then(rs=>{L.map=new Map(rs.map(r=>[r.id,r.data||{}]));emit(L)}).catch(()=>{}))},1500)};
function list(p){let L=lists.get(p);if(!L){L={map:new Map(),subs:new Set()};lists.set(p,L);L.ready=byParent(p).then(rs=>rs.forEach(r=>L.map.set(r.id,r.data||{}))).catch(e=>{lists.delete(p);throw e})}startRT();return L}
function snap(map,ord){const d=[...map.entries()].map(([id,v])=>({id,data:()=>clone(v)}));if(ord)d.sort((a,b)=>{const x=a.data()[ord],y=b.data()[ord];return x>y?1:x<y?-1:0});return {docs:d,size:d.length,metadata:{fromCache:false}}}
const fail=e=>{const x=new Error(e&&e.message||'Serverfehler');x.code=e&&e.status===0?'offline':(e&&e.status)||'fehler';throw x};
function col(path,ord){const p=norm(path);return {
  doc:id=>doc(path+'/'+(id||gid())),
  orderBy:o=>col(path,o),
  get:async()=>{try{return snap(new Map((await byParent(p)).map(r=>[r.id,r.data||{}])),ord)}catch(e){fail(e)}},
  onSnapshot:(cb,err)=>{const L=list(p);const f=()=>cb(snap(L.map,ord));let on=true;L.ready.then(()=>{if(on){L.subs.add(f);f()}}).catch(e=>err&&err({code:e.status||'offline'}));return()=>{on=false;L.subs.delete(f)}}}}
function doc(path){const s=path.split('/'),id=s.pop(),p=norm(s.join('/'));
  const local=v=>{const L=lists.get(p);if(!L)return;if(v===null)L.map.delete(id);else L.map.set(id,v);emit(L)};
  return {id,collection:c=>col(path+'/'+c),
  set:async v=>{const data=clone(v);local(data);try{await D().create({id,parent:p,data})}catch(e){if(e.status===400){try{await D().update(id,{data})}catch(e2){fail(e2)}}else fail(e)}},
  update:async v=>{try{const r=await D().getOne(id);const data=merge(r.data||{},clone(v));local(data);await D().update(id,{data})}catch(e){fail(e)}},
  delete:async()=>{local(null);try{await D().delete(id)}catch(e){if(e.status!==404)fail(e)}},
  get:async()=>{try{const r=await D().getOne(id);return {exists:true,data:()=>clone(r.data)}}catch(e){return {exists:false,data:()=>undefined}}}}}
const mobile=/iPhone|iPad|Android/.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.userAgent));
const ns={
  db:{doc,collection:col},
  user:{id:async()=>pb.authStore.record&&pb.authStore.record.id},
  assets:{upload:async b=>{const ext=((b.type||'').split('/')[1]||'bin').replace('jpeg','jpg');const fd=new FormData();fd.append('file',b,'datei.'+ext);try{return {id:(await pb.collection('assets').create(fd)).id}}catch(e){fail(e)}},
          delete:async id=>{try{await pb.collection('assets').delete(id)}catch(e){}}},
  downloads:{save:async({filename,data})=>{const f=new File([data],filename,{type:data.type||'application/octet-stream'});
    if(mobile&&navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});return {status:'saved'}}catch(e){if(e.name==='AbortError')return {status:'cancelled'}}}
    const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);return {status:'saved'}}},
  dictation:null
};
/* ---- Anmeldung ---- */
let ready0;const authed=new Promise(r=>ready0=r);const ready=()=>{window.__me=pb.authStore.record;ready0()};
const css=`#login{position:fixed;inset:0;z-index:100;background:#F5F7F9;border-top:8px solid #002D67;display:grid;place-items:center;padding:20px}
#login form{background:#fff;color:#232323;border-radius:8px;padding:32px 28px;width:min(420px,100%);display:grid;gap:14px;box-shadow:0 4px 24px rgba(0,30,70,.12)}
#login .lg{height:40px;width:auto;justify-self:start;margin-bottom:6px}
#login h1{margin:0;font:700 28px/1.15 var(--display,Mukta,sans-serif);color:#002D67}#login p{margin:0;color:#5A5F66;font-size:16px}
#login input{min-height:48px;border:1px solid #C9D1DC;border-radius:6px;padding:8px 14px;font-size:17px;width:100%;box-sizing:border-box;background:#fff;color:#232323}
#login input:focus{outline:2px solid #0066B3;outline-offset:0;border-color:#0066B3}
#login button{min-height:48px;border:0;border-radius:999px;background:#0066B3;color:#fff;font-weight:600;font-size:17px}
#login button:hover{background:#004F8C}
#login .lnk{background:none;color:#0066B3;text-decoration:underline;font-size:16px;min-height:44px}
#login .lnk:hover{background:none;color:#004F8C}
#login .err.ok{color:#0F5C36}
#login .err{color:#c62828;font-weight:600;min-height:1em}
#login .hw{justify-self:start;padding:5px 12px 4px;border-radius:6px;background:#FFE8D6;color:#8A3A00;font-weight:700;font-size:14px;letter-spacing:.06em;text-transform:uppercase}
#login .hw.echt{background:#D9F2E3;color:#0F5C36}`;
function showLogin(msg){const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
  const d=document.createElement('div');d.id='login';d.innerHTML=`<form><img class="lg" src="logo-vbmh.png" alt="Volksbank Mittelhessen"><h1>VBMH-Bauabnahme</h1>${window.BA_HINWEIS?`<span class="hw${window.BA_ECHT?' echt':''}">${String(window.BA_HINWEIS).replace(/[<>&]/g,'')}</span>`:''}<p>Bitte anmelden</p><input id="lgE" type="email" autocomplete="username" placeholder="E-Mail" required><input id="lgP" type="password" autocomplete="current-password" placeholder="Passwort" required><div class="err" id="lgX"></div><button>Anmelden</button><button type="button" class="lnk" id="lgV">Passwort vergessen?</button></form>`;
  document.body.appendChild(d);if(msg)d.querySelector('#lgX').textContent=msg;
  const say=(t,ok)=>{const x=d.querySelector('#lgX');x.textContent=t;x.classList.toggle('ok',!!ok)};
  /* Absichtlich dieselbe Meldung für bekannte und unbekannte Adressen, damit niemand Zugänge erraten kann */
  d.querySelector('#lgV').onclick=async ev=>{const m=d.querySelector('#lgE'),v=ev.currentTarget;if(!m.value.trim()||!m.checkValidity()){say('Bitte oben zuerst deine E-Mail-Adresse eintragen.');m.focus();return}
    v.disabled=true;say('');
    try{await pb.collection('users').requestPasswordReset(m.value.trim());say('Falls es für diese Adresse einen Zugang gibt, ist eine Mail mit einem Link unterwegs. Bitte auch im Spam-Ordner nachsehen.',true)}
    catch(e){say(e.status===0?'Server nicht erreichbar – bitte Verbindung prüfen.':e.status===429?'Zu viele Versuche. Bitte warte ein paar Minuten.':'Die Mail konnte nicht angefordert werden. Bitte wende dich an den Administrator.')}
    setTimeout(()=>{v.disabled=false},8000)};
  d.querySelector('form').onsubmit=async ev=>{ev.preventDefault();const b=d.querySelector('button');b.disabled=true;say('');
    try{await pb.collection('users').authWithPassword(d.querySelector('#lgE').value.trim(),d.querySelector('#lgP').value);d.remove();ready()}
    catch(e){d.querySelector('#lgX').textContent=e.status===0?'Server nicht erreichbar – bitte Verbindung prüfen.':e.status===400?'E-Mail oder Passwort falsch.':'Der Server antwortet nicht richtig (Fehler '+e.status+'). Bitte später erneut versuchen.';b.disabled=false}}}
window.__logout=()=>{pb.authStore.clear();location.reload()};
const start=()=>{if(pb.authStore.isValid)pb.collection('users').authRefresh().then(()=>ready()).catch(e=>{if(e.status===0){ready()}else{pb.authStore.clear();showLogin()}});else showLogin()};
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start):start();
window.claude={use:n=>authed.then(()=>ns[n]??null)};
})();
