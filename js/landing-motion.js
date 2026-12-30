/* ============================================================================
   rackroom — movement on the landing page
   One idea: scrolling walks through the server room and carries a signal down
   one cable, from the terminal to every rack. Nothing here holds content; with
   reduced motion the room stands still and the cable is simply lit.
============================================================================ */
"use strict";
const root=document.documentElement, clamp=(v,a,b)=>Math.min(b,Math.max(a,v)), isWide=()=>innerWidth>=1000;
const RGB={ sys:[139,211,255], net:[183,166,255], sec:[255,147,160], dev:[110,231,183], ok:[61,220,132], bad:[255,95,109], amber:[255,177,61] };
const SCENE_RGB=[RGB.sys,RGB.net,RGB.sec,RGB.dev];

/* ------------------------------ server room ------------------------------ */
/* Two rows of racks in one-point perspective, drawn on a canvas behind the headline.
   Lamps follow the scene in the terminal; solving it sends a green wave down the aisle. */
class Aisle{
  constructor(canvas,start){
    this.c=canvas; this.g=canvas.getContext('2d'); this.accent=RGB.sys; this.state=start||'bad'; this.wave=-1; this.cam=0; this.to=0; this.px=0; this.tx=0; this.on=false; this.tick=0;
    new ResizeObserver(()=>this.size()).observe(canvas);
    new IntersectionObserver(([e])=>{ this.on=e.isIntersecting; if(this.on) this.run(); }).observe(canvas);
  }
  size(){ const r=Math.min(devicePixelRatio||1,1.6), w=this.c.clientWidth, h=this.c.clientHeight; if(!w||!h) return; this.w=w; this.h=h; this.c.width=w*r; this.c.height=h*r; this.g.setTransform(r,0,0,r,0,0); this.draw(0); }
  set(accent,state,fresh){ this.accent=accent; if(state==='ok'&&fresh&&!calm.matches) this.wave=performance.now(); else this.wave=-1; this.state=state; if(calm.matches||!this.on) this.draw(0); else this.run(); }
  run(){
    if(this.going||calm.matches){ if(calm.matches) this.draw(0); return; } this.going=true; let last=0;
    const loop=t=>{
      if(!this.on||document.hidden||calm.matches){ this.going=false; return; }
      const moving=Math.abs(this.to-this.cam)>.002||Math.abs(this.tx-this.px)>.002||this.wave>0;
      this.cam+=(this.to-this.cam)*.09; this.px+=(this.tx-this.px)*.06;
      if(moving||t-last>90){ last=t; this.draw(t); }                   // lamps alone need no more than about 11 frames a second
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  draw(t){
    const {g,w,h}=this; if(!w) return; g.clearRect(0,0,w,h);
    const wide=w>=1000, f=Math.min(w*.62,h*1.15), vx=w*(wide?.73:.6)+this.px*46, vy=h*(wide?.36:.3), W=1.32, TOP=-1.12, BOT=1.02, GAP=1.16, D=1.02, N=12;
    const X=(x,z)=>vx+(x-this.px*.25)*f/z, Y=(y,z)=>vy+y*f/z, off=((this.cam%GAP)+GAP)%GAP, base=Math.floor(this.cam/GAP);
    const quad=(x1,z1,x2,z2,y1,y2)=>{ g.beginPath(); g.moveTo(X(x1,z1),Y(y1,z1)); g.lineTo(X(x2,z2),Y(y1,z2)); g.lineTo(X(x2,z2),Y(y2,z2)); g.lineTo(X(x1,z1),Y(y2,z1)); g.closePath(); };
    const waveAt=this.wave>0?(t-this.wave)/95:99; if(this.wave>0&&waveAt>N+6) this.wave=-1;
    for(let k=N;k>=0;k--){
      const z0=.62+k*GAP-off, z1=z0+D; if(z1<.5) continue; const n=Math.max(z0,.42), fog=clamp(1-(z0-.4)/(N*GAP*.86),0,1), a=fog*fog;
      /* ceiling light and floor tile */
      if(k%2===(base&1?1:0)){ g.fillStyle=`rgba(190,222,246,${.2*a})`; g.beginPath(); g.moveTo(X(-.2,n),Y(TOP-.22,n)); g.lineTo(X(.2,n),Y(TOP-.22,n)); g.lineTo(X(.2,z1),Y(TOP-.22,z1)); g.lineTo(X(-.2,z1),Y(TOP-.22,z1)); g.fill(); }
      g.strokeStyle=`rgba(88,120,152,${.2*a})`; g.lineWidth=1; g.beginPath(); g.moveTo(X(-W,n),Y(BOT,n)); g.lineTo(X(W,n),Y(BOT,n)); g.moveTo(X(0,n),Y(BOT,n)); g.lineTo(X(0,z1),Y(BOT,z1)); g.stroke();
      const passed=waveAt>k, green=this.state==='ok'&&passed, crest=this.wave>0&&passed&&waveAt<k+2.4;
      for(const side of [-1,1]){
        const x=side*W, id=(base+k)*2+(side>0?1:0);
        quad(x,n,x,z1,TOP,BOT); g.fillStyle=`rgba(${Math.round(12+12*a)},${Math.round(19+17*a)},${Math.round(29+25*a)},1)`; g.fill();
        g.strokeStyle=`rgba(72,100,130,${.62*a})`; g.stroke();
        if(a<.02) continue;
        const units=14, uh=(BOT-TOP-.16)/units;
        for(let u=0;u<units;u++){
          const y=TOP+.08+u*uh, r=hash(id*31+u);
          if(k<7){ g.strokeStyle=`rgba(4,7,11,${.75*a})`; g.beginPath(); g.moveTo(X(x,n),Y(y,n)); g.lineTo(X(x,z1),Y(y,z1)); g.stroke(); }
          for(let j=0;j<3;j++){
            const z=z0+.14+j*.1+(r>.6?.5:0); if(z<n+.02) continue; const q=hash(id*97+u*7+j), blink=calm.matches?1:hash(Math.floor(t/(260+q*900))+id*13+u*5+j)>.32?1:.25;
            const faulty=this.state==='bad'&&!green&&hash(id*7+u)>.74, col=green?RGB.ok:faulty?RGB.bad:q>.86?RGB.amber:j?this.accent:RGB.ok;
            if(q<.24&&!green) continue; const s=Math.max(.8,.021*f/z), py=Y(y+uh*.5,z), px=X(x,z), al=a*blink*(crest?1:.86);
            g.fillStyle=`rgba(${col[0]},${col[1]},${col[2]},${al})`; if(s>3){ g.beginPath(); g.arc(px,py,s/2,0,7); g.fill(); } else g.fillRect(px-s/2,py-s/2,s,s);
            if(u>units-6&&k<8){ g.fillStyle=`rgba(${col[0]},${col[1]},${col[2]},${al*.13})`; g.fillRect(px-s*.7-side*s,Y(2*BOT-y,z)-s*2,s*1.4,s*4); }   // on the polished floor
          }
        }
        const edge=green?RGB.ok:this.state==='bad'&&hash(id*5)>.6?RGB.bad:this.accent;                       // status strip on every rack
        if(z0>.42){ g.strokeStyle=`rgba(${edge[0]},${edge[1]},${edge[2]},${(crest?.95:.42)*a})`; g.lineWidth=Math.max(1,.018*f/z0); g.beginPath(); g.moveTo(X(x,z0),Y(TOP+.05,z0)); g.lineTo(X(x,z0),Y(BOT-.05,z0)); g.stroke(); }
      }
    }
  }
}
const hash=n=>{ const s=Math.sin(n*127.1+11.7)*43758.5453; return s-Math.floor(s); };
const aisle=new Aisle($('#aisle'),'bad'), aisleEnd=new Aisle($('#aisleEnd'),'bad'), rooms=[aisle,aisleEnd];
document.addEventListener('rr:scene',e=>{ const {at,solved,fresh}=e.detail; aisle.set(SCENE_RGB[at],solved?'ok':'bad',fresh); });
if(matchMedia('(pointer: fine)').matches) addEventListener('pointermove',e=>{ if(calm.matches) return; const x=e.clientX/innerWidth-.5; rooms.forEach(r=>{ r.tx=x; }); },{passive:true});

/* ---------------------------------- cable -------------------------------- */
const cable={ svg:$('#cable'), len:0, table:[], shown:0, goal:0 };
const svgEl=(tag,at)=>{ const e=document.createElementNS('http://www.w3.org/2000/svg',tag); for(const k in at) e.setAttribute(k,at[k]); return e; };
function rounded(pts,r){
  let d=`M${pts[0]}`; for(let i=1;i<pts.length-1;i++){ const [a,b,c]=[pts[i-1],pts[i],pts[i+1]], la=Math.hypot(b[0]-a[0],b[1]-a[1]), lc=Math.hypot(c[0]-b[0],c[1]-b[1]), k=Math.min(r,la/2,lc/2); if(!la||!lc) continue;
    d+=`L${b[0]-(b[0]-a[0])/la*k} ${b[1]-(b[1]-a[1])/la*k}Q${b[0]} ${b[1]} ${b[0]+(c[0]-b[0])/lc*k} ${b[1]+(c[1]-b[1])/lc*k}`; }
  return d+`L${pts[pts.length-1]}`;
}
function layCable(){
  const main=$('#main'), o=main.getBoundingClientRect(), box=e=>{ const r=e.getBoundingClientRect(); return {l:r.left-o.left,r:r.right-o.left,t:r.top-o.top,b:r.bottom-o.top}; };
  const stage=box($('#stage')), cabs=$$('.cabinet').map(box), road=box($('#roadmap')), last=box($('.last .btn')), W=main.clientWidth, H=main.clientHeight, wide=isWide();
  const left=wide?Math.max(14,stage.l-26):Math.max(7,stage.l/2-1), right=Math.min(W-14,stage.r+26), lane=wide?cabs[0].l-32:left, ly=(last.t+last.b)/2, ports=cabs.map(c=>c.t+(wide?49:30));
  const pts=wide?[[stage.r-70,stage.b],[stage.r-70,stage.b+44],[right,stage.b+44],[right,cabs[0].t-44],[lane,cabs[0].t-44],[lane,cabs[3].b+48],[left,cabs[3].b+48],[left,ly],[last.l,ly]]
                :[[stage.l+26,stage.b],[stage.l+26,stage.b+26],[left,stage.b+26],[left,ly],[last.l,ly]];
  const svg=cable.svg; svg.setAttribute('viewBox',`0 0 ${W} ${H}`); svg.setAttribute('width',W); svg.setAttribute('height',H); svg.replaceChildren();
  const g=svgEl('linearGradient',{id:'signal',gradientUnits:'userSpaceOnUse',x1:0,y1:0,x2:0,y2:H}), stop=(y,c)=>g.append(svgEl('stop',{offset:clamp(y/H,0,1),'stop-color':`var(${c})`}));
  stop(road.t-60,'--green'); ['--t-sys','--t-net','--t-sec','--t-dev'].forEach((c,i)=>{ stop(cabs[i].t-40,c); stop(cabs[i].b-60,c); }); stop(road.b+80,'--green');
  const defs=svgEl('defs',{}); defs.append(g); const d=rounded(pts,wide?20:10);
  cable.lit=svgEl('path',{d,class:'cb-lit',stroke:'url(#signal)'}); cable.head=svgEl('circle',{r:wide?5:3.6,class:'cb-head'});
  svg.append(defs,svgEl('path',{d,class:'cb-coat'}));
  cable.taps=ports.map((y,i)=>{ const tap=svgEl('g',{class:'tap t-'+['sys','net','sec','dev'][i]}), p=`M${lane} ${y-(wide?20:8)}Q${lane} ${y} ${lane+(wide?18:6)} ${y}L${cabs[i].l} ${y}`; tap.append(svgEl('path',{d:p,class:'cb-coat'}),svgEl('path',{d:p,class:'cb-tap'}),svgEl('rect',{x:cabs[i].l-(wide?9:4),y:y-6,width:wide?13:7,height:12,rx:2,class:'cb-plug'})); svg.append(tap); return {el:tap,y,cab:$$('.cabinet')[i]}; });
  svg.append(svgEl('rect',{x:pts[0][0]-7,y:stage.b-4,width:14,height:11,rx:2,class:'cb-plug'}),svgEl('rect',{x:last.l-(wide?9:5),y:ly-7,width:wide?13:8,height:14,rx:2,class:'cb-plug'}),cable.lit,cable.head);
  cable.len=cable.lit.getTotalLength(); cable.table=[]; let y=0; for(let i=0;i<=240;i++){ const s=cable.len*i/240; y=Math.max(y,cable.lit.getPointAtLength(s).y); cable.table.push([y,s]); }
  cable.shown=Math.min(cable.shown,cable.len); aim(); if(calm.matches) cable.shown=cable.goal; paintCable();
}
/* how far the signal has come when the reader is at this scroll position */
function aim(){
  if(!cable.len) return; const max=root.scrollHeight-innerHeight, y=scrollY+innerHeight*.6-$('#main').offsetTop, T=cable.table;
  if(calm.matches||scrollY>=max-4){ cable.goal=cable.len; return; }
  let i=T.findIndex(p=>p[0]>=y); if(i<0) i=T.length-1; const a=T[Math.max(0,i-1)], b=T[i]; cable.goal=y<=T[0][0]?0:a[1]+(b[1]-a[1])*clamp((y-a[0])/((b[0]-a[0])||1),0,1);
}
function paintCable(){
  if(!cable.len) return; const s=cable.shown, p=cable.lit.getPointAtLength(s); cable.lit.style.strokeDasharray=`${s} ${cable.len}`; cable.head.setAttribute('cx',p.x); cable.head.setAttribute('cy',p.y); cable.head.style.opacity=s>4&&!calm.matches?1:0;
  cable.taps.forEach(t=>{ if(p.y>=t.y-2||calm.matches){ t.el.classList.add('on'); t.cab.classList.add('on'); } else { t.el.classList.remove('on'); } });
}

/* --------------------------------- scroll -------------------------------- */
let rolling=false;
function roll(){
  const d=cable.goal-cable.shown, near=Math.abs(d)<.6; cable.shown=near?cable.goal:cable.shown+d*.16; paintCable();
  if(near) rolling=false; else requestAnimationFrame(roll);
}
const navLinks=$$('#nav a'), parts=navLinks.map(a=>$(a.getAttribute('href'))), steps=$$('.steps li');
function onScroll(){
  root.classList.toggle('scrolled',scrollY>12);
  swing(); aim(); rooms[0].to=scrollY/420; const end=$('.last').getBoundingClientRect(); rooms[1].to=(innerHeight-end.top)/420;
  if(!rolling){ rolling=true; requestAnimationFrame(roll); }
  let cur=-1; parts.forEach((p,i)=>{ if(p.getBoundingClientRect().top<innerHeight*.45) cur=i; }); if(end.top<innerHeight*.45) cur=-1;
  navLinks.forEach((a,i)=>{ if(i===cur) a.setAttribute('aria-current','true'); else a.removeAttribute('aria-current'); });
  /* the screenshot looks at whatever the step beside it is about */
  const line=innerHeight*(isWide()?.5:.72); let k=0; steps.forEach((s,i)=>{ if(s.getBoundingClientRect().top<line) k=i; }); if($('#tour').dataset.at!==String(k)) $('#tour').dataset.at=k; steps.forEach((s,i)=>s.classList.toggle('now',i===k));
}
/* the logos hang back when the page moves, then settle upright */
const shelves={ el:$('#wall'), v:0, push:0, y:scrollY, going:false, on:false };
new IntersectionObserver(([e])=>{ shelves.on=e.isIntersecting; }).observe(shelves.el);
function swing(){
  const s=shelves; s.push=clamp(s.push+(scrollY-s.y)/260,-1,1); s.y=scrollY; if(!s.on||s.going||calm.matches) return; s.going=true;
  const step=()=>{ s.push*=.86; s.v+=(s.push-s.v)*.14; const rest=Math.abs(s.v)<.004&&Math.abs(s.push)<.004; if(rest) s.v=s.push=0; s.el.style.setProperty('--v',s.v.toFixed(3)); if(rest) s.going=false; else requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
addEventListener('scroll',onScroll,{passive:true});
let laid=0; new ResizeObserver(()=>{ cancelAnimationFrame(laid); laid=requestAnimationFrame(()=>{ layCable(); onScroll(); }); }).observe($('#main'));
calm.addEventListener('change',()=>{ layCable(); onScroll(); rooms.forEach(r=>r.run()); });

/* a logo makes its move once: on arrival, under the pointer, on keyboard focus, and when it is chosen */
function play(logo){ if(calm.matches||logo.classList.contains('play')) return; logo.classList.add('play'); setTimeout(()=>logo.classList.remove('play'),1500); }
$$('.shelf a').forEach(a=>{ const go=()=>play(a.querySelector('svg')); a.onpointerenter=e=>{ if(e.pointerType==='mouse') go(); }; a.onfocus=()=>{ if(a.matches(':focus-visible')) go(); }; });
$$('.tech h3 svg').forEach(s=>{ s.onpointerenter=()=>play(s); });
document.addEventListener('rr:tech',e=>{ const {link,logo}=e.detail; play(link.querySelector('svg')); play(logo); if(calm.matches) return;
  const pre=$('.tech.now pre'), n=pre.textContent.split('\n').length; pre.animate([{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0 0 0 0)'}],{duration:Math.min(700,120+n*55),easing:`steps(${n})`}); });

/* ------------------------------- first sight ----------------------------- */
/* Everything is visible by default. Only once this script runs, and only for parts still below the fold, do they wait to be seen. */
if(!calm.matches&&'IntersectionObserver' in window){
  const h=$('h1'); h.innerHTML=h.textContent.split(' ').map((w,i)=>`<span class="w"><span style="animation-delay:${i*38}ms">${w}</span></span>`).join(' '); setTimeout(()=>{ if(h.querySelector('.w')) h.textContent=h.textContent; },1500);
  const seen=new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting||e.boundingClientRect.top<0){ e.target.classList.add('seen'); seen.unobserve(e.target); if(e.target.matches('.shelf')) e.target.querySelectorAll('svg').forEach((s,i)=>setTimeout(play,520+i*110,s)); } }),{rootMargin:'0px 0px -14% 0px',threshold:.08});
  $$('.refuse dl div, .shelf, .cabinet li, .pager').forEach(e=>{ if(e.getBoundingClientRect().top>innerHeight*.86){ e.classList.add('wait'); seen.observe(e); } });
}

/* -------------------------------- hands on ------------------------------- */
/* one more level of help for every press, as in the game */
{ const parts=$$('#hintbox pre > span'), bar=$('#hintBar'); let n=1; bar.hidden=false;
  const show=()=>{ parts.forEach((p,i)=>p.classList.toggle('off',i>=n)); bar.dataset.n=n; $('#hintXp').textContent=n>=3?15:25; bar.classList.toggle('low',n>=3); $('#askHint span').textContent=L(n>=3?TXT.hint_reset:TXT.hint_btn); };
  $('#askHint').onclick=()=>{ n=n>=3?1:n+1; show(); }; document.addEventListener('rr:lang',show); show(); }
/* the sample is drawn by the code that draws the real one, with the visitor's name; the name stays on this page */
{ const box=$('#certInput'), card=$('#cert'), sheet=$('#certCanvas'); $('#certTry').hidden=false; let p=calm.matches?1:0;
  const sample=()=>{ const labs=$$('.cabinet').map(c=>c.querySelectorAll('li').length), fill=(k,o)=>L(TXT[k]).replace(/\{(\w)\}/g,(_,x)=>o[x]);
    return { name:box.value, blank:L(TXT.your_name), title:L(TXT.cert_title), line:L(TXT.cert_line), by:'Built by Rkhnn', unit:L(TXT.cert_unit), facts:['7775 XP','NOC Legend'], date:new Date().toLocaleDateString(lang==='id'?'id-ID':'en-GB',{day:'numeric',month:'long',year:'numeric'}),
      tracks:['SysAdmin','NetEng','Security','DevOps'].map((role,i)=>({ role, certified:true, labs:Array(labs[i]).fill(true), notes:[fill('cert_n',{n:labs[i]}),fill('cert_t',{t:['9:40','12:15','11:05','14:30'][i]})] })) }; };
  const show=()=>{ box.placeholder=L(TXT.name_ph); if(!sheet.hidden) paintCertificate(sheet,sample(),p); }; box.oninput=()=>{ p=1; show(); }; document.addEventListener('rr:lang',show); show();
  /* drawn when it comes near, its ring filled once it is in view */
  const begin=()=>{ sheet.hidden=false; const t0=performance.now(), step=now=>{ if(p<1){ const u=clamp((now-t0)/1800,0,1); p=1-Math.pow(1-u,3); requestAnimationFrame(step); } show(); }; step(t0); };
  const io=new IntersectionObserver(([e])=>{ if(!e.isIntersecting) return; io.disconnect(); (document.fonts?document.fonts.ready:Promise.resolve()).then(begin); },{threshold:.35}); io.observe(card);
  if(matchMedia('(pointer: fine)').matches){
    card.onpointermove=e=>{ if(calm.matches) return; const r=card.getBoundingClientRect(), x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height; card.style.setProperty('--rx',(.5-y)*9+'deg'); card.style.setProperty('--ry',(x-.5)*11+'deg'); card.style.setProperty('--gx',x*100+'%'); };
    card.onpointerleave=()=>['--rx','--ry'].forEach(k=>card.style.setProperty(k,'0deg')); } }
/* small screens: the section list opens under the header */
{ const b=$('#menu'), set=v=>{ b.setAttribute('aria-expanded',String(v)); root.classList.toggle('nav-open',v); }; b.onclick=()=>set(b.getAttribute('aria-expanded')!=='true');
  $('#nav').onclick=e=>{ if(e.target.closest('a')) set(false); }; addEventListener('keydown',e=>{ if(e.key==='Escape'&&root.classList.contains('nav-open')){ set(false); b.focus(); } }); addEventListener('click',e=>{ if(!e.target.closest('.top')) set(false); }); }
root.classList.add('js'); layCable(); onScroll();
