/* ============================================================================
   rackroom — the terminal on the landing page
   First paint and the suggested commands come from landing-demo.js (recorded).
   Answers come from the game engine: play.html#embed in a hidden frame, see
   embed.js. Until that frame is ready the recording answers the suggestions,
   and anything else waits for it.
============================================================================ */
"use strict";
const calm=matchMedia('(prefers-reduced-motion: reduce)');
/* commands the engine needs before a scene looks like its recording */
const PREP={ k8s:['cd deploy','kubectl apply -f web.yaml','kubectl scale deployment web --replicas=3'] };
const mk=(tag,cls,text)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(text!==undefined) e.textContent=text; return e; };
const squash=s=>s.trim().replace(/\s+/g,' ');
let at=0, pos=0, solved=false, said=[], recall=[], recallAt=0, prompt='';
const live={ frame:null, up:false, dead:false, n:0, waiting:null };

/* --------------------------------- output -------------------------------- */
function addLine(cls,runs,i){
  const d=mk('div','l '+cls);
  if(typeof runs==='string') d.textContent=runs;
  else runs.forEach(([text,c,color])=>{ const s=mk('span',c==='pr cisco'?'pr ios':c,text); if(/^var\(--[a-z-]+\)$/.test(color||'')) s.style.color=color; d.append(s); });
  if(i!==undefined&&!calm.matches){ d.classList.add('in'); d.style.animationDelay=Math.min(i*24,360)+'ms'; }
  $('#out').append(d);
}
const toEnd=()=>{ $('#out').scrollTop=$('#out').scrollHeight; };
const iosPrompt=p=>!/@/.test(p);
function putRecorded(step,animate){
  addLine('cmd',[[step.p,iosPrompt(step.p)?'pr cisco':'pr'],[step.c,'']]);
  step.o.forEach(([cls,text],i)=>addLine(cls,text,animate?i:undefined));
  if(step.topo) draw(step.topo.box,step.topo.svg); toEnd();
}
/* drawn by the game from its own state; every name in it is escaped there */
function draw(box,svg){ $('#topo').setAttribute('viewBox',box); if($('#topoBase').innerHTML!==svg) $('#topoBase').innerHTML=svg; }
function packet(p){
  if(!p||p.pts.length<2||calm.matches||!$('#topo').animate) return;
  const c=document.createElementNS('http://www.w3.org/2000/svg','circle'); c.setAttribute('r','4.5'); c.setAttribute('class',p.ok?'pk':'pk lost'); $('#topoPackets').append(c);
  const [a,b]=p.pts, half=[(a[0]+b[0])/2,(a[1]+b[1])/2], go=(p.ok?p.pts:[a,half]).map(([x,y])=>({transform:`translate(${x}px,${y}px)`}));
  c.animate(p.ok?[...go,...go.slice(0,-1).reverse()]:[...go,{...go[1],opacity:0}],{duration:p.ok?900:800,easing:p.ok?'linear':'ease-out',iterations:p.ok?2:1}).onfinish=()=>c.remove();
}

/* ---------------------------------- line --------------------------------- */
const asking=()=>!/[#$>] ?$/.test(prompt);                              // a question from the server, such as a passphrase
const suggestion=()=>{ if(asking()) return ''; const s=DEMO[at].steps[pos]; return s?s.c:'help'; };
function drawLine(){
  const v=$('#cmd').value, s=suggestion(); $('#typed').textContent=v; $('#rest').textContent=s.startsWith(v)?s.slice(v.length):v?'':s;
}
function setPrompt(p){ prompt=p; $('#pr').textContent=p; $('#pr').className=iosPrompt(p)?'pr ios':'pr'; drawLine(); }
function sceneText(){
  $('#goal').textContent=L((solved?TXT.wins:TXT.goals)[at]); $('#goalBox').classList.toggle('ok',solved); $('#won').hidden=!solved; $('#how').hidden=solved;
}
function setSolved(v){
  const was=solved; solved=v; sceneText();
  document.dispatchEvent(new CustomEvent('rr:scene',{detail:{at,solved,fresh:v&&!was}}));
}

/* --------------------------------- engine -------------------------------- */
const tell=m=>live.frame.contentWindow.postMessage({rackroom:1,n:++live.n,...m},'*');
function connect(){
  if(live.frame) return;
  const f=live.frame=mk('iframe','engine'); f.src='play.html#embed'; f.tabIndex=-1; f.title='RackRoom engine'; f.setAttribute('aria-hidden','true');
  document.body.append(f);
  setTimeout(()=>{ if(!live.up){ live.dead=true; if(live.waiting!==null){ addLine('sys',L(TXT.offline)); release(); } } },15000);
}
function loadScene(){ live.sync=live.n+1; tell({do:'load',lab:DEMO[at].lab,cmds:[...(PREP[DEMO[at].lab]||[]),...said],lang}); }
function release(){ live.waiting=null; $('#next').classList.remove('busy'); toEnd(); }
window.addEventListener('message',e=>{
  const m=e.data; if(!live.frame||e.source!==live.frame.contentWindow||!m||m.rackroom!==1) return;
  if(m.ready){ live.up=true; live.dead=false; return loadScene(); }
  if(m.n!==live.n) return;                                             // an answer for a scene that is no longer on screen
  if(m.n===live.sync){ draw(m.box,m.svg); setPrompt(m.prompt); if(m.solved!==solved) setSolved(m.solved); if(live.waiting!==null) tell({do:'run',cmd:live.waiting}); return; }
  if(m.cleared) $('#out').replaceChildren();
  m.lines.forEach((x,i)=>addLine(String(x.c||'').replace(/^line\s*/,''),x.r||x.t||'',i));
  draw(m.box,m.svg); setPrompt(m.prompt); packet(m.pulse); release();
  if(m.solved!==solved) setSolved(m.solved);
});
function submit(cmd){
  if(live.waiting!==null) return;
  const step=DEMO[at].steps[pos], asked=!!step&&squash(cmd)===step.c;
  $('#cmd').value=''; if(cmd.trim()){ recall.push(cmd); } recallAt=recall.length;
  if(asked) pos++;
  if(live.up){ said.push(cmd); live.waiting=cmd; tell({do:'run',cmd}); drawLine(); return; }
  if(asked){                                                           // the recording knows this one
    said.push(cmd); putRecorded(step,true); const n=DEMO[at].steps[pos]; setPrompt(n?n.p:step.p); if(!n) setSolved(true); return;
  }
  if(live.dead){ addLine('cmd',[[prompt,iosPrompt(prompt)?'pr cisco':'pr'],[cmd,'']]); addLine('sys',L(TXT.offline)); toEnd(); drawLine(); return; }
  live.waiting=cmd; $('#next').classList.add('busy'); connect(); drawLine();
}
/* no text typed: write the suggestion into the line first, so it is clear what ran */
let typing=0;
function typeAndRun(){
  const s=suggestion(), box=$('#cmd'), v=box.value; clearInterval(typing);
  if(calm.matches||!s.startsWith(v)) return submit(v||s);
  let i=v.length; const step=Math.max(1,Math.round(s.length/22));
  typing=setInterval(()=>{ i+=step; box.value=s.slice(0,i); drawLine(); if(i>=s.length){ clearInterval(typing); typing=0; submit(s); } },22);
}

/* --------------------------------- scenes -------------------------------- */
function scene(i){
  clearInterval(typing); typing=0; at=i; const d=DEMO[i]; $('#out').replaceChildren(); $('#topoPackets').replaceChildren(); $('#cmd').value=''; release();
  draw(d.topo.box,d.topo.svg); const shown=d.steps.slice(0,d.shown); shown.forEach(s=>putRecorded(s)); pos=d.shown; said=shown.map(s=>s.c);
  $$('[role=tab]').forEach((b,k)=>{ b.setAttribute('aria-selected',String(k===i)); b.tabIndex=k===i?0:-1; }); $('#panel').setAttribute('aria-labelledby','tab'+i);
  $('#full').href='play.html#'+d.lab; $('#stage').dataset.scene=i; setPrompt(d.steps[pos].p); setSolved(false);
  if(live.up) loadScene();
}
$('#next').onsubmit=e=>{ e.preventDefault(); if(typing) return; $('#cmd').value.trim()||asking()?submit($('#cmd').value):typeAndRun(); };
$('#cmd').oninput=e=>{
  const b=$('#cmd'); if(/\n/.test(b.value)){ b.value=b.value.replace(/\s*\n\s*/g,' ').trimEnd(); if(e.inputType==='insertLineBreak') $('#next').requestSubmit(); }   // phone keyboards that send no Enter key
  drawLine();
};
$('#cmd').onfocus=connect;
$('#cmd').onkeydown=e=>{
  const b=e.target, s=suggestion();
  if(e.key==='Enter'&&!e.isComposing){ e.preventDefault(); if(!e.repeat) $('#next').requestSubmit(); }
  else if(e.key==='Tab'&&!e.shiftKey&&b.value&&s.startsWith(b.value)&&s!==b.value){ e.preventDefault(); b.value=s; drawLine(); }
  else if((e.key==='ArrowUp'||e.key==='ArrowDown')&&recall.length){ e.preventDefault(); recallAt=Math.min(recall.length,Math.max(0,recallAt+(e.key==='ArrowUp'?-1:1))); b.value=recall[recallAt]||''; drawLine(); }
};
$('#out').onclick=()=>{ if(!getSelection().toString()&&!matchMedia('(pointer: coarse)').matches) $('#cmd').focus({preventScroll:true}); };
$('#again').onclick=()=>{ scene(at); $('#cmd').focus({preventScroll:true}); };
$$('[role=tab]').forEach((b,i,all)=>{
  b.onclick=()=>{ connect(); scene(i); };
  b.onkeydown=e=>{ const k={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:all.length-1}[e.key]; if(k===undefined) return; e.preventDefault(); const j=(k+all.length)%all.length; scene(j); all[j].focus(); };
});
document.addEventListener('rr:lang',()=>{ sceneText(); if(live.up&&live.waiting===null) loadScene(); });
scene(0);
/* fetch the engine once the page itself is done, unless the visitor saves data */
window.addEventListener('load',()=>{ if(navigator.connection&&navigator.connection.saveData) return; (window.requestIdleCallback||(f=>setTimeout(f,600)))(connect,{timeout:2500}); });
