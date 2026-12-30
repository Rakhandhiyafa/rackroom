/* ============================================================================
   rackroom — movement inside the game
   Every effect answers one question: what did my last command change? Styles are
   in css/motion.css. Nothing here changes game state, and with reduced motion
   (or without the Web Animations API) every function simply does nothing.
============================================================================ */
"use strict";
const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.hidden;
const replay=(e,cls)=>{ e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };

/* the points leave the line that earned them and land on the counter */
function xpGain(from,gained){
  const goal=[...out().childNodes].filter(n=>/\bgoal\b/.test(n.className)).pop(), xp=$('#xp'); if(!gained||!goal||still()||!goal.animate) return;
  const a=goal.getBoundingClientRect(), b=xp.getBoundingClientRect(), to=world.xp; if(!a.width||!b.width) return;
  const f=put('span','xp-fly',`+${gained} XP`); f.setAttribute('aria-hidden','true'); document.body.appendChild(f);
  const x0=Math.min(a.left+a.width*.5,innerWidth-110), y0=Math.min(Math.max(a.top,60),innerHeight-60), x1=b.left-8, y1=b.top-2; xp.textContent=from;
  f.animate([{transform:`translate(${x0}px,${y0}px)`,opacity:0},{transform:`translate(${x0}px,${y0-16}px)`,opacity:1,offset:.22},{transform:`translate(${x1}px,${y1}px) scale(.8)`,opacity:1,offset:.92},{transform:`translate(${x1}px,${y1}px) scale(.6)`,opacity:0}],{duration:950,easing:'cubic-bezier(.5,0,.2,1)'}).onfinish=()=>{
    f.remove(); const t0=performance.now(), step=t=>{ const k=Math.min(1,(t-t0)/420), e=1-(1-k)**3; xp.textContent=k<1?Math.round(from+(to-from)*e):world.xp; if(k<1) requestAnimationFrame(step); }; requestAnimationFrame(step); replay(xp,'bump');
  };
}
/* chips, status and links that differ from the previous drawing light up once */
const lastRack={ key:'', chips:new Map() }, lastLinks={ key:'', st:new Map() };
function markRack(){
  const key=world.mission?world.mission.id+world.startedAt:'', known=lastRack.key===key, now=new Map();
  $('#rack').querySelectorAll('.device').forEach((d,i)=>{
    const name=d.dataset.dev||String(i), was=lastRack.chips.get(name), chips=[...d.querySelectorAll('.chip, .st')], t=Date.now(), at=new Map(chips.map(c=>[c.textContent,known&&was?(was.has(c.textContent)?was.get(c.textContent):t):0])); now.set(name,at);
    chips.forEach(c=>{ if(t-at.get(c.textContent)<500) c.classList.add('fresh'); });   // the rack is redrawn several times per command
  });
  lastRack.key=key; lastRack.chips=now;
}
function markLinks(L){
  const key=world.mission?world.mission.id+world.startedAt:'', known=lastLinks.key===key, now=new Map(L.map(l=>[l.a+'>'+l.b,l.st]));
  if(known) $('#topoBase').querySelectorAll('.tl').forEach((e,i)=>{ const l=L[i], was=l&&lastLinks.st.get(l.a+'>'+l.b); if(l&&was!==l.st) e.classList.add('fresh'); });
  lastLinks.key=key; lastLinks.st=now;
}
/* a new lab, incident or sandbox: the three columns come in once */
function enterStage(){ if(still()) return; const s=$('#stage'); replay(s,'enter'); clearTimeout(enterStage.t); enterStage.t=setTimeout(()=>s.classList.remove('enter'),1000); }

/* swipe between the panes on a phone; the terminal and mission panes scroll vertically, so only clear sideways moves count */
function wireSwipe(){
  const order=['left','center','right'], st=$('#stage'); let s=null;
  st.addEventListener('touchstart',e=>{ const p=e.touches[0]; s=e.touches.length===1&&isNarrow()&&!isSplit()&&!e.target.closest('.keybar,#editor,pre')&&!window.getSelection().toString()?{x:p.clientX,y:p.clientY,t:Date.now()}:null; },{passive:true});
  st.addEventListener('touchend',e=>{
    if(!s) return; const p=e.changedTouches[0], dx=p.clientX-s.x, dy=p.clientY-s.y, quick=Date.now()-s.t<600; s=null;
    if(!quick||Math.abs(dx)<70||Math.abs(dy)>Math.abs(dx)*.5||window.getSelection().toString()) return;
    const to=order[order.indexOf(st.dataset.pane)+(dx<0?1:-1)]; if(to) showPane(to);
  },{passive:true});
}
