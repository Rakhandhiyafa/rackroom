/* ============================================================================
   rackroom — packet simulator
   Labs that set world.net = { links:[[a,b]…], pos:{device:[x,row]} } get real
   forwarding: VLANs and trunks, subinterfaces, longest-prefix routing, OSPF,
   ACLs and NAT decide whether a packet arrives and whether the reply returns.
   A cable end is written "device/port".
============================================================================ */
"use strict";
const NET_HELP={ 'config-router':'router-id <ip> | network <net> <wildcard> area <n> | passive-interface <if> | exit', 'config-ext-nacl':'permit|deny <proto> <src> <dst> [eq <port>] | exit   (src/dst: any | host <ip> | <net> <wildcard>)', 'config-std-nacl':'permit|deny <src> [wildcard] | exit', 'config-dhcp':'network <net> <mask> | default-router <ip> | dns-server <ip> | exit' };
const idOf=d=>Object.keys(world.devices).find(k=>world.devices[k]===d);
const physOf=k=>k.split('.')[0];
const endOf=s=>{ const i=s.indexOf('/'); return [s.slice(0,i),s.slice(i+1)]; };
const lenOf=(d,i)=>d.kind==='linux'?i.cidr:maskToCidr(i.mask);
const inPrefix=(ip,net,len)=>((ipToInt(ip)&maskInt(len))>>>0)===((ipToInt(net)&maskInt(len))>>>0);
function netPeer(end){ for(const [a,b] of world.net.links){ if(a===end) return b; if(b===end) return a; } return null; }
function ifUp(d,k){ const i=d.interfaces[k]; return !!i&&(d.kind==='linux'?i.up:!i.shutdown&&(!k.includes('.')||!d.interfaces[physOf(k)].shutdown)); }
/* interface up and, when a cable is plugged in, the far end up too */
function lineUp(id,k){ const d=world.devices[id]; if(!ifUp(d,k)) return false; const p=netPeer(id+'/'+physOf(k)); if(!p) return true; const [pi,pk]=endOf(p); return ifUp(world.devices[pi],pk); }
function l3ifs(id){ const d=world.devices[id]; if(d.variant==='switch') return []; return Object.entries(d.interfaces).filter(([k,i])=>i.ip&&lineUp(id,k)).map(([k,i])=>({id,k,ip:i.ip,len:lenOf(d,i)})); }

/* ------------------------------- layer 2 --------------------------------- */
const vlanAllowed=(s,v)=>s.trunkAllowed==='all'||String(s.trunkAllowed).split(',').some(r=>{ const [a,b]=r.split('-'); return v>=+a&&v<=+(b||a); });
function swIn(d,k,tag){ const s=d.interfaces[k].switchport; if(s.mode==='trunk'){ const v=tag||s.native||1; return vlanAllowed(s,v)&&d.vlans[v]?v:null; } const v=s.mode==='access'?s.access:1; return tag||!d.vlans[v]?null:v; }
function swOut(d,k,v){ const s=d.interfaces[k].switchport; if(s.mode==='trunk') return vlanAllowed(s,v)?(v===(s.native||1)?null:v):undefined; return (s.mode==='access'?s.access:1)===v?null:undefined; }
/* every routed interface or host in the same broadcast domain as this one */
function l2peers(id,k){
  const start=world.devices[id].interfaces[k], q=[[id+'/'+physOf(k),start.encap||null,[]]], seen=new Set(), R=[];
  while(q.length){ const [end,tag,via]=q.shift(), [sid,sk]=endOf(end); if(!ifUp(world.devices[sid],sk)) continue; const p=netPeer(end); if(!p||seen.has(p+'|'+tag)) continue; seen.add(p+'|'+tag);
    const [pid,pk]=endOf(p), d=world.devices[pid]; if(!ifUp(d,pk)) continue;
    if(d.variant==='switch'){ const v=swIn(d,pk,tag); if(v===null) continue; Object.keys(d.interfaces).forEach(o=>{ if(o===pk) return; const t=swOut(d,o,v); if(t!==undefined) q.push([pid+'/'+o,t,[...via,pid]]); }); }
    else Object.keys(d.interfaces).forEach(x=>{ if(physOf(x)===pk&&(d.interfaces[x].encap||null)===(tag||null)&&ifUp(d,x)) R.push({id:pid,k:x,ip:d.interfaces[x].ip,via:[...via,pid]}); }); }
  return R;
}

/* --------------------------------- OSPF ---------------------------------- */
function ospfIfs(id){ const o=world.devices[id].ospf; if(!o) return []; return l3ifs(id).flatMap(f=>{ const n=o.nets.find(n=>((ipToInt(f.ip)&~ipToInt(n.wild))>>>0)===((ipToInt(n.net)&~ipToInt(n.wild))>>>0)); return n?[{...f,area:n.area,passive:o.passive.includes(f.k)}]:[]; }); }
const ospfRid=id=>{ const d=world.devices[id]; return d.ospf.rid||Object.values(d.interfaces).map(i=>i.ip).filter(Boolean).sort((a,b)=>ipToInt(b)-ipToInt(a))[0]||'0.0.0.0'; };
function ospfNbrs(id){
  return ospfIfs(id).filter(f=>!f.passive).flatMap(f=>l2peers(id,f.k).filter(p=>p.id!==id&&world.devices[p.id].ospf&&p.ip&&inPrefix(p.ip,f.ip,f.len)).flatMap(p=>{ const g=ospfIfs(p.id).find(x=>x.k===p.k&&!x.passive&&x.area===f.area&&x.len===f.len); return g?[{id:p.id,ip:p.ip,k:f.k,rid:ospfRid(p.id)}]:[]; }));
}
function ospfRoutes(id){
  if(!world.devices[id].ospf) return []; const mine=l3ifs(id), seen=new Set([id]), R=[]; let front=ospfNbrs(id).map(n=>({at:n.id,first:n})), dist=1;
  while(front.length){ const next=[]; front.forEach(({at,first})=>{ if(seen.has(at)) return; seen.add(at); ospfIfs(at).forEach(f=>{ const net=netOf(f.ip,f.len); if(mine.some(m=>m.len===f.len&&netOf(m.ip,m.len)===net)||R.some(r=>r.net===net&&r.len===f.len)) return; R.push({net,len:f.len,via:first.ip,k:first.k,cost:dist+1,ad:110}); }); ospfNbrs(at).forEach(n=>next.push({at:n.id,first})); }); front=next; dist++; }
  return R;
}

/* ------------------------------- forwarding ------------------------------ */
function routeFor(id,ip){
  const d=world.devices[id], C=l3ifs(id), R=C.map(f=>({net:f.ip,len:f.len,k:f.k,ad:0})), via=(net,len,nh,ad)=>{ const f=C.find(x=>inPrefix(nh,x.ip,x.len)); if(f) R.push({net,len,k:f.k,via:nh,ad}); };
  if(d.kind==='linux') d.routes.filter(r=>r.default).forEach(r=>via('0.0.0.0',0,r.via,1)); else { (d.staticRoutes||[]).forEach(r=>via(r.net,maskToCidr(r.mask),r.via,1)); R.push(...ospfRoutes(id)); }
  return R.filter(r=>inPrefix(ip,r.net,r.len)).sort((a,b)=>b.len-a.len||a.ad-b.ad)[0]||null;
}
const wildHit=(ip,s)=>((ipToInt(ip)&~ipToInt(s.wild))>>>0)===((ipToInt(s.net)&~ipToInt(s.wild))>>>0);
/* first match wins; a list with no match denies. count=false for "what if" checks */
function aclAllows(d,name,p,count){
  const L=d.acls&&d.acls[name]; if(!L||!L.rules.length) return true;
  const r=L.rules.find(r=>(r.proto==='ip'||r.proto===p.proto)&&wildHit(p.src,r.src)&&(!r.dst||wildHit(p.dst,r.dst))&&(!r.sport||r.sport===p.sport)&&(!r.port||r.port===p.port)&&(!r.est||p.reply));
  if(r&&count) r.hits=(r.hits||0)+1; return !!r&&r.act==='permit';
}
function netSend(id,p){
  const path=[id], hops=[]; let at=id, inIf=null;
  for(let n=0;n<16;n++){
    const d=world.devices[at], ifs=l3ifs(at), rt=d.kind==='cisco', i=inIf&&d.interfaces[inIf]; if(inIf&&rt) hops.push(d.interfaces[inIf].ip);
    if(i&&i.aclIn&&!aclAllows(d,i.aclIn,p,true)) return {ok:false,why:'acl',at,path,hops};
    if(i&&i.nat==='outside'&&d.xlate){ const x=d.xlate.filter(x=>x.out===p.dst&&x.peer===p.src).pop(); /* newest: the reply belongs to the request just sent */ if(x) p={...p,dst:x.in}; }
    if(ifs.some(f=>f.ip===p.dst)) return {ok:true,at,p,path,hops};
    if(at!==id&&!rt) return {ok:false,why:'host',at,path,hops};
    const r=routeFor(at,p.dst); if(!r) return {ok:false,why:at===id?'net':'noroute',at,path,hops};
    const o=d.interfaces[r.k]; if(!p.src) p={...p,src:o.ip};
    if(i&&i.nat==='inside'&&o.nat==='outside'&&d.nat&&aclAllows(d,d.nat.list,{proto:'ip',src:p.src,dst:p.dst},false)&&d.acls&&d.acls[d.nat.list]&&d.nat.k===r.k){ d.xlate=(d.xlate||[]).filter(x=>!(x.in===p.src&&x.peer===p.dst)); d.xlate.push({in:p.src,out:o.ip,peer:p.dst,proto:p.proto,port:p.port||0}); p={...p,src:o.ip}; }
    if(rt&&at!==id&&o.aclOut&&!aclAllows(d,o.aclOut,p,true)) return {ok:false,why:'acl',at,path,hops};
    const nx=l2peers(at,r.k).find(x=>x.ip===(r.via||p.dst)); if(!nx) return {ok:false,why:'arp',at,path,hops};
    path.push(...nx.via); at=nx.id; inIf=nx.k;
  }
  return {ok:false,why:'loop',at,path,hops};
}
/* there and back again */
function netTrip(from,dst,proto,port){
  const f=netSend(from,{dst,proto,port}); if(!f.ok) return f; const b=netSend(f.at,{src:dst,dst:f.p.src,proto,sport:port,reply:true}); return {...f,ok:b.ok&&b.at===from,why:b.ok?f.why:'reply'};
}
function netPing(from,host){
  const r=netTrip(from,host,'icmp'); pulsePath(r.path,r.ok); const e=world.events; if(r.ok) (e.pings=e.pings||{})[from+'>'+host]=true; else (e.lost=e.lost||{})[from+'>'+host]=true;
  if(r.ok) world.checkPending=true; return r.ok?'ok':r.at===from&&r.why==='net'?'net':r.at===from&&r.why==='arp'&&world.devices[from].kind==='linux'?'host':'timeout';
}
function netPort(from,host,port){
  const own=D(); if(['localhost','127.0.0.1'].includes(host)&&own.kind==='linux') return (port===80&&own.services.nginx.running)||(port===22&&own.services.ssh.running)?'open':'refused';
  const r=isIP(host)?netTrip(from,host,'tcp',port):{ok:false,path:[from]}; pulsePath(r.path,r.ok); if(!r.ok) return 'timeout'; const d=world.devices[r.at], S=d.services; return d.kind==='linux'&&((port===80&&S.nginx.running)||(port===22&&S.ssh.running))?'open':'refused';
}
function netCurl(host,port,cmd,a=[]){
  const st=netPort(world.activeId,host,port); if(st==='open'&&port===80){ const d=['localhost','127.0.0.1'].includes(host)?D():Object.values(world.devices).find(x=>x.kind==='linux'&&x.interfaces.eth0.ip===host); if(cmd==='curl'&&a.includes('-I')) printBlock('HTTP/1.1 200 OK\nServer: nginx/1.24.0 (Ubuntu)\nContent-Type: text/html'); else printBlock(d.fs['/var/www/html/index.html'].c); return; }
  printLine(st==='open'?`${cmd}: (1) Received HTTP/0.9 when not allowed`:`${cmd}: (${st==='refused'?7:28}) Failed to connect to ${host} port ${port} after ${st==='refused'?1:5001} ms: ${st==='refused'?'Connection refused':'Timeout was reached'}`,'err');
}
function netTrace(host){
  if(!host||!isIP(host)){ printLine('usage: traceroute <ip>','err'); return; } if(!world.net){ printLine('(traceroute needs a lab with several routers)','sys'); return; }
  const r=netTrip(world.activeId,host,'icmp'); printLine(`traceroute to ${host}, 30 hops max, 60 byte packets`); const H=r.hops.slice(); if(r.ok&&H[H.length-1]!==host) H.push(host);
  H.forEach((h,i)=>printLine(` ${String(i+1).padStart(2)}  ${h}  ${(0.4+i*0.6).toFixed(3)} ms`)); if(!r.ok) printLine(` ${String(H.length+1).padStart(2)}  * * *`,'warn'); world.events.traced=true;
}
function cmdDhclient(a,elevated){
  const id=world.activeId, d=D(), e=d.interfaces.eth0; if(!elevated){ printLine('RTNETLINK answers: Operation not permitted   (try: sudo dhclient eth0)','err'); return; }
  if(a.includes('-r')){ e.ip=null; e.cidr=null; d.routes=[]; renderRack(); return check(); } e.up=true; if(!world.net){ printLine('No DHCPOFFERS received.   (this lab has no DHCP server)','err'); return; }
  const V=a.includes('-v'); if(V) printLine('DHCPDISCOVER on eth0 to 255.255.255.255 port 67 interval 3');
  for(const p of l2peers(id,'eth0')){ const r=world.devices[p.id]; for(const [name,pool] of Object.entries(r.dhcp?r.dhcp.pools:{})){ if(!pool.net||!p.ip||!inPrefix(p.ip,pool.net,pool.len)) continue; const used=(r.dhcp.leases||[]), old=used.find(l=>l.mac===e.mac); let ip=old&&inPrefix(old.ip,pool.net,pool.len)?old.ip:null;
      for(let n=ipToInt(pool.net)+1;!ip&&n<ipToInt(brdOf(pool.net,pool.len));n++){ const c=intToIp(n>>>0); if(r.dhcp.excluded.some(([x,y])=>n>=ipToInt(x)&&n<=ipToInt(y))||used.some(l=>l.ip===c)||Object.values(world.devices).some(q=>Object.values(q.interfaces).some(i=>i.ip===c))) continue; ip=c; } if(!ip) continue;
      if(!old) used.push({ip,mac:e.mac,pool:name}); else old.ip=ip; r.dhcp.leases=used; e.ip=ip; e.cidr=pool.len; d.routes=pool.gw?[{default:true,via:pool.gw}]:[]; if(pool.dns) d.dns=pool.dns;
      if(V) printLine(`DHCPOFFER of ${ip} from ${p.ip}\nDHCPREQUEST for ${ip} on eth0 to 255.255.255.255 port 67\nDHCPACK of ${ip} from ${p.ip}`); printLine(`bound to ${ip} -- renewal in 41803 seconds.`,'ok'); renderRack(); return check(); } }
  printLine('No DHCPOFFERS received.\nNo working leases in persistent database - sleeping.','err');
}
Object.assign(EXTRA_CMDS,{ dhclient:cmdDhclient, traceroute:a=>netTrace(plainArgs(a)[0]), tracepath:a=>netTrace(plainArgs(a)[0]) }); LINUX_CMDS.push('dhclient','traceroute');

/* --------------------------- IOS: configuration -------------------------- */
const PORTS={www:80,http:80,https:443,domain:53,ssh:22,telnet:23,ftp:21,smtp:25};
const portName=p=>({80:'www',53:'domain',23:'telnet',21:'ftp',25:'smtp'}[p]||p);
/* permit|deny [proto] src [eq p] [dst [eq p]] [established] → rule or null */
function aclRule(w,ext){
  w=w.map(x=>x.toLowerCase()); const act=['permit','deny'].find(x=>w[0]&&w[0].length>2&&x.startsWith(w[0])); if(!act) return null; let i=1; const r={act,proto:'ip'};
  if(ext){ if(!['ip','tcp','udp','icmp'].includes(w[i])) return null; r.proto=w[i++]; }
  const addr=()=>{ if(w[i]==='any'){ i++; return {net:'0.0.0.0',wild:'255.255.255.255'}; } if(w[i]==='host'){ const ip=w[i+1]; i+=2; return isIP(ip)?{net:ip,wild:'0.0.0.0'}:null; } if(!isIP(w[i])) return null; const net=w[i++]; if(isIP(w[i])) return {net,wild:w[i++]}; return ext?null:{net,wild:'0.0.0.0'}; };
  const port=()=>{ if(w[i]!=='eq') return 0; const p=PORTS[w[i+1]]||+w[i+1]; i+=2; return p||-1; };
  r.src=addr(); if(!r.src) return null; if(ext){ r.sport=port(); r.dst=addr(); if(!r.dst) return null; r.port=port(); if(r.sport<0||r.port<0||((r.sport||r.port)&&!['tcp','udp'].includes(r.proto))) return null; if(w[i]==='established'){ r.est=true; i++; } } if(w[i]==='log') i++;
  return i===w.length?r:null;
}
const addrStr=s=>s.wild==='255.255.255.255'?'any':s.wild==='0.0.0.0'?'host '+s.net:s.net+' '+s.wild;
const ruleStr=(r,ext)=>`${r.act} ${ext?r.proto+' ':''}${addrStr(r.src)}${r.sport?' eq '+portName(r.sport):''}${r.dst?' '+addrStr(r.dst):''}${r.port?' eq '+portName(r.port):''}${r.est?' established':''}`;
const ifKey=(d,s)=>{ const m=/^([a-z]+)\s*([\d/.]+)$/i.exec(s||''); return m&&Object.keys(d.interfaces).find(k=>k.toLowerCase()===m[1].slice(0,2).toLowerCase()+m[2]); };
const badIn=x=>printLine("% Invalid input detected at '^' marker."+(x?`   (${x})`:''),'err');
function ciscoSubInterface(d,rest){
  const m=/^(?:gi|gig|gigabit\w*|g|lo|loop\w*)\s*(\d+\/\d+)\.(\d+)$/.exec(rest.trim()); if(!m) return false; if(d.variant==='switch'){ badIn('subinterfaces exist on routers'); return true; } const base='Gi'+m[1], k=base+'.'+m[2]; if(!d.interfaces[base]){ printLine(`% Invalid interface. This device has: ${Object.keys(d.interfaces).join(', ')}`,'err'); return true; }
  if(!d.interfaces[k]) d.interfaces[k]={name:`GigabitEthernet${m[1]}.${m[2]}`,short:k,ip:null,mask:null,shutdown:false,desc:null,sub:true}; d.mode='config-if'; d.curIf=k; refreshPrompt(); return true;
}
/* commands for ACLs, NAT, DHCP, OSPF and subinterfaces; true when handled */
function ciscoConfigMore(d,parts,is){
  if(d.variant==='switch'||!d.mode.startsWith('config')) return false; const w=parts.map(x=>x.toLowerCase()), no=w[0]==='no', c=no?w.slice(1):w, P=no?parts.slice(1):parts, ip=is(c[0]||'','ip',2), done=()=>{ renderRack(); check(); return true; }, to=(mode,cur)=>{ d.mode=mode; d.curIf=null; d.curCtx=cur; refreshPrompt(); return true; };
  /* sub-mode commands first, so "network" and "permit" mean what the prompt says */
  if(['config-router','config-ext-nacl','config-std-nacl','config-dhcp'].includes(d.mode)){
    if(is(w[0],'exit',3)) return to('config',null); if(is(w[0],'end',3)) return to('priv',null);
    if(d.mode==='config-router'){ const o=d.ospf;
      if(is(c[0],'network',3)){ if(!isIP(c[1])||!isIP(c[2])||c[3]!=='area'||!/^\d+$/.test(c[4]||'')){ badIn('network <net> <wildcard> area <n>'); return true; } if(/^255\./.test(c[2])){ badIn('OSPF takes a wildcard mask: 0.0.0.255, not 255.255.255.0'); return true; } o.nets=o.nets.filter(n=>!(n.net===c[1]&&n.wild===c[2])); const before=ospfNbrs(idOf(d)).length; if(!no) o.nets.push({net:c[1],wild:c[2],area:+c[4]}); if(world.net) ospfNbrs(idOf(d)).slice(before).forEach(n=>printLine(`%OSPF-5-ADJCHG: Process ${o.pid}, Nbr ${n.rid} on ${d.interfaces[n.k].name} from LOADING to FULL, Loading Done`,'ok')); return done(); }
      if(is(c[0],'router-id',8)){ if(!no&&!isIP(c[1])){ badIn(); return true; } o.rid=no?null:c[1]; return done(); }
      if(is(c[0],'passive-interface',4)){ const k=ifKey(d,P.slice(1).join('')); if(!k){ badIn('passive-interface gi0/2'); return true; } o.passive=o.passive.filter(x=>x!==k); if(!no) o.passive.push(k); return done(); } }
    if(/nacl$/.test(d.mode)){ const ext=d.mode==='config-ext-nacl', L=d.acls[d.curCtx], num=/^\d+$/.test(c[0])?+c[0]:null, body=P.slice(num===null?0:1); if(no&&num!==null&&!body.length){ L.rules=L.rules.filter(r=>r.seq!==num); return done(); }
      if(/^(per|den)/.test((body[0]||'').toLowerCase())){ const r=aclRule(body,ext); if(!r){ badIn(ext?'permit tcp 192.168.30.0 0.0.0.255 host 192.168.20.10 eq 80':'permit 192.168.10.0 0.0.0.255'); return true; } if(no) L.rules=L.rules.filter(x=>ruleStr(x,ext)!==ruleStr(r,ext)); else { r.seq=num||Math.max(0,...L.rules.map(x=>x.seq))+10; L.rules=L.rules.filter(x=>x.seq!==r.seq).concat(r).sort((a,b)=>a.seq-b.seq); } return done(); } }
    if(d.mode==='config-dhcp'){ const q=d.dhcp.pools[d.curCtx]; if(is(c[0],'network',3)){ const len=maskToCidr(c[2]); if(!isIP(c[1])||!len){ badIn('network 192.168.10.0 255.255.255.0'); return true; } q.net=netOf(c[1],len); q.len=len; return done(); } if(is(c[0],'default-router',3)||is(c[0],'dns-server',2)){ if(!isIP(c[1])){ badIn(); return true; } q[c[0].startsWith('de')?'gw':'dns']=c[1]; return done(); } if(is(c[0],'lease',3)) return done(); }
    if(!['interface','hostname','router','access-list','ip'].some(g=>is(c[0]||'',g,g==='ip'?2:3))){ badIn(NET_HELP[d.mode]); return true; } to('config',null);
  }
  if(is(c[0]||'','router',4)){ if(!/^osp/.test(c[1]||'')||!/^\d+$/.test(c[2]||'')){ badIn('router ospf <process>'); return true; } if(no){ d.ospf=null; return done(); } d.ospf=d.ospf||{pid:+c[2],rid:null,nets:[],passive:[]}; return to('config-router',null); }
  if(is(c[0]||'','access-list',8)){ const id=c[1], ext=+id>=100; if(!/^\d+$/.test(id||'')){ badIn('access-list <1-199> permit …'); return true; } d.acls=d.acls||{}; if(no){ delete d.acls[id]; return done(); } const r=aclRule(P.slice(2),ext); if(!r){ badIn(ext?'access-list 100 permit tcp any host 192.168.20.10 eq 80':'access-list 1 permit 192.168.10.0 0.0.0.255'); return true; } const L=d.acls[id]=d.acls[id]||{ext,rules:[]}; r.seq=Math.max(0,...L.rules.map(x=>x.seq))+10; L.rules.push(r); if(d.mode!=='config') to('config',null); return done(); }
  if(ip&&is(c[1]||'','access-list',8)){ const ext=/^ext/.test(c[2]||''), name=P[3]; if((!ext&&!/^sta/.test(c[2]||''))||!name){ badIn('ip access-list extended <NAME>'); return true; } d.acls=d.acls||{}; if(!/^[\w-]+$/.test(name)||name==='__proto__'){ badIn(); return true; } if(no){ delete d.acls[name]; return done(); } if(!Object.hasOwn(d.acls,name)) d.acls[name]={ext,rules:[]}; return to(d.acls[name].ext?'config-ext-nacl':'config-std-nacl',name); }
  if(ip&&c[1]==='dhcp'){ d.dhcp=d.dhcp||{excluded:[],pools:{},leases:[]}; if(/^exc/.test(c[2]||'')){ const a=c[3], b=c[4]||c[3]; if(!isIP(a)||!isIP(b)){ badIn('ip dhcp excluded-address <first> <last>'); return true; } d.dhcp.excluded=d.dhcp.excluded.filter(x=>!(x[0]===a&&x[1]===b)); if(!no) d.dhcp.excluded.push([a,b]); if(d.mode!=='config') to('config',null); return done(); } if(c[2]==='pool'&&/^[\w-]+$/.test(P[3]||'')&&P[3]!=='__proto__'){ if(no){ delete d.dhcp.pools[P[3]]; return done(); } if(!Object.hasOwn(d.dhcp.pools,P[3])) d.dhcp.pools[P[3]]={net:null,len:null,gw:null,dns:null}; return to('config-dhcp',P[3]); } badIn('ip dhcp pool <NAME>'); return true; }
  if(ip&&c[1]==='nat'&&c[2]==='inside'&&/^sou/.test(c[3]||'')){ if(no){ d.nat=null; d.xlate=[]; return done(); } const li=c.indexOf('list'), ii=c.findIndex(x=>/^int/.test(x)), k=ii>0&&ifKey(d,P.slice(ii+1).filter(x=>!/^over/i.test(x)).join('')); if(li<0||!k){ badIn('ip nat inside source list 1 interface gi0/1 overload'); return true; } if(!c.some(x=>/^over/.test(x))) printLine('(without  overload  only one inside host can use the address at a time)','sys'); d.nat={list:P[li+1],k,over:c.some(x=>/^over/.test(x))}; if(d.mode!=='config') to('config',null); return done(); }
  if(ip&&c[1]==='routing') return true;
  if(d.mode==='config-if'){ const i=d.interfaces[d.curIf];
    if(is(c[0]||'','encapsulation',3)){ if(!i.sub){ badIn('encapsulation belongs on a subinterface such as gi0/0.10'); return true; } const v=+c[2]; if(!/^dot1q$/.test(c[1]||'')||!v||v>4094){ badIn('encapsulation dot1q <vlan>'); return true; } i.encap=no?null:v; return done(); }
    if(i.sub&&!no&&ip&&is(c[1]||'','address',3)&&!i.encap){ printLine('% Configuring IP routing on a LAN subinterface is only allowed if that\nsubinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,\nor ISL vLAN.','err'); return true; }
    if(ip&&is(c[1]||'','access-group',8)){ const dir=c[no?c.length-1:3]; if(!['in','out'].includes(dir)||!P[2]){ badIn('ip access-group <list> in|out'); return true; } i[dir==='in'?'aclIn':'aclOut']=no?null:P[2]; return done(); }
    if(ip&&c[1]==='nat'&&['inside','outside'].includes(c[2])){ i.nat=no?null:c[2]; return done(); } }
  return false;
}
const ciscoIfMore=i=>[i.aclIn&&` ip access-group ${i.aclIn} in`,i.aclOut&&` ip access-group ${i.aclOut} out`,i.nat&&` ip nat ${i.nat}`].filter(Boolean);
function ciscoRunMore(d){
  const L=[]; if(d.dhcp){ d.dhcp.excluded.forEach(([a,b])=>L.push(`ip dhcp excluded-address ${a}${b!==a?' '+b:''}`)); Object.entries(d.dhcp.pools).forEach(([n,p])=>L.push(`ip dhcp pool ${n}`,...[p.net&&` network ${p.net} ${cidrToMask(p.len)}`,p.gw&&` default-router ${p.gw}`,p.dns&&` dns-server ${p.dns}`].filter(Boolean),'!')); }
  if(d.ospf){ L.push(`router ospf ${d.ospf.pid}`); if(d.ospf.rid) L.push(` router-id ${d.ospf.rid}`); d.ospf.passive.forEach(k=>L.push(` passive-interface ${d.interfaces[k].name}`)); d.ospf.nets.forEach(n=>L.push(` network ${n.net} ${n.wild} area ${n.area}`)); L.push('!'); }
  if(d.nat) L.push(`ip nat inside source list ${d.nat.list} interface ${d.interfaces[d.nat.k].name}${d.nat.over?' overload':''}`);
  Object.entries(d.acls||{}).forEach(([n,a])=>{ if(/^\d+$/.test(n)) a.rules.forEach(r=>L.push(`access-list ${n} ${ruleStr(r,a.ext)}`)); else L.push(`ip access-list ${a.ext?'extended':'standard'} ${n}`,...a.rules.map(r=>' '+ruleStr(r,a.ext))); }); return L;
}
function ciscoShowMore(d,r){
  const [a,b,c]=r, id=idOf(d), ip=a==='ip';
  if(/^access-l/.test(a||'')||(ip&&/^access-l/.test(b||''))){ const E=Object.entries(d.acls||{}); if(!E.length) printLine('(no access lists are configured)','sys'); E.forEach(([n,L])=>{ printLine(`${L.ext?'Extended':'Standard'} IP access list ${n}`); L.rules.forEach(x=>printLine(`    ${x.seq} ${ruleStr(x,L.ext)}${x.hits?` (${x.hits} match${x.hits>1?'es':''})`:''}`)); }); return true; }
  if(ip&&/^os/.test(b||'')){ if(!d.ospf){ printLine('%OSPF: Router process is not running','err'); return true; } if(/^nei/.test(c||'')){ const N=world.net?ospfNbrs(id):[]; printLine('Neighbor ID     Pri   State           Dead Time   Address         Interface'); N.forEach(n=>printLine(`${pad(n.rid,16)}  1   FULL/  -        00:00:3${n.rid.length%10}    ${pad(n.ip,16)}${d.interfaces[n.k].name}`)); if(!N.length) printLine('(no neighbors: both ends of a link need a matching network statement)','sys'); return true; } printLine(` Routing Process "ospf ${d.ospf.pid}" with ID ${ospfRid(id)}\n Number of interfaces in this router is ${world.net?ospfIfs(id).length:0}`); return true; }
  if(ip&&/^prot/.test(b||'')){ if(!d.ospf) printLine('(no routing protocol is running)','sys'); else { printLine(`Routing Protocol is "ospf ${d.ospf.pid}"\n  Router ID ${ospfRid(id)}\n  Routing for Networks:`); d.ospf.nets.forEach(n=>printLine(`    ${n.net} ${n.wild} area ${n.area}`)); } return true; }
  if(ip&&b==='nat'){ printLine('Pro  Inside global         Inside local          Outside local         Outside global'); (d.xlate||[]).forEach((x,i)=>{ const p=x.port||i+1, f=(q,n)=>pad(q+':'+n,22); printLine(`${pad(x.proto,5)}${f(x.out,1024+i)}${f(x.in,1024+i)}${f(x.peer,p)}${x.peer}:${p}`); }); if(!(d.xlate||[]).length) printLine('(no translations yet: send some traffic first)','sys'); return true; }
  if(ip&&b==='dhcp'){ printLine('Bindings from all pools not associated with VRF:\nIP address       Hardware address      Lease expiration        Type'); ((d.dhcp||{}).leases||[]).forEach(l=>printLine(`${pad(l.ip,17)}${pad(l.mac,22)}Oct 05 2026 03:12 AM    Automatic`)); return true; }
  if(/^cdp/.test(a||'')&&world.net){ printLine('Device ID        Local Intrfce     Capability  Platform  Port ID'); world.net.links.forEach(l=>[l,[l[1],l[0]]].forEach(([x,y])=>{ const [xi,xk]=endOf(x), [yi,yk]=endOf(y), o=world.devices[yi]; if(xi===id&&o.kind==='cisco'&&!o.hidden&&lineUp(xi,xk)) printLine(`${pad(o.hostname,17)}${pad(xk,18)}${pad(o.variant==='switch'?'S':'R',12)}${pad(o.variant==='switch'?'C2960':'IOSv',10)}${yk}`); })); return true; }
  return false;
}
Object.assign(CISCO_SUB,{ show:[...CISCO_SUB.show,'access-lists','cdp'], ip:['address','route','access-list','access-group','nat','dhcp'], router:['ospf'] }); CISCO_CMDS.push('router','network','permit','deny','access-list','encapsulation','default-router','router-id','passive-interface','traceroute','do');

/* ------------------------------ topology hooks --------------------------- */
function netTopo(){
  const N=[], L=[], V=world.devices, X=world.net.pos, rows=Math.max(...Object.values(X).map(p=>p[1]));
  Object.entries(X).forEach(([id,[x,row,w]])=>{ const d=V[id], ip=d.kind==='linux'?d.interfaces.eth0.ip||'no address':d.sub||(d.variant==='switch'?'L2 switch':d.ospf?`OSPF · ${ospfNbrs(id).length} nbr`:'L3 router'); N.push(tNode(id,d.hostname,ip,x,20+STEP*row,id===world.activeId?'on':d.kind==='linux'&&!d.interfaces.eth0.ip?'off':'',w||(Object.values(X).filter(p=>p[1]===row).length>1?112:NW))); });
  world.net.links.forEach(([a,b])=>{ const [ai,ak]=endOf(a), [bi]=endOf(b), k=[a,b].map(endOf).find(([i])=>V[i].variant==='switch'), sp=k&&V[k[0]].interfaces[k[1]].switchport, up=lineUp(ai,ak), side=X[ai][0]+X[bi][0]<TW?-1:1; L.push({a:ai,b:bi,st:up?'up':'down',side,split:X[ai][1]!==X[bi][1]&&Object.values(X).filter(p=>p[1]===X[bi][1]).length>2?(X[ai][0]===X[bi][0]?'mid':side<0?'left':'right'):'',tx:!up?'link down':sp?(sp.mode==='trunk'?'trunk':'VLAN '+(sp.mode==='access'?sp.access:1)):(world.net.names||{})[a]||''}); });
  return {N,L,h:20+STEP*rows+22};
}
function pulsePath(path,ok){ if(path) animatePath(path,ok); }
