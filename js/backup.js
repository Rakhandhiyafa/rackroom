/* ============================================================================
   rackroom — take your progress to another browser
   localStorage belongs to one address in one browser. A backup is a JSON file
   with the save and every unfinished lab. Importing merges: nothing that is
   already here is lost. The file may come from anyone, so every value is checked
   before it is used, and unknown names are dropped.
============================================================================ */
"use strict";
const BAK_V=1, BAK_MAX=8*1024*1024;
const okTime=n=>typeof n==='number'&&isFinite(n)&&n>0;
const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
/* keeps only what the game knows; used for the save in this browser and for files */
function cleanExams(x){ const R={}; if(isObj(x)) TRACKS.forEach(([r])=>{ const e=Object.hasOwn(x,r)&&x[r]; if(isObj(e)&&okTime(e.time)) R[r]={time:Math.round(e.time),at:okTime(e.at)?e.at:0}; }); return R; }
function cleanLog(x){ const R={}; if(isObj(x)) MISSIONS.forEach(m=>{ const e=Object.hasOwn(x,m.id)&&x[m.id]; if(isObj(e)&&okTime(e.at)) R[m.id]={at:e.at,hints:Math.max(0,Math.min(99,Math.floor(+e.hints)||0))}; }); return R; }
const snapIds=()=>[...MISSIONS.map(m=>m.id),...EXAMS.map(e=>e.id),'sandbox'];
function snapUsable(s){
  if(!isObj(s)||s.v!==SNAP_V||!isObj(s.devices)||!isObj(s.devices[s.activeId])||!Array.isArray(s.lines)||!Array.isArray(s.met)||!isObj(s.events)||!Array.isArray(s.cmds)||!okTime(s.elapsed+1)) return false;
  if(!Object.values(s.devices).every(d=>isObj(d)&&['linux','cisco'].includes(d.kind)&&typeof d.hostname==='string'&&isObj(d.interfaces))) return false;
  return !s.net||(isObj(s.net.pos)&&Object.values(s.net.pos).every(p=>Array.isArray(p)&&p.every(n=>typeof n==='number')));
}
function exportData(){
  persist(); const labs={}; snapIds().forEach(id=>{ let s=null; try{ s=localStorage.getItem(SNAP_KEY+id); }catch(e){} s=s||sessions[id]; if(s) try{ const x=JSON.parse(s); if(!x.missionDone) labs[id]=x; }catch(e){} });
  return { app:'rackroom', v:BAK_V, at:new Date().toISOString(), save:{completed:[...world.completed],awards:world.awards,pager:world.pagerBest||null,exams:world.exams,log:world.log}, labs };
}
/* → {err} or {labs, open}: how many finished labs and unfinished ones were added */
function importData(text){
  let x; try{ x=JSON.parse(text); }catch(e){ return {err:'bak_bad'}; } if(!isObj(x)||x.app!=='rackroom'||!isObj(x.save)) return {err:'bak_bad'}; if(!(x.v<=BAK_V)) return {err:'bak_new'};
  const s=x.save, ids=new Set(MISSIONS.map(m=>m.id)), had=world.completed.size, A=isObj(s.awards)?s.awards:{};
  (Array.isArray(s.completed)?s.completed:[]).forEach(id=>{ if(ids.has(id)) world.completed.add(id); });
  MISSIONS.forEach(m=>m.objectives.forEach(o=>{ const k=m.id+':'+o.id, v=Object.hasOwn(A,k)&&A[k]; if([XP_FULL,XP_REVEALED].includes(v)) world.awards[k]=Math.max(v,world.awards[k]||0); }));
  if(isObj(s.pager)&&okTime(s.pager.score)&&s.pager.score<=3000&&(!world.pagerBest||s.pager.score>world.pagerBest.score)) world.pagerBest={score:Math.round(s.pager.score)};
  Object.entries(cleanExams(s.exams)).forEach(([r,e])=>{ if(!world.exams[r]||e.time<world.exams[r].time) world.exams[r]=e; });
  Object.entries(cleanLog(s.log)).forEach(([id,e])=>{ if(!world.log[id]||e.at>world.log[id].at) world.log[id]=e; });
  let open=0; const L=isObj(x.labs)?x.labs:{}, now=liveId(), touched=world.cmds.length>0;
  snapIds().forEach(id=>{ if(!Object.hasOwn(L,id)||sessions[id]||(id===now&&touched)||!snapUsable(L[id])) return; sessions[id]=JSON.stringify(L[id]); storeSnap(id,sessions[id]); open++; });
  syncXP(); save(); return { labs:world.completed.size-had, open };
}
function wireBackup(){
  const say=(k,vars,bad)=>{ const m=$('#bakMsg'); m.textContent=t(k,vars); m.className='note bak-msg'+(bad?' bad':''); };
  $('#bakBtn').onclick=()=>{ $('#bakMsg').textContent=''; $('#bakDlg').showModal(); };
  $('#bakSave').onclick=()=>{ const a=el('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(exportData())],{type:'application/json'})); a.download=`rackroom-${new Date().toISOString().slice(0,10)}.json`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000); say('bak_saved',{file:a.download}); };
  $('#bakLoad').onclick=()=>$('#bakFile').click();
  $('#bakFile').onchange=e=>{ const f=e.target.files&&e.target.files[0]; e.target.value=''; if(!f) return; if(f.size>BAK_MAX) return say('bak_bad',null,true);
    f.text().then(s=>{ const r=importData(s); if(r.err) return say(r.err,null,true); renderAll(); say(r.labs||r.open?'bak_done':'bak_same',{a:r.labs,b:r.open}); const id=liveId(); if(id&&sessions[id]&&!world.cmds.length) resumeSnap(id); },()=>say('bak_bad',null,true)); };
}

/* ------------------------------ practise again --------------------------- */
const DAY_MS=864e5, STALE_DAYS=14;
/* finished labs worth another round: many hints first, then the ones played longest ago */
function practiceList(now){
  return MISSIONS.filter(m=>world.completed.has(m.id)&&!(world.mission===m)).map(m=>{ const L=world.log[m.id], days=L?Math.floor((now-L.at)/DAY_MS):0, told=m.objectives.filter(o=>world.awards[m.id+':'+o.id]===XP_REVEALED).length;
    if(L?L.hints>=3:told>=2) return {m,rank:1000+(L?L.hints:told*3),why:L?t('pr_hints',{n:L.hints}):t('pr_told',{n:told})}; if(days>=STALE_DAYS) return {m,rank:Math.min(days,999),why:t('pr_days',{n:days})}; return null; })
    .filter(Boolean).sort((a,b)=>b.rank-a.rank).slice(0,3);
}
function renderPractice(){
  const box=$('#practice'), L=practiceList(Date.now()); box.hidden=!L.length; box.replaceChildren(); if(!L.length) return;
  const row=el('div','pr-row'); L.forEach(({m,why})=>{ const b=btn('','lab',()=>{ $('#mapDlg').close(); guardShift(()=>openLab(MISSIONS.indexOf(m))); }), x=el('span','meta'); x.append(put('span','nm',labText(m).title),put('span','st',`${m.role} · ${why}`)); b.appendChild(x); row.appendChild(b); });
  box.append(put('h3','',t('pr_title')),row);
}
