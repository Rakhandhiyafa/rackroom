/* ============================================================================
   rackroom — engine for the landing page
   index.html opens play.html#embed in a hidden frame and sends it commands. In
   this mode the game draws nothing the visitor sees, reads no save and writes
   none; it only answers. Everywhere else this file does nothing.
============================================================================ */
"use strict";
/* the state each scene on the landing page is asking for */
const EMBED_GOAL={
  netbringup:()=>{ const e=D().interfaces.eth0; return !!(e.up&&e.ip&&embedPinged); },
  vlans:()=>D().interfaces['Gi0/1'].switchport.mode==='trunk',
  incident:()=>attackerBlockedOn(D(),M().threat),
  k8s:()=>k8sHealthy(D().k8s.deployments.web)
};
let embedPulse=null, embedPinged=false;
function embedMode(){
  const no=()=>{};
  save=no; persist=no; storeSnap=no; dropSnap=no; toast=no;
  showPane=no;                                                         // would pull the keyboard focus into the frame
  netPulse=(from,host,ok)=>{ const {N}=topoSpec(); embedPinged=embedPinged||ok; embedPulse={ok,pts:topoPath(from,host).map(id=>N.find(n=>n.id===id)).filter(Boolean).map(n=>[n.x,n.y])}; };
  openEditor=()=>printLine(t('embed_editor'),'sys');
}
function embedState(){
  const d=D(), svg=$('#topo'), goal=EMBED_GOAL[M().id];
  return { prompt:promptStr(), ios:d.kind==='cisco', box:svg.getAttribute('viewBox'), svg:$('#topoBase').innerHTML, solved:!!(goal&&goal()) };
}
function embedLoad(id,cmds,lang){
  setLang(lang,true); world.history=[]; world.awards={}; world.completed=new Set();
  embedPinged=false; loadMission(MISSIONS.findIndex(m=>m.id===id)); cmds.forEach(runCommand); embedPulse=null;
  return embedState();
}
function embedRun(cmd){
  const box=out(), n=box.childNodes.length, last=box.childNodes[n-1]; embedPulse=null;
  runCommand(cmd);
  const all=[...box.childNodes], cleared=!!last&&!all.includes(last);
  const lines=(cleared?all:all.slice(n)).filter(x=>x.className!=='summary'&&!/\bcomplete\b/.test(x.className)&&!/^[✓▲]/.test(x.textContent)).map(lineToData);
  return { ...embedState(), cleared, lines, pulse:embedPulse };
}
if(typeof location!=='undefined'&&location.hash==='#embed'&&window.parent&&window.parent!==window){
  document.removeEventListener('DOMContentLoaded',boot);
  document.addEventListener('DOMContentLoaded',()=>{
    embedMode(); syncXP();
    const send=m=>window.parent.postMessage({rackroom:1,...m},'*');     // file:// has no origin to name; nothing private is sent
    window.addEventListener('message',e=>{
      const m=e.data; if(e.source!==window.parent||!m||m.rackroom!==1) return;
      if(m.do==='load'&&EMBED_GOAL[m.lab]) send({n:m.n,...embedLoad(m.lab,m.cmds,m.lang)});
      if(m.do==='run'&&world.mission) send({n:m.n,...embedRun(String(m.cmd).slice(0,400))});
    });
    send({ready:1});
  });
}
