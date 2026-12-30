/* ============================================================================
   rackroom — device state that survives a reload
   Each lab (and the sandbox) is written to its own localStorage key after every
   command: devices, files, objective evidence, hints, transcript and the console
   text. Parking a lab uses the same snapshot, so there is one restore path.
============================================================================ */
"use strict";
const SNAP_V=1, SNAP_KEY='rackroom.lab.v1.', SNAP_LINES=400;
const SNAP_FIELDS=['devices','activeId','events','missionDone','hintLvl','hintsUsed','cmds','earned','fin','net'];
const sessions={};                                   // id → snapshot JSON of every lab that is not on screen
const liveId=()=>(world.mode==='lab'||world.mode==='exam')&&world.mission?world.mission.id:world.mode==='sandbox'?'sandbox':null;

/* Console lines are stored as text runs, never as HTML, and rebuilt with textContent. */
function lineToData(n){
  if(n.className==='summary') return {sum:1};
  if(!n.children.length) return {c:n.className,t:n.textContent};
  return {c:n.className,r:[...n.childNodes].map(k=>[k.textContent,k.className||'',(k.style&&k.style.color)||''])};
}
function dataToLine(x){
  const d=el('div',String(x.c||'line out')); if(!x.r){ d.textContent=x.t||''; return d; }
  x.r.forEach(([s,c,color])=>{ const k=el('span',c); k.textContent=s; if(/^var\(--[a-z-]+\)$/.test(color)) k.style.color=color; d.appendChild(k); }); return d;
}
function takeSnap(maxLines){
  const s={v:SNAP_V,elapsed:Date.now()-world.startedAt,met:[...world.met],hist:world.history.slice(-100)};
  SNAP_FIELDS.forEach(k=>{ s[k]=world[k]; });
  s.lines=[...out().childNodes].filter(n=>!/\bresumed\b/.test(n.className)).slice(-(maxLines||SNAP_LINES)).map(lineToData);
  if(world.editor.open) s.ed={path:world.editor.path,elevated:!!world.editor.elevated,saved:world.editor.saved,val:$('#ed-area').value};
  return JSON.stringify(s);
}
function storeSnap(id,snap){
  try{ localStorage.setItem(SNAP_KEY+id,snap); }
  catch(e){ try{ const s=JSON.parse(snap); s.lines=s.lines.slice(-40); localStorage.setItem(SNAP_KEY+id,JSON.stringify(s)); }catch(e2){ /* storage blocked or full: this tab still works */ } }
}
function dropSnap(id){ delete sessions[id]; try{ localStorage.removeItem(SNAP_KEY+id); }catch(e){} }
function dropAllSnaps(){ snapIds().forEach(dropSnap); }
function persist(){
  const id=liveId(); if(!id||(!world.cmds.length&&!world.editor.open)) return;
  storeSnap(id,takeSnap());
}
/* leaving a lab or the sandbox: keep it, unless it was never touched or is already finished */
function parkLab(){
  const id=liveId(); if(!id) return;
  if(world.editor.open) closeEditor();
  if(!world.cmds.length||world.missionDone){ dropSnap(id); return; }
  sessions[id]=takeSnap(); storeSnap(id,sessions[id]);
}
/* JSON turns every map into a plain object; the ones indexed by player input get their null prototype back */
function reviveDevices(devs){
  const bare=o=>Object.assign(Object.create(null),o);
  Object.values(devs).forEach(d=>{
    if(d.k8s) d.k8s.deployments=bare(d.k8s.deployments);
    (d.repos||[]).forEach(r=>{ r.branches=bare(r.branches); r.remote=bare(r.remote); });
  });
  return devs;
}
function readSnap(id){
  try{ const s=JSON.parse(sessions[id]||''); return s.v===SNAP_V&&s.devices&&s.devices[s.activeId]&&Array.isArray(s.lines)?s:null; }catch(e){ return null; }
}
/* put a stored lab (or sandbox) back on screen; false when there is nothing usable, and the caller starts it clean */
function resumeSnap(id){
  try{ return restoreSnap(id); }catch(e){ dropSnap(id); return false; }   // stored by hand, by an older version, or cut off
}
function restoreSnap(id){
  const s=readSnap(id), i=MISSIONS.findIndex(m=>m.id===id), ex=EXAMS.find(e=>e.id===id);
  if(!s||(id!=='sandbox'&&!ex&&i<0)){ dropSnap(id); return false; }
  leaveModes(); if(world.editor.open) closeEditor();
  if(id==='sandbox'){ world.mode='sandbox'; world.mission=SANDBOX; } else if(ex){ world.mode='exam'; world.mission=ex; } else { world.mode='lab'; world.current=i; world.mission=MISSIONS[i]; }
  reviveDevices(s.devices); SNAP_FIELDS.forEach(k=>{ world[k]=s[k]; });
  world.met=new Set(s.met); world.ask=null; world.startedAt=Date.now()-s.elapsed;
  if(!world.history.length&&Array.isArray(s.hist)){ world.history=s.hist; world.histIdx=s.hist.length; }
  delete sessions[id]; out().replaceChildren();
  s.lines.forEach(x=>{ if(x.sum){ if(world.fin) (ex?examCard:renderSummary)(...(ex?[world.fin]:[world.mission,world.fin])); } else out().appendChild(dataToLine(x)); });
  printLine(t('resumed'),'sys resumed'); renderAll(); check(); scrollDown();
  $('#nextBtn').disabled=!(world.mode!=='lab'||(world.completed.has(id)&&i<MISSIONS.length-1));
  if(s.ed){ openEditor(s.ed.path,s.ed.saved,s.ed.elevated); $('#ed-area').value=s.ed.val; }
  save(); return true;
}
/* play.html#<lab id>, #exam-<track>, #sandbox and #pager come from the landing page. The hash is used once, so a reload resumes normally. */
function takeLink(){
  const id=(location.hash||'').slice(1)||Cloud.goto(); if(!id) return null;
  try{ history.replaceState(null,'',location.pathname+location.search); }catch(e){}
  return id;
}
/* at boot: collect stored labs, then open the linked one, or the one that was on screen */
function bootSessions(){
  snapIds().forEach(id=>{ try{ const s=localStorage.getItem(SNAP_KEY+id); if(s) sessions[id]=s; }catch(e){} });
  const link=takeLink(), li=MISSIONS.findIndex(m=>m.id===link);
  if(li>=0) return openLab(li);
  if(link==='sandbox') return openSandbox();
  if(link==='pager') setTimeout(openPagerIntro,0);
  if(EXAMS.some(e=>e.id===link)) setTimeout(()=>openExam(link),0);
  const at=world.lastOpen, i=MISSIONS.findIndex(m=>m.id===at);
  if(at&&sessions[at]&&resumeSnap(at)){ showPane('center'); return; }
  if(i>=0&&!world.completed.has(at)) return loadMission(i);
  const next=MISSIONS.findIndex(m=>!world.completed.has(m.id)); openLab(next<0?0:next);
}
window.addEventListener('pagehide',persist);
document.addEventListener('visibilitychange',()=>{ if(document.hidden) persist(); });
