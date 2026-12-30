/* ============================================================================
   rackroom — admin page. The database decides who may see this: rr_admin()
   answers only accounts listed in rr_admins. Names come from other people, so
   everything is set with textContent.
============================================================================ */
"use strict";
const ID={ skip:'Langsung ke isi', play:'Main', h:'Siapa yang bermain', reload:'Muat ulang', h_days:'Pemain baru per hari', s_days:'30 hari terakhir, dihitung per browser, dengan dan tanpa akun.', as_table:'Tampilkan sebagai tabel', day:'Hari', newp:'Pemain baru',
  h_labs:'Di mana orang berhenti', s_labs:'Lab yang dibuka tetapi tidak diselesaikan tampil paling atas.', lab:'Lab', opened:'Dibuka', finished:'Selesai', rate:'Selesai, dalam persen', h_users:'Akun', find:'Cari nama atau email', player:'Pemain', via:'Masuk dengan', joined:'Bergabung', seen:'Terakhir terlihat', labs:'Lab', last:'Lab terakhir',
  honest:'Progres dilaporkan oleh browser pemain sendiri, jadi orang yang paham teknis bisa memalsukannya. Pakai untuk melihat perkembangan pemain, bukan sebagai bukti.' };
const SAY={ off:['Accounts are not set up yet. Fill in js/config.js first; docs/ACCOUNTS.md explains how.','Akun belum diatur. Isi js/config.js dulu; caranya ada di docs/ACCOUNTS.md.'], file:['This page only works on the website, not from a folder.','Halaman ini hanya berfungsi di situs web, bukan dari folder.'], login:['Sign in with your admin account.','Masuk dengan akun adminmu.'], failed:['Signing in did not work. Try again.','Gagal masuk. Coba lagi.'],
  wait:['Loading…','Memuat…'], refused:['This account is not an admin. docs/ACCOUNTS.md shows how to add it.','Akun ini bukan admin. Cara menambahkannya ada di docs/ACCOUNTS.md.'], offline:['The server cannot be reached. Try again in a moment.','Server tidak bisa dihubungi. Coba lagi sebentar lagi.'], out:['Sign out','Keluar'], again:['Try again','Coba lagi'], with:['Continue with ','Lanjut dengan '],
  users:['accounts','akun'], guests:['players without an account','pemain tanpa akun'], week:['active in the last 7 days','aktif 7 hari terakhir'], done:['labs finished','lab diselesaikan'], none:['No account matches.','Tidak ada akun yang cocok.'], empty:['Nobody has signed in yet.','Belum ada yang masuk.'], nolabs:['No lab has been opened yet.','Belum ada lab yang dibuka.'], never:['none','belum ada'] };
const L=k=>SAY[k][lang==='id'?1:0], loc=()=>lang==='id'?'id-ID':'en-GB', num=n=>(+n||0).toLocaleString(loc());
const node=(tag,cls,text)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(text!==undefined) e.textContent=text; return e; };
const day=(iso,opt)=>{ const d=new Date(iso); return isNaN(d)?'':d.toLocaleDateString(loc(),opt||{day:'numeric',month:'short',year:'numeric'}); };
let state='wait', D=null;

function show(s){ state=s; draw(); }
function draw(){
  $('#data').hidden=state!=='ok'; $('#gate').hidden=state==='ok'; $('#reload').hidden=state!=='ok'; if(state==='ok') return drawData();
  $('#msg').textContent=L(state); const box=$('#login'), add=(text,cls,fn)=>{ const b=node('button',cls,text); b.type='button'; b.onclick=fn; box.append(b); }; box.replaceChildren();
  if(state==='login'||state==='failed') CLOUD.providers.forEach((p,i)=>add(L('with')+Cloud.label(p),i?'btn':'btn primary',()=>Cloud.signIn(p)));
  if(state==='offline') add(L('again'),'btn primary',load); if(state==='refused') add(L('out'),'btn',()=>Cloud.signOut().then(()=>show('login')));
}
function drawData(){
  $('#nums').replaceChildren(...['users','guests','week','done'].map(k=>{ const d=node('div'); d.append(node('dt','',L(k)),node('dd','',num(D.totals[k]))); return d; }));
  const top=Math.max(1,...D.days.map(d=>d.n)), box=$('#days'); box.setAttribute('role','group'); box.setAttribute('aria-label',$('[data-i=h_days]').textContent);
  const plot=node('div','plot'); D.days.forEach(d=>{ const b=node('div','bar'), when=day(d.day,{day:'numeric',month:'long'}); b.tabIndex=0; b.setAttribute('role','img'); b.setAttribute('aria-label',when+': '+num(d.n)); b.style.setProperty('--h',d.n/top); b.append(node('i'),node('span','tip',when+': '+num(d.n))); plot.append(b); });
  const axis=node('div','axis'); axis.append(node('span','',day(D.days[0].day,{day:'numeric',month:'short'})),node('span','',day(D.days[D.days.length-1].day,{day:'numeric',month:'short'}))); box.replaceChildren(node('span','max',num(top)),plot,axis);
  $('#daysT').replaceChildren(...[...D.days].reverse().map(d=>row([day(d.day)],[num(d.n),'n'])));
  const labs=[...D.labs].sort((a,b)=>(b.opened-b.done)-(a.opened-a.done)||b.opened-a.opened);
  $('#labs').replaceChildren(...(labs.length?labs.map(l=>{ const p=l.opened?Math.round(l.done/l.opened*100):0, r=row([l.lab,'mono'],[num(l.opened),'n'],[num(l.done),'n'],['','rate']), m=node('span','meter'); m.style.setProperty('--p',p/100); r.lastChild.append(m,node('span','',p+'%')); return r; }):[row([L('nolabs')])])); drawUsers();
}
function row(...cells){ const r=node('tr'); cells.forEach(([text,cls])=>r.append(node('td',cls||'',text))); return r; }
function drawUsers(){
  const q=$('#find').value.trim().toLowerCase(), U=D.users.filter(u=>!q||((u.name||'')+' '+(u.email||'')).toLowerCase().includes(q));
  $('#users').replaceChildren(...U.map(u=>{ const r=row(['','who'],[Cloud.label(u.provider||'')],[day(u.joined)],[day(u.seen)],[num(u.labs),'n'],[num(u.xp),'n'],[u.last_lab||L('never'),u.last_lab?'mono':'']); r.firstChild.append(node('b','',u.name||u.email||'?'),node('span','',u.email||'')); return r; }));
  $('#none').hidden=!!U.length; $('#none').textContent=L(D.users.length?'none':'empty');
}
async function load(){
  if(!Cloud.on()) return show('off'); if(!Cloud.canSignIn()) return show('file'); if(!Cloud.user()) return show('login');
  $('#reload').disabled=true; if(state!=='ok') show('wait');
  try{ D=await Cloud.rpc('rr_admin'); show('ok'); }catch(e){ show(e.code==='expired'?'login':e.code==='refused'?'refused':'offline'); } $('#reload').disabled=false;
}
$('#find').oninput=drawUsers; $('#reload').onclick=load; pageLang(ID,draw);
Cloud.finish().then(back=>back==='failed'?show('failed'):load());
