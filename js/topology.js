/* ============================================================================
   rackroom — live topology
   Draws the network around the active device from real device state, and sends
   a packet along the path whenever something is pinged.
============================================================================ */
"use strict";
const TW=270, NW=124, NH=30, STEP=56;
const tNode=(id,label,sub,x,y,st,w)=>({id,label:String(label),sub:sub?String(sub):'',x:+x||0,y:+y||0,st:st||'',w:+w||NW});
function topoSpec(){
  const V=world.devices, d=D(), N=[], L=[]; if(!d) return {N,L,h:0};
  if(world.net) return netTopo();
  const mid=TW/2;
  if(d.kind==='cisco'&&d.variant==='switch'){
    const port=(k)=>d.interfaces[k], vl=k=>{ const s=port(k).switchport; return s.mode==='access'?s.access:1; };
    const tr=port('Gi0/1').switchport.mode==='trunk';
    N.push(tNode('up','router','uplink',mid,20),tNode('sw',d.hostname,'L2 switch',mid,20+STEP,'on'),tNode('p1','PC 1','Fa0/1',68,20+STEP*2,'',104),tNode('p2','PC 2','Fa0/2',202,20+STEP*2,'',104));
    L.push({a:'up',b:'sw',st:tr?'up':'idle',tx:tr?'trunk 802.1Q':'no trunk'},
      {a:'sw',b:'p1',st:port('Fa0/1').shutdown?'down':vl('Fa0/1')>1?'up':'idle',tx:'VLAN '+vl('Fa0/1'),side:-1},{a:'sw',b:'p2',st:port('Fa0/2').shutdown?'down':vl('Fa0/2')>1?'up':'idle',tx:'VLAN '+vl('Fa0/2')});
    return {N,L,h:20+STEP*2+22};
  }
  if(d.kind==='cisco'){
    const up=i=>i&&i.ip&&!i.shutdown;
    if(V.r1&&V.r2){
      const a=V.r1.interfaces, b=V.r2.interfaces;
      N.push(tNode('lanA','LAN A','192.168.1.0/24',mid,20,up(a['Gi0/1'])?'':'off'),tNode('r1',V.r1.hostname,V.r1.staticRoutes.length?'route set':'no route',mid,20+STEP,V.r1.staticRoutes.length?'on':'warn'),tNode('r2',V.r2.hostname,V.r2.staticRoutes.length?'route set':'no route',mid,20+STEP*2,V.r2.staticRoutes.length?'on':'warn'),tNode('lanB','LAN B','192.168.2.0/24',mid,20+STEP*3,up(b['Gi0/1'])?'':'off'));
      L.push({a:'lanA',b:'r1',st:up(a['Gi0/1'])?'up':'down',tx:'Gi0/1'},{a:'r1',b:'r2',st:up(a['Gi0/0'])&&up(b['Gi0/0'])?'up':'down',tx:'10.0.12.0/30'},{a:'r2',b:'lanB',st:up(b['Gi0/1'])?'up':'down',tx:'Gi0/1'});
      return {N,L,h:20+STEP*3+22};
    }
    const i0=d.interfaces['Gi0/0'];
    N.push(tNode('lan','office LAN','10.10.20.0/24',mid,20,up(i0)?'':'off'),tNode(world.activeId,d.hostname,'L3 router',mid,20+STEP,up(i0)?'on':'off'));
    L.push({a:'lan',b:world.activeId,st:up(i0)?'up':'down',tx:up(i0)?i0.ip:'Gi0/0 down'});
    return {N,L,h:20+STEP+22};
  }
  /* Linux host behind a gateway */
  const e=d.interfaces.eth0, up=e.up&&e.ip, def=d.routes.some(r=>r.default), th=M().threat, blocked=th&&attackerBlockedOn(d,th);
  const wx=th?72:mid, lan=Object.keys(V).filter(k=>V[k].kind==='linux'&&!V[k].hidden), hx=lan.length===2?[68,202]:null, me=lan.indexOf(world.activeId);
  N.push(tNode('net','internet','',wx,20,'',th?108:NW),tNode('gw','gateway',GATEWAY,mid,20+STEP),tNode('host',d.hostname,e.ip||'no address',hx?hx[me]:mid,20+STEP*2,up?'on':'off',hx?118:NW));
  L.push({a:'net',b:'gw',st:'up',side:-1},{a:'gw',b:'host',st:up?(def?'up':'idle'):'down',tx:!e.up?'eth0 down':!e.ip?'no address':def?'eth0 up':'no default route',side:hx&&!me?-1:1});
  if(hx){ const o=V[lan[1-me]], oe=o.interfaces.eth0, ok=oe.up&&oe.ip; N.push(tNode('peer',o.hostname,oe.ip||'no address',hx[1-me],20+STEP*2,ok?'':'off',118)); L.push({a:'gw',b:'peer',st:ok?'up':'down'}); }   // two servers on one network
  if(th){ N.push(tNode('atk','attacker',th,202,20,'bad',116)); L.push({a:'atk',b:'gw',st:blocked?'cut':'attack',tx:blocked?'blocked':''}); }
  const kids=[];
  (d.docker.containers||[]).forEach(c=>kids.push([c.name,c.running]));
  if(d.k8s) Object.values(d.k8s.deployments).forEach(x=>x.pods.forEach(p=>kids.push(['pod',p.ok])));
  if(d.tf) d.tf.state.forEach((_,i)=>kids.push(['web-'+(i+1),true]));
  const K=kids.slice(0,5), kw=K.length?Math.min(76,(TW-10-(K.length-1)*6)/K.length):0;
  K.forEach(([n,ok],i)=>{ const x=mid+(i-(K.length-1)/2)*(kw+6); N.push(tNode('k'+i,n,'',x,20+STEP*3,ok?'on':'off',kw)); L.push({a:'host',b:'k'+i,st:ok?'up':'down'}); });
  return {N,L,h:20+STEP*(K.length?3:2)+22};
}
function renderTopology(){
  const svg=$('#topo'); if(!svg) return;
  const {N,L,h}=topoSpec(), at=id=>N.find(n=>n.id===id);
  svg.setAttribute('viewBox',`0 0 ${TW} ${h}`);
  svg.setAttribute('aria-label',L.map(l=>`${at(l.a).label} – ${at(l.b).label}: ${l.tx||l.st}`).join('; '));
  const base=$('#topoBase'), html=
    L.map(l=>{ const a=at(l.a), b=at(l.b), mx=(a.x+b.x)/2, my=(a.y+b.y)/2, left=l.side===-1, [ox,oy]={mid:[6,10.5],right:[18,-3],left:[-18,-3]}[l.split]||[left?-9:9,3.5];   // three links side by side: labels at different heights
      return `<line class="tl tl-${l.st}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`+(l.tx?`<text class="tt tt-${l.st}" x="${mx+ox}" y="${my+oy}" text-anchor="${left?'end':'start'}">${escapeHTML(String(l.tx))}</text>`:''); }).join('')+
    N.map(n=>`<g class="tn ${n.st}"><rect x="${n.x-n.w/2}" y="${n.y-NH/2}" width="${n.w}" height="${NH}" rx="4"/><text class="nl" x="${n.x}" y="${n.y+(n.sub?-1.5:4)}" text-anchor="middle">${escapeHTML(n.label.length*6.6>n.w-6?n.label.slice(0,Math.floor((n.w-12)/6.6))+'…':n.label)}</text>${n.sub?`<text class="ns" x="${n.x}" y="${n.y+10}" text-anchor="middle">${escapeHTML(n.sub)}</text>`:''}</g>`).join('');
  if(base.drawn!==html){ base.drawn=html; base.innerHTML=html; markLinks(L); }              // untouched while nothing changed, so running effects can finish
  renderDash();
}
/* which boxes does a packet from this device to that address cross? */
function topoPath(from,host){
  const dev=world.devices[from];
  if(dev.kind==='linux'){ const e=dev.interfaces.eth0; const peer=Object.values(world.devices).some(x=>x!==dev&&x.kind==='linux'&&x.interfaces.eth0.ip===host); return peer?['host','gw','peer']:e.ip&&sameSubnet(host,e.ip,e.cidr)?['host','gw']:['host','gw','net']; }
  if(!(world.devices.r1&&world.devices.r2)||(from!=='r1'&&from!=='r2')) return [from,'lan'];
  const chain=['lanA','r1','r2','lanB'], i=chain.indexOf(from);
  const goal=/^192\.168\.1\./.test(host)?0:/^192\.168\.2\./.test(host)?3:host==='10.0.12.1'?1:host==='10.0.12.2'?2:(from==='r1'?3:0);
  return goal>i?chain.slice(i,goal+1):chain.slice(goal,i+1).reverse();
}
function netPulse(from,host,ok){ animatePath(topoPath(from,host),ok); }
function animatePath(path,ok){
  const layer=$('#topoPackets'); if(!layer||!layer.animate||matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const {N}=topoSpec(); let pts=path.map(id=>N.find(n=>n.id===id)).filter(Boolean); if(pts.length<2) return;
  if(!ok) pts=[pts[0],{x:(pts[0].x+pts[1].x)/2,y:(pts[0].y+pts[1].y)/2}];
  const c=document.createElementNS('http://www.w3.org/2000/svg','circle'); c.setAttribute('r','4.5'); c.setAttribute('class',ok?'pk':'pk lost'); layer.appendChild(c);
  const go=pts.map(p=>({transform:`translate(${p.x}px,${p.y}px)`})), frames=ok?[...go,...go.slice(0,-1).reverse()]:[...go,{...go[1],opacity:0}];
  c.animate(frames,{duration:ok?420*(frames.length-1):900,easing:ok?'linear':'ease-out',iterations:ok?2:1}).onfinish=()=>c.remove();
}
