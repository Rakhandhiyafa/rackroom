/* ============================================================================
   rackroom — the profile circle on the landing page: sign in, or see your
   stats and progress. Shown only when js/config.js is filled in. It reads the
   account and this browser and shows both together; it never writes progress,
   the game does that (account.js). Names are set with textContent.
============================================================================ */
"use strict";
const RANK_AT=[[0,'Intern'],[150,'Junior Operator'],[600,'Operator'],[1500,'Senior Operator'],[2600,'Engineer'],[3900,'Senior Engineer'],[5400,'Principal SRE'],[7000,'NOC Legend']];   // RANKS of app.js
const ME_SAY={ open:['Your profile','Profilmu'], openAs:['Your profile: ','Profilmu: '], with:['Continue with ','Lanjut dengan '], wait:['Loading your account…','Memuat akunmu…'],
  offline:['The account cannot be reached right now. This is the progress in this browser.','Akun sedang tidak bisa dihubungi. Ini progres di browser ini.'], failed:['Signing in did not work. Try again.','Gagal masuk. Coba lagi.'], expired:['Your session ended. Sign in again.','Sesimu berakhir. Masuk lagi.'], file:['Signing in only works on the website, not on a copy opened from a folder.','Masuk hanya bisa di situs web, bukan di salinan yang dibuka dari folder.'],
  next:['{n} XP to {rank}','{n} XP lagi ke {rank}'], top:['Highest rank','Pangkat tertinggi'], labs:['{a} of {b} labs','{a} dari {b} lab'], exam:['exam {time}','ujian {time}'], noexam:['exam open','ujian belum'], best:['Best pager shift: {n} points','Shift pager terbaik: {n} poin'], start:['Start your first lab','Mulai lab pertamamu'], go:['Continue playing','Lanjut bermain'] };

/* what the account and this browser know together. tracks: [[role, lab ids]]; local progress counts only if it is this player's */
function profileStats(tracks,here,far,mine,epoch){
  const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{}, H=obj(here), F=obj(far), theirs=+F.epoch||0, S=[];
  if(far&&theirs>=epoch) S.push(F); if(mine&&!(far&&theirs>epoch&&mine==='owner')) S.push(H);                 // progress wiped on one side does not come back
  const ids=new Set(tracks.flatMap(t=>t[1])), done=new Set(), aw={}, exams={}; let best=0;
  S.forEach(s=>{ (Array.isArray(s.completed)?s.completed:[]).forEach(id=>{ if(ids.has(id)) done.add(id); });
    Object.entries(obj(s.awards)).forEach(([k,v])=>{ if((v===25||v===15)&&ids.has(k.split(':')[0])) aw[k]=Math.max(v,aw[k]||0); });
    tracks.forEach(([r])=>{ const time=obj(obj(s.exams)[r]).time; if(typeof time==='number'&&time>0&&!(exams[r]<=time)) exams[r]=time; });
    const p=obj(s.pager).score; if(typeof p==='number'&&p>best&&p<=3000) best=Math.round(p); });
  const xp=Object.values(aw).reduce((a,b)=>a+b,0)+100*done.size, k=RANK_AT.filter(r=>xp>=r[0]).length-1, next=RANK_AT[k+1];
  return { done:[...done], all:ids.size, xp, rank:RANK_AT[k][1], next:next?{left:next[0]-xp,rank:next[1],part:(xp-RANK_AT[k][0])/(next[0]-RANK_AT[k][0])}:null, best, tracks:tracks.map(([role,L])=>({role,n:L.filter(id=>done.has(id)).length,all:L.length,exam:exams[role]||0})) };
}

if(Cloud.on()){ const btn=$('#me'), box=$('#mePanel'), say=(k,v)=>L(ME_SAY[k]).replace(/\{(\w+)\}/g,(m,x)=>v[x]), put=(tag,cls,text)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(text!==undefined) e.textContent=text; return e; };
  const TR=$$('.track').map(s=>[$(`.jump a[href="#${s.id}"] b`).textContent,[...s.querySelectorAll('.cabinet li')].map(li=>li.dataset.lab),s.className.match(/t-\w+/)[0]]);
  let far=null, admin=false, note='', busy=false;
  const open=on=>{ box.hidden=!on; btn.setAttribute('aria-expanded',String(on)); if(on&&document.documentElement.classList.contains('nav-open')) $('#menu').click(); };
  const logins=to=>(Cloud.canSignIn()?CLOUD.providers:[]).map((p,i)=>{ const b=put('button',i?'btn':'btn primary',L(ME_SAY.with)+Cloud.label(p)); b.type='button'; b.onclick=()=>Cloud.signIn(p,to); return b; });
  function draw(){
    const me=Cloud.user(); btn.classList.toggle('in',!!me); $('#meInitial').textContent=me?(Array.from(me.name.trim())[0]||'?').toUpperCase():''; btn.setAttribute('aria-label',me?L(ME_SAY.openAs)+me.name:L(ME_SAY.open));
    $('#meOut').hidden=!!me; $('#meIn').hidden=!me; const why=note||(!me&&!Cloud.canSignIn()?'file':''); $('#meNote').hidden=!why; $('#meNote').textContent=why?L(ME_SAY[why]):'';
    if(!me) return void $('#meLogin').replaceChildren(...logins());
    const own=Cloud.get('rackroom.owner'), st=profileStats(TR,readSave(),far,!own?'guest':own===me.id?'owner':'',+Cloud.get('rackroom.epoch')||0);
    $('#meName').textContent=me.name; $('#meMail').textContent=me.email; $('#meRank').textContent=st.rank; $('#meXp').textContent=st.xp+' XP'; $('#meBar').style.setProperty('--p',st.next?st.next.part:1); $('#meNext').textContent=st.next?say('next',{n:st.next.left,rank:st.next.rank}):L(ME_SAY.top);
    $('#meLabs').textContent=say('labs',{a:st.done.length,b:st.all}); $('#meTracks').replaceChildren(...st.tracks.map((x,i)=>{ const li=put('li',TR[i][2]), bar=put('span','bar'); bar.style.setProperty('--p',x.n/x.all);
      li.append(put('b','',x.role),put('span','n',x.n+'/'+x.all),bar,put('span','ex'+(x.exam?' ok':''),x.exam?say('exam',{time:Math.floor(x.exam/60)+':'+String(Math.floor(x.exam%60)).padStart(2,'0')}):L(ME_SAY.noexam))); return li; }));
    $('#meBest').hidden=!st.best; $('#meBest').textContent=st.best?say('best',{n:st.best}):''; $('#meGo').textContent=L(ME_SAY[st.xp?'go':'start']); $('#meAdmin').hidden=!admin;
    showProgress(st.done);
  }
  async function load(){
    if(busy) return; if(!Cloud.user()) return draw(); busy=true; if(!far) note='wait'; draw();
    try{ const r=await Cloud.rpc('rr_me'); far=r&&r.save||{}; admin=!!(r&&r.admin); note=''; }catch(e){ note=e.code==='expired'?'expired':'offline'; if(note==='expired'){ far=null; admin=false; } } busy=false; draw();
  }
  btn.onclick=()=>{ open(box.hidden); if(!box.hidden){ load(); box.focus({preventScroll:true}); } };
  $('#meLeave').onclick=async()=>{ await Cloud.signOut(); far=null; admin=false; note=''; applyLang(lang); btn.focus(); };
  addEventListener('keydown',e=>{ if(e.key==='Escape'&&!box.hidden){ open(false); btn.focus(); } }); addEventListener('click',e=>{ if(!box.hidden&&e.target.isConnected&&!e.target.closest('#mePanel,#me')) open(false); });
  document.addEventListener('rr:lang',draw); addEventListener('pageshow',e=>{ if(e.persisted){ ask.close(); load(); } });
  /* on the way into the game: offer to sign in, once per visit. Playing as a guest is always possible */
  const ask=$('#ask'), GUEST='rackroom.guest', guest=()=>{ try{ return sessionStorage.getItem(GUEST); }catch(e){ return '1'; } };
  document.addEventListener('click',e=>{ const a=e.target.closest('a[href^="play.html"]');
    if(!a||ask.contains(a)||e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||Cloud.user()||!Cloud.canSignIn()||navigator.onLine===false||guest()) return;
    e.preventDefault(); const to=a.getAttribute('href'); $('#askGuest').href=to; $('#askLogin').replaceChildren(...logins(to)); open(false); ask.showModal(); });
  $('#askGuest').onclick=()=>{ try{ sessionStorage.setItem(GUEST,'1'); }catch(e){} }; $('#askX').onclick=()=>ask.close(); ask.onclick=e=>{ if(e.target===ask) ask.close(); };
  document.documentElement.classList.add('has-me'); btn.hidden=false;
  Cloud.finish().then(back=>{ if(back==='failed') note='failed'; if(back) open(true); if(note) draw(); else load(); });
}
