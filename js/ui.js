/* ============================================================================
   rackroom — interface
   Panels, lab map, lab summary, dialogs, on-screen terminal keys, language.
============================================================================ */
"use strict";
const ICON={ check:'<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>' };
const btn=(label,cls,fn)=>{ const b=el('button',cls); b.type='button'; b.textContent=label; b.onclick=fn; return b; };
const put=(tag,cls,text)=>{ const e=el(tag,cls); if(text!==undefined) e.textContent=text; return e; };
const TRACKS=[['SysAdmin','role-sys'],['NetEng','role-net'],['Security','role-sec'],['DevOps','role-dev']];
const trackOf=r=>MISSIONS.filter(m=>m.role===r);
const stepOf=m=>`${m.role} ${trackOf(m.role).indexOf(m)+1}/${trackOf(m.role).length}`;   // place in its series
const trackDone=r=>trackOf(r).filter(m=>world.completed.has(m.id)).length;
const trackLevel=r=>{ const a=trackDone(r), b=trackOf(r).length; return !a?0:a===b?3:a/b>=0.5?2:1; };
const isNarrow=()=>window.innerWidth<=980;
const SPLIT='(min-width:700px) and (max-width:980px) and (min-height:760px)', isSplit=()=>matchMedia(SPLIT).matches;   // tablet: two panes, see css/motion.css
const clockText=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;

/* -------------------------------- language ------------------------------- */
function setLang(l,quiet){
  LANG=l==='id'?'id':'en'; document.documentElement.lang=LANG;
  if(!quiet){ save(); applyLang(); renderAll(); }
}
function applyLang(){
  renderAccount();
  document.querySelectorAll('[data-t]').forEach(e=>{ e.textContent=t(e.dataset.t); });
  document.querySelectorAll('[data-t-label]').forEach(e=>{ e.setAttribute('aria-label',t(e.dataset.tLabel)); });
  document.querySelectorAll('#langSeg button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===LANG)));
}

/* --------------------------------- panels -------------------------------- */
function renderAll(){ refreshPrompt(); renderHeader(); renderMission(); renderObjectives(); renderRack(); renderMap(); }
/* the line under the rank fills up towards the next one */
function renderRank(){
  const xp=world.xp, k=RANKS.findIndex(([at])=>at>xp), next=RANKS[k], from=next?RANKS[k-1][0]:0;
  $('#rankBar').style.setProperty('--p',next?(xp-from)/(next[0]-from):1);
  $('#rankStat').setAttribute('title',next?t('rank_next',{n:next[0]-xp,rank:next[1]}):t('rank_top'));
}
function renderHeader(){
  renderRank();
  $('#mapBtnTitle').textContent=world.mission?labText(M()).title:t('labs');
  $('#mapBtnCount').textContent=`${MISSIONS.filter(m=>world.completed.has(m.id)).length}/${MISSIONS.length}`;
  $('#pagerBtn').setAttribute('aria-pressed',String(world.mode==='pager'));
  $('#sandboxBtn').setAttribute('aria-pressed',String(world.mode==='sandbox'));
}
function renderMission(){
  const m=M(), L=labText(m), lab=world.mode==='lab';
  $('#mTitle').textContent=L.title;
  $('#mRole').textContent=lab?stepOf(m):m.role; $('#mRole').className='role-badge '+m.roleCls;
  $('#mBrief').innerHTML=L.brief.map(b=>`<p>${b}</p>`).join('');          // authored copy only, never user input
  $('#briefBox').scrollTop=0;
  $('#objBox').hidden=!m.objectives.length||world.mode==='pager';
  $('#pagerBar').hidden=world.mode!=='pager';
  $('#restartBtn').textContent=t(lab?'restart':world.mode==='sandbox'?'sb_restart':world.mode==='exam'?'ex_restart':'pg_quit');
  $('#nextBtn').textContent=t(lab?'next':'pg_back'); if(!lab) $('#nextBtn').disabled=false;
  $('#nextBtn').hidden=world.mode==='pager';
}
function renderObjectives(fresh){
  const m=M(), L=labText(m), list=$('#objList'); list.replaceChildren(); let done=0, now=world.mode==='lab';   // now: the first open objective is the one to look at
  m.objectives.forEach(o=>{
    const ok=!!o.check(), tier=world.hintLvl[o.id]||0; if(ok) done++;
    const cur=now&&!ok; if(cur) now=false;
    const li=el('li','obj'+(ok?' done':cur?' now':'')+(fresh&&fresh.includes(o.id)?' fresh':'')), box=el('span','box'); box.innerHTML=ICON.check; li.appendChild(box);
    const body=el('div','txt'); body.appendChild(put('span','ot',L.obj(o)));
    if(tier&&!ok) for(let k=1;k<=tier;k++) body.appendChild(put(k===1?'p':'code','hint h'+k,hintBody(o,k)));
    if(!ok&&tier<3&&world.mode==='lab'){
      const pays=!(m.id+':'+o.id in world.awards);
      const b=btn(t('hint_'+(tier+1))+(tier===2&&pays?` (${t('hint_cost',{n:XP_FULL-XP_REVEALED})})`:''),'hint-toggle',()=>{ raiseHint(o); persist(); renderObjectives(); const again=$(`#hb-${o.id}`); if(again) again.focus(); });
      b.id='hb-'+o.id; b.setAttribute('aria-label',b.textContent+': '+L.obj(o)); body.appendChild(b);
    }
    li.appendChild(body); list.appendChild(li);
  });
  const n=m.objectives.length; $('#progBar').style.width=(n?Math.round(done/n*100):0)+'%'; $('#objCount').textContent=n?`${done}/${n}`:'';
  $('#nextBtn').classList.toggle('ready',world.mode==='lab'&&done===n);
}
function flashRack(){ const r=$('#rack'); r.classList.remove('flash'); void r.offsetWidth; r.classList.add('flash'); }
function showPane(p){
  const was=$('#stage').dataset.pane, top=isSplit()&&p==='center'?(was==='right'?'right':'left'):p;   // the terminal is always there on a tablet
  $('#stage').dataset.pane=top;
  document.querySelectorAll('.mobtabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pane===top)));
  if(p==='center'&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('dialog[open]'))) $('#cmd').focus();
}

/* -------------------------------- lab map -------------------------------- */
function renderMap(){
  const wrap=$('#mapTracks'); wrap.replaceChildren(); renderPractice();
  $('#mapCount').textContent=t('map_count',{a:MISSIONS.filter(m=>world.completed.has(m.id)).length,b:MISSIONS.length});
  TRACKS.forEach(([role,cls])=>{
    const labs=trackOf(role), sec=el('section','track '+cls.replace('role','t')), h=el('div','track-h');
    h.append(put('h3','role-text '+cls,role),put('span','track-l',`${t(trackLevel(role)===3&&!examPassed(role)?'lvl_exam':'lvl'+trackLevel(role))} · ${trackDone(role)}/${labs.length}`)); sec.appendChild(h);
    const bar=el('div','prog'), i=el('i'); i.style.width=trackDone(role)/labs.length*100+'%'; bar.appendChild(i); sec.appendChild(bar);
    labs.forEach((m,k)=>{
      const idx=MISSIONS.indexOf(m), isDone=world.completed.has(m.id), here=world.mode==='lab'&&world.mission===m, parked=!!sessions[m.id];
      const b=btn('','lab'+(here?' active':'')+(isDone?' done':''),()=>{ $('#mapDlg').close(); guardShift(()=>openLab(idx)); });
      const tick=el('span','box'); tick.innerHTML=ICON.check;
      const st=here?t('here'):parked?t('in_progress'):isDone?t('done'):'';
      const meta=el('span','meta'); meta.appendChild(put('span','nm',`${k+1}. ${labText(m).title}`)); if(st) meta.appendChild(put('span','st'+(st===t('done')?' only-sr':''),st));   // the green box already says it
      b.append(tick,meta); if(here) b.setAttribute('aria-current','true'); sec.appendChild(b);
    });
    const ex=examOf(role), pass=world.exams[role], here=world.mode==='exam'&&world.mission===ex, b=btn('','lab exam'+(here?' active':'')+(pass?' done':''),()=>{ $('#mapDlg').close(); guardShift(()=>openExam(ex.id)); }), tick=el('span','box'), meta=el('span','meta');
    tick.innerHTML=ICON.check; meta.append(put('span','nm',t('ex_name')),put('span','st',here?t('here'):sessions[ex.id]?t('in_progress'):pass?t('ex_time',{time:clockText(pass.time)}):t('ex_sub'))); b.append(tick,meta); if(here) b.setAttribute('aria-current','true'); sec.appendChild(b);
    wrap.appendChild(sec);
  });
}

/* ------------------------------- lab summary ------------------------------ */
const statCell=(k,v)=>{ const d=el('div','sc'); d.append(put('dt','',k),put('dd','',String(v))); return d; };
function transcript(n){ return world.cmds.slice(0,n).map(c=>c.prompt+c.cmd).join('\n'); }
function appendCard(card){ out().appendChild(card); setTimeout(()=>{ const tm=term(); tm.scrollTop=Math.max(0,card.offsetTop-tm.offsetTop-40); },0); }
function renderSummary(m,fin){
  const c=el('section','summary'), L=labText(m); c.setAttribute('aria-label',t('lab_complete')+': '+L.title);
  const dl=el('dl','stats'); dl.append(statCell(t('sum_time'),clockText(fin.time)),statCell(t('sum_cmds'),fin.cmds),statCell(t('sum_hints'),fin.hints),statCell(t('sum_xp'),'+'+fin.xp)); c.appendChild(dl);
  if(!fin.first) c.appendChild(put('p','note',t('sum_replay')));
  if(L.learned.length){ c.appendChild(put('h3','',t('sum_learned'))); const ul=el('ul'); L.learned.forEach(x=>ul.appendChild(put('li','',x))); c.appendChild(ul); }
  const det=el('details'); det.append(put('summary','',`${t('sum_cmdlist')} (${fin.cmds})`),put('pre','',transcript(fin.cmds))); c.appendChild(det);
  const row=el('div','row'), last=world.current>=MISSIONS.length-1, exam=TRACKS.some(([r])=>r===m.role)&&trackLevel(m.role)===3&&!examPassed(m.role);
  row.append(exam?btn(t('ex_name'),'btn primary',()=>openExam(EXAMS.find(x=>x.role===m.role).id)):last?btn(t('try_pager'),'btn primary',openPagerIntro):btn(t('next'),'btn primary',()=>openLab(world.current+1)),btn(t('sum_copy'),'btn',()=>copyText(transcript(fin.cmds),t('sum_copied'))));
  c.appendChild(row); if(last&&!exam) c.appendChild(put('p','note',t('sum_last')));
  appendCard(c);
}
function copyText(s,msg){
  const ok=()=>toast(msg);
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(ok,()=>legacyCopy(s)&&ok()); else if(legacyCopy(s)) ok();
}
function legacyCopy(s){ const a=el('textarea'); a.value=s; document.body.appendChild(a); a.select(); let r=false; try{ r=document.execCommand('copy'); }catch(e){} a.remove(); return r; }

/* --------------------------------- dialogs ------------------------------- */
function confirmDialog(title,body,okLabel,fn,danger){
  $('#askTitle').textContent=title; $('#askBody').textContent=body;
  const ok=$('#askOk'); ok.textContent=okLabel; ok.className='btn '+(danger?'danger':'primary');
  ok.onclick=()=>{ $('#askDlg').close(); fn(); }; $('#askCancel').onclick=()=>$('#askDlg').close();
  $('#askDlg').showModal(); $('#askCancel').focus();
}
/* leaving a running shift loses it, so ask first */
function guardShift(fn){ if(world.mode==='pager'&&world.pager&&!world.pager.over) confirmDialog(t('pg_leave_q'),t('pg_leave_b'),t('pg_quit'),fn,true); else fn(); }

/* ---------------------------------- wiring ------------------------------- */
const KEYS=[['Tab','tab'],['↑','up'],['↓','down'],['^C','cancel'],['|'],['/'],['-'],['~'],['*'],['"'],["'"],['>'],['&&'],['$']];
function insertAtCaret(i,s){ const a=i.selectionStart??i.value.length, b=i.selectionEnd??a; i.value=i.value.slice(0,a)+s+i.value.slice(b); i.selectionStart=i.selectionEnd=a+s.length; }
function wireUI(input){
  $('#mapBtn').onclick=()=>{ renderMap(); $('#mapDlg').showModal(); };
  document.querySelectorAll('[data-close]').forEach(b=>{ b.onclick=()=>b.closest('dialog').close(); });
  document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{ if(e.target===d) d.close(); }));
  document.querySelectorAll('.mobtabs button').forEach(b=>{ b.onclick=()=>showPane(b.dataset.pane); });
  document.querySelectorAll('#langSeg button').forEach(b=>{ b.onclick=()=>setLang(b.dataset.lang); });
  matchMedia(SPLIT).addEventListener('change',()=>showPane($('#stage').dataset.pane)); wireSwipe();
  $('#openTerm').onclick=()=>showPane('center');
  const mode=f=>()=>{ $('#mapDlg').close(); guardShift(f); };
  $('#pagerBtn').onclick=mode(openPagerIntro); $('#pagerBtn2').onclick=mode(openPagerIntro);
  $('#sandboxBtn').onclick=mode(openSandbox); $('#sandboxBtn2').onclick=mode(openSandbox);
  $('#restartBtn').onclick=()=>{
    if(world.mode==='sandbox') return startSandbox();
    if(world.mode==='pager') return guardShift(()=>openLab(world.current));
    if(world.mode==='exam'){ const id=world.mission.id; return world.missionDone?startExam(id):confirmDialog(t('ex_restart_q'),t('ex_restart_b'),t('ex_restart'),()=>startExam(id)); }
    const go=()=>{ loadMission(world.current); toast(t('restart_done')); };
    if(world.met.size&&!world.missionDone) confirmDialog(t('restart_q'),t('restart_b'),t('restart_ok'),go); else go();
  };
  $('#nextBtn').onclick=()=>{ if(world.mode!=='lab') return openLab(world.current); if(world.current<MISSIONS.length-1) openLab(world.current+1); };
  $('#resetAll').onclick=()=>confirmDialog(t('reset_q'),t(Cloud.user()?'reset_acc':'reset_b'),t('reset_ok'),()=>{
    wipeProgress(); save(); accountReset(); $('#mapDlg').close(); loadMission(0); toast(t('reset_done'));
  },true);
  $('#certBtn').onclick=openCertificate; wireBackup();
  const bar=$('#keybar');
  KEYS.forEach(([label,act])=>{
    const b=btn(label,'key',()=>{
      if(act==='tab') autocomplete(input); else if(act==='up') historyStep(input,-1); else if(act==='down') historyStep(input,1); else if(act==='cancel') cancelLine(input); else insertAtCaret(input,label);
      input.focus();
    });
    b.addEventListener('pointerdown',e=>e.preventDefault());     // keep the on-screen keyboard open
    bar.appendChild(b);
  });
}
