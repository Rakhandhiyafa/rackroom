/* ============================================================================
   rackroom — accounts in the game. Optional: without js/config.js filled in,
   nothing here shows or sends anything.
   localStorage stays the working copy, so the game never waits for the network.
   Every sync reads the account, merges both ways with the rules of a backup
   (nothing finished is ever lost) and writes the result back.
============================================================================ */
"use strict";
const ACC={ state:'idle', at:0, last:'', timer:0, busy:null, lab:'', done:null, admin:false };
const OWNER='rackroom.owner', EPOCH='rackroom.epoch', VISIT='rackroom.visit', NOCOUNT='rackroom.nocount';
const epoch=()=>+Cloud.get(EPOCH)||0;
/* wiping the progress starts a new epoch, so the old progress cannot come back from the account or another device */
const accountData=()=>({ v:2, epoch:epoch(), completed:[...world.completed].sort(), awards:world.awards, exams:world.exams, log:world.log, pager:world.pagerBest||null, xp:world.xp });
const canon=x=>JSON.stringify(x,(k,v)=>isObj(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:1)):v);
const hasProgress=()=>!!(world.completed.size||Object.keys(world.awards).length||Object.keys(world.exams).length||world.pagerBest);
function wipeProgress(){ world.completed=new Set(); world.awards={}; world.pagerBest=null; world.exams={}; world.log={}; dropAllSnaps(); world.cmds=[]; world.rank=undefined; syncXP(); }

function syncAccount(){ return ACC.busy=ACC.busy||doSync().finally(()=>{ ACC.busy=null; }); }
async function doSync(){
  const me=Cloud.user(); if(!me||ACC.state==='other') return; clearTimeout(ACC.timer); ACC.timer=0;
  const owner=Cloud.get(OWNER); if(owner&&owner!==me.id&&hasProgress()){ accountState('other'); $('#accDlg').showModal(); return; }
  accountState('busy');
  try{
    const r=await Cloud.rpc('rr_me'), far=r&&isObj(r.save)?r.save:null, theirs=far&&+far.epoch||0; ACC.admin=!!(r&&r.admin);
    if(Cloud.user()?.id!==me.id) return accountState('idle');
    if(far&&theirs>=epoch()){                                         // an older epoch in the account was wiped here since
      if(theirs>epoch()&&owner===me.id&&hasProgress()){ wipeProgress(); Cloud.put(EPOCH,String(theirs)); save(); loadMission(0); }
      Cloud.put(EPOCH,String(theirs)); importData(JSON.stringify({app:'rackroom',v:1,save:far}));
    }
    Cloud.put(OWNER,me.id); const mine=accountData(), text=canon(mine);
    if(!far||canon(far)!==text) await Cloud.rpc('rr_save',{p_save:mine});
    ACC.last=text; ACC.at=Date.now(); renderAll(); accountState('ok'); if(canon(accountData())!==text) accountTouch();
  }catch(e){ accountState(e.code==='expired'?'expired':e.code==='refused'?'error':'offline'); }
}
/* called after every save: a changed progress is sent a moment later, a newly opened or finished lab is counted */
function accountTouch(){
  if(!Cloud.on()||!ACC.done) return;
  const id=liveId(); if(id&&id!==ACC.lab){ ACC.lab=id; countLab(id,false); } world.completed.forEach(m=>{ if(!ACC.done.has(m)){ ACC.done.add(m); countLab(m,true); } });
  if(Cloud.user()&&ACC.state!=='other'&&!ACC.timer&&canon(accountData())!==ACC.last) ACC.timer=setTimeout(()=>{ ACC.timer=0; syncAccount(); },4000);
}
const counting=()=>!Cloud.get(NOCOUNT)&&!navigator.globalPrivacyControl&&navigator.doNotTrack!=='1';
function countLab(lab,done){
  if(!counting()||!(window.crypto&&crypto.randomUUID)) return; let v=Cloud.get(VISIT); if(!v){ v=crypto.randomUUID(); Cloud.put(VISIT,v); }
  Cloud.rpc('rr_ping',{p_visit:v,p_lab:lab,p_done:done,p_lang:LANG}).catch(()=>{});
}
/* wiping while signed in wipes the account too */
function accountReset(){ if(Cloud.user()){ Cloud.put(EPOCH,String(Date.now())); syncAccount(); } }

/* --------------------------------- dialog -------------------------------- */
function accountState(s){ ACC.state=s; renderAccount(); }
function renderAccount(){
  if(!Cloud.on()) return; const me=Cloud.user(), other=ACC.state==='other';
  ['#accBtn','#accBtn2'].forEach(b=>{ $(b).hidden=false; $(b).textContent=me?t('acc_title'):t('acc_in'); }); $('#accBtn').classList.toggle('on',!!me);
  $('#accOut').hidden=!!me; $('#accIn').hidden=!me||other; $('#accOther').hidden=!other;
  $('#accWhy').textContent=ACC.state==='failed'||ACC.state==='expired'?t('acc_'+ACC.state):Cloud.canSignIn()?'':t('acc_nohere'); $('#accWhy').hidden=!$('#accWhy').textContent; $('#accLogin').hidden=!Cloud.canSignIn(); [...$('#accLogin').children].forEach((b,i)=>{ b.textContent=t('acc_with',{name:Cloud.label(CLOUD.providers[i])}); });
  if(me){ $('#accName').textContent=me.name; $('#accMail').textContent=me.email; const st=$('#accState'); st.className='acc-state '+ACC.state; st.textContent=t({busy:'acc_busy',ok:'acc_ok',offline:'acc_offline',error:'acc_error'}[ACC.state]||'acc_busy',{time:new Date(ACC.at).toLocaleTimeString(LANG==='id'?'id-ID':'en-GB',{hour:'2-digit',minute:'2-digit'})}); $('#accAdmin').hidden=!ACC.admin; }
  $('#accCount').checked=!Cloud.get(NOCOUNT);
}
function openAccount(){ $('#mapDlg').close(); renderAccount(); $('#accDlg').showModal(); }
async function leaveAccount(){
  if(ACC.state!=='other'){ await syncAccount(); if(ACC.state!=='ok'&&canon(accountData())!==ACC.last) return toast(t('acc_unsaved')); }
  await Cloud.signOut(); ACC.last=''; ACC.admin=false; accountState('idle');
}
function wireAccount(){
  $('#accBtn').onclick=openAccount; $('#accBtn2').onclick=openAccount;
  CLOUD.providers.forEach((p,i)=>$('#accLogin').appendChild(btn(t('acc_with',{name:Cloud.label(p)}),i?'btn':'btn primary',()=>Cloud.signIn(p))));
  $('#accSync').onclick=()=>syncAccount(); $('#accLeave').onclick=()=>leaveAccount().then(()=>{ if(!Cloud.user()) toast(t('acc_out')); });
  $('#accDelete').onclick=()=>confirmDialog(t('acc_del_q'),t('acc_del_b'),t('acc_del'),async()=>{ try{ await Cloud.rpc('rr_delete_me'); }catch(e){ return toast(t('acc_del_no')); } [OWNER,EPOCH,VISIT].forEach(k=>Cloud.put(k,null)); await Cloud.signOut(); ACC.last=''; ACC.lab=liveId()||''; accountState('idle'); toast(t('acc_del_done')); },true);
  /* the progress here belongs to another account: replace it, or sign out again */
  $('#accUse').onclick=()=>{ wipeProgress(); [OWNER,EPOCH,VISIT].forEach(k=>Cloud.put(k,null)); save(); loadMission(0); ACC.done=new Set(); accountState('idle'); syncAccount(); };
  $('#accKeep').onclick=()=>leaveAccount().then(()=>$('#accDlg').close());
  $('#accCount').onchange=e=>{ const v=Cloud.get(VISIT); if(e.target.checked) Cloud.put(NOCOUNT,null); else{ Cloud.put(NOCOUNT,'1'); Cloud.put(VISIT,null); if(v) Cloud.rpc('rr_forget',{p_visit:v}).catch(()=>{}); } };
}
/* at the end of boot(): never in the hidden frame of the landing page, which has no boot */
async function bootAccount(){
  if(!Cloud.on()) return; ACC.done=new Set(world.completed); wireAccount(); renderAccount();
  const back=await Cloud.finish(); if(back==='failed'){ accountState('failed'); $('#accDlg').showModal(); } else if(back==='in') toast(t('acc_hello',{name:Cloud.user().name}));
  accountTouch(); await syncAccount();
  addEventListener('online',()=>syncAccount()); document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){ if(Date.now()-ACC.at>300000) syncAccount(); return; }
    const me=Cloud.user(); if(!ACC.timer||!me||Cloud.get(OWNER)!==me.id) return;             // leaving with something unsent
    const mine=accountData(); Cloud.rpc('rr_save',{p_save:mine},{now:true}).then(()=>{ ACC.last=canon(mine); },()=>{}); });
}
