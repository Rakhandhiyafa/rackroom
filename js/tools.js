/* ============================================================================
   rackroom — everyday shell tools
   The commands people reach for between two "real" ones: variables, test,
   printf, xargs, links, personal crontabs, name lookups, open ports, packets.
   The language itself (loops, $(…), quoting) lives in js/shell.js.
============================================================================ */
"use strict";
const setStatus=n=>{ world.status=n; };
const unescapeSeq=s=>s.replace(/\\(n|t|r|a|b|e|0|\\)/g,(m,c)=>({n:'\n',t:'\t',r:'\r',a:'',b:'\b',e:'\x1b',0:'',"\\":'\\'}[c]));
function cmdEcho(a){
  let e=false; while(a.length&&/^-[neE]+$/.test(a[0])){ e=/e/.test(a[0]); a=a.slice(1); } let s=a.join(' '); if(e) s=unescapeSeq(s);
  if(s.includes('\n')) printBlock(s.replace(/\n$/,'')); else printLine(s);
}
function cmdPrintf(a){
  if(!a.length){ printLine('printf: usage: printf [-v var] format [arguments]','err'); return; } const f=unescapeSeq(a[0]), args=a.slice(1); let out='', k=0;
  do{ const from=k; out+=f.replace(/%(-?)(0?)(\d*)(?:\.(\d+))?([sdif%])/g,(m,l,z,w,p,c)=>{ if(c==='%') return '%'; let v=args[k++]; v=c==='s'?(v===undefined?'':v):c==='f'?(+v||0).toFixed(p===undefined?6:+p):String(parseInt(v,10)||0); if(c==='s'&&p!==undefined) v=v.slice(0,+p); return l?v.padEnd(+w||0):v.padStart(+w||0,z?'0':' '); }); if(k===from) break; }while(k<args.length);
  if(out) printBlock(out.replace(/\n$/,''));
}
/* date uses the lab clock, which "sleep" moves */
function cmdDate(a){
  const f=a.find(x=>x[0]==='+'), u=a.some(x=>x==='-u'||x==='--utc'), n=new Date(simNow()), g=k=>n[(u?'getUTC':'get')+k](), z=(v,w=2)=>String(v).padStart(w,'0'), off=u?0:-n.getTimezoneOffset(), tz=(off<0?'-':'+')+z(Math.floor(Math.abs(off)/60))+z(Math.abs(off)%60);
  const DAY=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'], MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const F={ Y:()=>g('FullYear'), m:()=>z(g('Month')+1), d:()=>z(g('Date')), e:()=>String(g('Date')).padStart(2), H:()=>z(g('Hours')), I:()=>z(g('Hours')%12||12), M:()=>z(g('Minutes')), S:()=>z(g('Seconds')), p:()=>g('Hours')<12?'AM':'PM', s:()=>Math.floor(+n/1000), N:()=>z(n%1000,3)+'000000', a:()=>DAY[g('Day')].slice(0,3), A:()=>DAY[g('Day')], b:()=>MON[g('Month')].slice(0,3), B:()=>MON[g('Month')], u:()=>g('Day')||7, w:()=>g('Day'), j:()=>z(Math.floor((n-new Date(n.getFullYear(),0,0))/864e5),3), y:()=>z(g('FullYear')%100), Z:()=>u||!off?'UTC':tz.replace(/00$/,''), z:()=>tz, n:()=>'\n', t:()=>'\t', '%':()=>'%' };
  F.F=()=>`${F.Y()}-${F.m()}-${F.d()}`; F.T=()=>`${F.H()}:${F.M()}:${F.S()}`; F.R=()=>`${F.H()}:${F.M()}`; F.D=()=>`${F.m()}/${F.d()}/${F.y()}`;
  const bad=a.find(x=>x[0]!=='+'&&x!=='-u'&&x!=='--utc'); if(bad){ printLine(bad[0]==='-'?`date: unrecognized option '${bad}'\nTry 'date --help' for more information.`:`date: invalid date ‘${bad}’`,'err'); return; }
  printLine((f?f.slice(1):'%a %b %e %T %Z %Y').replace(/%([A-Za-z%])/g,(m,c)=>F[c]?String(F[c]()):m));
}

/* -------------------------------- variables ------------------------------ */
const quoteVal=v=>`"${v.replace(/(["$`\\])/g,'\\$1')}"`;
function cmdExport(a){
  const w=a.filter(x=>x!=='-p'); if(!w.length){ envRows().sort((x,y)=>x[0]<y[0]?-1:1).forEach(([k,v])=>printLine(`declare -x ${k}=${quoteVal(v)}`)); return; }
  w.forEach(x=>{ const i=x.indexOf('='), k=i<0?x:x.slice(0,i); if(!VARNAME.test(k)){ printLine(`bash: export: \`${x}': not a valid identifier`,'err'); return; } if(i>=0) setVar(k,x.slice(i+1),true); else if(getVar(k)!==undefined) setVar(k,getVar(k),true); });
}
function cmdEnv(a,elevated){
  const n=a.findIndex(x=>!/^[A-Za-z_]\w*=/.test(x)), set=n<0?a:a.slice(0,n); if(n>=0){ execSimple([...(elevated?['sudo']:[]),...a.slice(n)]); return; }
  const M=new Map(envRows()); if(elevated){ M.set('USER','root'); M.set('LOGNAME','root'); M.set('HOME','/root'); } set.forEach(x=>M.set(x.slice(0,x.indexOf('=')),x.slice(x.indexOf('=')+1))); M.forEach((v,k)=>printLine(`${k}=${v}`));
}
function cmdAlias(a){
  const d=D(), A=d.aliases||[]; if(!a.length){ A.forEach(([k,v])=>printLine(`alias ${k}='${v}'`)); return; }
  a.forEach(x=>{ const i=x.indexOf('='); if(i<1){ const r=A.find(q=>q[0]===x); if(r) printLine(`alias ${r[0]}='${r[1]}'`); else printLine(`bash: alias: ${x}: not found`,'err'); return; } d.aliases=(d.aliases||[]).filter(r=>r[0]!==x.slice(0,i)); d.aliases.push([x.slice(0,i),x.slice(i+1)]); });
}
const BUILTINS=['cd','echo','printf','export','unset','alias','unalias','type','read','test','[','history','exit','true','false','pwd','kill','command','break','continue',':'];
function cmdType(a){ a.forEach(x=>{ const r=(D().aliases||[]).find(q=>q[0]===x); if(r) printLine(`${x} is aliased to \`${r[1]}'`); else if(RESERVED.includes(x)) printLine(`${x} is a shell keyword`); else if(BUILTINS.includes(x)) printLine(`${x} is a shell builtin`); else if(LINUX_CMDS.includes(x)) printLine(`${x} is /usr/bin/${x}`); else printLine(`bash: type: ${x}: not found`,'err'); }); }
/* one line from the pipe or the file the loop reads from */
function cmdRead(a){
  const n=plainArgs(a), src=world.inh||world.stdin; if(!src){ printLine('(read takes its line from a pipe or a file here, for example:  while read -r line; do echo $line; done < file)','sys'); setStatus(1); return; }
  if(!src.length){ (n.length?n:['REPLY']).forEach(k=>setVar(k,'')); setStatus(1); return; } const l=src.shift(), sep=(getVar('IFS')||''), W=sep?l.split(new RegExp('['+sep.replace(/[\]\\^-]/g,'\\$&')+']')):l.trim().split(/\s+/);
  if(!n.length) return setVar('REPLY',l); n.forEach((k,i)=>{ if(VARNAME.test(k)) setVar(k,i===n.length-1?W.slice(i).join(sep?sep[0]:' '):W[i]||''); });
}
function cmdTest(a,name){
  if(name==='['||name==='[['){ const end=name==='['?']':']]'; if(a[a.length-1]!==end){ printLine(`bash: ${name}: missing \`${end}'`,'err'); setStatus(2); return; } a=a.slice(0,-1); }
  const U={ e:n=>!!n, f:n=>!!n&&n.t==='f', d:n=>!!n&&n.t==='d', s:n=>!!n&&nodeSize(n)>0, x:(n,p)=>!!n&&(n.t==='d'||!!n.x), r:(n,p)=>!!n&&canRead(p,n), w:(n,p)=>!!n&&(!needsRoot(p)||world.elevated) };
  const bad=m=>{ throw { m }; }, int=v=>/^-?\d+$/.test(v)?+v:bad(`${v}: integer expression expected`);
  const B={ '=':(x,y)=>x===y, '==':(x,y)=>name==='[['?globRe(y).test(x):x===y, '!=':(x,y)=>name==='[['?!globRe(y).test(x):x!==y, '-eq':(x,y)=>int(x)===int(y), '-ne':(x,y)=>int(x)!==int(y), '-lt':(x,y)=>int(x)<int(y), '-le':(x,y)=>int(x)<=int(y), '-gt':(x,y)=>int(x)>int(y), '-ge':(x,y)=>int(x)>=int(y), '=~':(x,y)=>{ try{ return new RegExp(y).test(x); }catch(e){ return false; } } };
  const one=w=>{ if(w[0]==='!') return !one(w.slice(1)); if(!w.length) return false; if(w.length===1) return w[0]!==''; if(w.length===2){ if(w[0]==='-z') return w[1]===''; if(w[0]==='-n') return w[1]!==''; if(w[0]==='-L'||w[0]==='-h') return (D().fs[resolvePath(w[1])]||{}).t==='l'; const k=/^-([efdsxrw])$/.exec(w[0]); if(k){ const p=resolvePath(w[1]); return U[k[1]](fsGet(p),p); } return bad(`${w[0]}: unary operator expected`); }
    if(w.length===3){ if(Object.hasOwn(B,w[1])) return B[w[1]](w[0],w[2]); return bad(`${w[1]}: binary operator expected`); } return bad('too many arguments'); };
  try{ const O=[[]]; a.forEach(x=>{ if(x==='-o') O.push([]); else O[O.length-1].push(x); }); const ok=O.some(g=>{ const A=[[]]; g.forEach(x=>{ if(x==='-a') A.push([]); else A[A.length-1].push(x); }); return A.every(one); }); setStatus(ok?0:1); }
  catch(e){ if(!e.m) throw e; printLine(`bash: ${name}: ${e.m}`,'err'); setStatus(2); }
}
function cmdSeq(a){
  let s='\n'; if(a[0]==='-s'){ s=a[1]; a=a.slice(2); } const w=a[0]==='-w'; if(w) a=a.slice(1); if(!a.length||a.some(x=>isNaN(x))){ printLine(a.length?`seq: invalid floating point argument: ‘${a.find(x=>isNaN(x))}’`:'seq: missing operand','err'); return; }
  const N=a.map(Number), from=N.length>1?N[0]:1, by=N.length>2?N[1]:1, to=N[N.length-1], L=[]; if(!by){ printLine("seq: invalid Zero increment value: ‘0’",'err'); return; } for(let v=from,i=0;(by>0?v<=to:v>=to)&&i<1000;i++,v=+(from+by*i).toFixed(6)) L.push(String(v));
  const wd=w?Math.max(...L.map(x=>x.length)):0; if(L.length) printBlock(L.map(x=>x.padStart(wd,'0')).join(s));
}
function cmdXargs(a,elevated){
  let n=0, I=null, i=0; for(;i<a.length&&a[i][0]==='-';i++){ if(a[i]==='--'){ i++; break; } const m=/^-n(\d*)$/.exec(a[i]), r=/^-I(.*)$/.exec(a[i]); if(m) n=+(m[1]||a[++i]); else if(r) I=r[1]||a[++i]; else if(a[i]!=='-r'&&a[i]!=='-0'){ printLine(`xargs: invalid option -- '${a[i].replace(/^-+/,'')[0]}'`,'err'); return; } }
  const cmd=a.slice(i).length?a.slice(i):['echo'], src=world.stdin||[], pre=elevated?['sudo']:[]; world.stdin=null; let bad=false; const go=c=>{ if(--world.budget<0) throw { stop:true }; setStatus(0); execSimple([...pre,...c]); if(world.status) bad=true; };
  if(I) src.filter(l=>l.trim()).forEach(l=>go(cmd.map(x=>x.replaceAll(I,l.trim())))); else { const W=src.flatMap(l=>l.trim().split(/\s+/)).filter(Boolean); if(!W.length){ if(!a.includes('-r')&&cmd[0]==='echo') printLine(''); return; } for(let k=0;k<W.length;k+=n||W.length) go([...cmd,...W.slice(k,k+(n||W.length))]); }
  if(bad) setStatus(123);
}

/* ----------------------------------- files ------------------------------- */
function cmdLn(a,elevated){
  const s=a.some(x=>/^-\w*s/.test(x)), f=a.some(x=>/^-\w*f/.test(x)), P=plainArgs(a), d=D(); if(!P.length){ printLine('ln: missing file operand','err'); return; }
  if(!s){ printLine('(only symbolic links are simulated here:  ln -s target link)','sys'); setStatus(1); return; }
  const to=P[0]; let l=resolvePath(P[1]||to.split('/').pop()); if((fsGet(l)||{}).t==='d') l=(l==='/'?'':l)+'/'+to.split('/').pop(); const name=P[1]||l.split('/').pop();
  if(needsRoot(l)&&!elevated){ printLine(`ln: failed to create symbolic link '${name}': Permission denied`,'err'); return; } if((fsGet(l.replace(/\/[^/]+$/,'')||'/')||{}).t!=='d'){ printLine(`ln: failed to create symbolic link '${name}': No such file or directory`,'err'); return; }
  if(d.fs[l]&&!f){ printLine(`ln: failed to create symbolic link '${name}': File exists`,'err'); return; } d.fs[l]={t:'l',to}; d.links=true; check();
}
const cronDir='/var/spool/cron/crontabs';
/* personal crontabs: the /etc/cron.d line without the user field */
const cronFault=text=>{ const L=toLines(text), i=L.findIndex(l=>{ const s=l.trim(); if(!s||s[0]==='#'||/^\w+\s*=/.test(s)||/^@(reboot|hourly|daily|midnight|weekly|monthly|yearly|annually)\s+\S/.test(s)) return false; const w=s.split(/\s+/); return w.length<6||cronJobs([...w.slice(0,5),'root',...w.slice(5)].join(' '))[0]===null; }); return i<0?null:`"-":${i+1}: bad ${toLines(text)[i].trim().split(/\s+/).length<6?'command':'time field'}\nerrors in crontab file, can't install.`; };
function cmdCrontab(a,elevated){
  const ui=a.indexOf('-u'), who=ui>=0?a[ui+1]:elevated?'root':D().user, d=D(), p=`${cronDir}/${who}`, rest=a.filter((x,i)=>ui<0||(i!==ui&&i!==ui+1)), n=d.fs[p];
  if(ui>=0&&!elevated&&who!==d.user){ printLine('must be privileged to use -u','err'); return; }
  const put=t=>{ const e=cronFault(t); if(e){ printLine(e,'err'); return false; } ['/var/spool','/var/spool/cron'].forEach(x=>{ if(!d.fs[x]) d.fs[x]={t:'d'}; }); if(!d.fs[cronDir]) d.fs[cronDir]={t:'d',o:'root:crontab',m:'730'}; d.fs[p]={t:'f',c:t,o:`${who}:crontab`,m:'600'}; check(); return true; };
  if(rest[0]==='-l'){ if(!n) printLine(`no crontab for ${who}`,'err'); else printBlock(n.c.trimEnd()); return; }
  if(rest[0]==='-r'){ if(!n) printLine(`no crontab for ${who}`,'err'); else { delete d.fs[p]; check(); } return; }
  if(rest[0]==='-e'){ const was=n?n.c:'# Edit this file to introduce tasks to be run by cron.\n# m h  dom mon dow   command\n', tmp='/tmp/crontab.Ud3x9a/crontab'; d.fs['/tmp/crontab.Ud3x9a']={t:'d'}; d.fs[tmp]={t:'f',c:was}; openEditor(tmp,was,elevated); world.editor.done=()=>{ const t=(d.fs[tmp]||{c:was}).c; delete d.fs[tmp]; delete d.fs['/tmp/crontab.Ud3x9a']; if(t===was) printLine('No modification made','sys'); else if(put(t)) printLine('crontab: installing new crontab','sys'); }; return; }
  const src=rest[0]==='-'||(!rest.length&&world.stdin)?(world.stdin||[]).join('\n')+'\n':rest[0]&&(fsGet(resolvePath(rest[0]))||{}).c; if(src===undefined||src===false||!rest.length&&!world.stdin){ printLine(rest[0]?`${rest[0]}: No such file or directory`:'crontab: usage error: file name or - (for stdin) must be specified','err'); return; } put(src);
}

/* ---------------------------------- names -------------------------------- */
/* the public names this world knows; servers of the lab answer as <host> and <host>.rackroom.local */
const DNS={ 'registry.local':'10.10.20.40', 'example.com':'93.184.215.14', 'google.com':'142.250.4.138', 'github.com':'140.82.121.4', 'ubuntu.com':'185.125.190.20', 'archive.ubuntu.com':'91.189.91.82', 'dns.google':'8.8.8.8', 'one.one.one.one':'1.1.1.1' };
function resolveHost(name){
  const n=String(name).toLowerCase().replace(/\.$/,''), short=n.replace(/\.rackroom\.local$/,''), h=toLines((fsGet('/etc/hosts')||{c:''}).c).map(l=>l.replace(/#.*/,'').trim().split(/\s+/)).find(w=>w.slice(1).some(x=>x.toLowerCase()===n)); if(h&&isIP(h[0])) return {ip:h[0],hosts:true};
  const e=D().interfaces.eth0; if(!e.up||!e.ip||!D().routes.some(r=>r.default)||world.net) return {down:true};
  const dev=Object.values(world.devices).find(x=>x.kind==='linux'&&x.hostname.toLowerCase()===short); if(dev&&dev.interfaces.eth0.ip) return {ip:dev.interfaces.eth0.ip}; return Object.hasOwn(DNS,n)?{ip:DNS[n]}:{};
}
function cmdDig(a){
  const short=a.includes('+short'), at=a.find(x=>x[0]==='@'), P=a.filter(x=>!/^[@+-]/.test(x)), type=(P.find(x=>/^(A|AAAA|MX|TXT|NS|CNAME|SOA|PTR)$/i.test(x))||'A').toUpperCase(), name=(P.find(x=>!/^(A|AAAA|MX|TXT|NS|CNAME|SOA|PTR|IN)$/i.test(x))||'').replace(/\.$/,''), srv=at?at.slice(1):'127.0.0.53'; if(!name){ printLine('usage: dig [@server] [+short] <name> [type]','err'); return; }
  const r=resolveHost(name); if(r.down){ printLine(`;; communications error to ${srv}#53: timed out\n;; no servers could be reached`,'err'); setStatus(9); return; } const ip=type==='A'&&!r.hosts?r.ip:null; if(short){ if(ip) printLine(ip); return; }
  printBlock(`\n; <<>> DiG 9.18.28-0ubuntu0.24.04.1-Ubuntu <<>> ${a.join(' ')}\n;; global options: +cmd\n;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${r.ip?'NOERROR':'NXDOMAIN'}, id: ${10000+Math.floor(Math.random()*50000)}\n;; flags: qr rd ra; QUERY: 1, ANSWER: ${ip?1:0}, AUTHORITY: 0, ADDITIONAL: 1\n\n;; QUESTION SECTION:\n;${name}.\t\t\tIN\t${type}\n${ip?`\n;; ANSWER SECTION:\n${name}.\t\t300\tIN\tA\t${ip}\n`:''}\n;; Query time: 4 msec\n;; SERVER: ${srv}#53(${srv}) (UDP)\n;; MSG SIZE  rcvd: ${ip?56:40}`);
}
function cmdNslookup(a){ const n=plainArgs(a)[0]; if(!n){ printLine('usage: nslookup <name>','err'); return; } const r=resolveHost(n); if(r.down){ printLine(';; communications error to 127.0.0.53#53: timed out\n;; no servers could be reached','err'); return; } printLine('Server:\t\t127.0.0.53\nAddress:\t127.0.0.53#53\n'); if(r.ip) printLine(`Non-authoritative answer:\nName:\t${n}\nAddress: ${r.ip}`); else printLine(`** server can't find ${n}: NXDOMAIN`,'err'); }
function cmdHost(a){ const n=plainArgs(a)[0]; if(!n){ printLine('usage: host <name>','err'); return; } const r=resolveHost(n); if(r.down) printLine(`;; communications error to 127.0.0.53#53: timed out\n;; no servers could be reached`,'err'); else if(r.ip) printLine(`${n} has address ${r.ip}`); else printLine(`Host ${n} not found: 3(NXDOMAIN)`,'err'); }

/* ----------------------------- ports and packets ------------------------- */
/* → [{cmd,pid,user,port}] for every listening program */
function listeners(d){
  const R=[]; if(d.services.ssh.running) R.push({cmd:'sshd',pid:612,user:'root',port:22}); if(d.services.nginx.running){ const P=[...(d.nginxNo80?[]:[80]),...(d.nginxTls?[443]:[])]; P.forEach(port=>R.push({cmd:'nginx',pid:2050,user:'root',port},{cmd:'nginx',pid:2051,user:'www-data',port})); }
  Object.entries(d.services).forEach(([k,s])=>{ if(s.port&&s.running) R.push({cmd:k.slice(0,9),pid:svcPid(s),user:s.user||'root',port:s.port}); }); (d.docker.containers||[]).filter(c=>c.running).forEach((c,i)=>((c.ports||'').match(/:(\d+)->/g)||[]).forEach(p=>R.push({cmd:'docker-pr',pid:3300+i,user:'root',port:+/\d+/.exec(p)[0]}))); return R;
}
function cmdLsof(a,elevated){
  const d=D(), head='COMMAND     PID     USER   FD   TYPE DEVICE SIZE/OFF NODE NAME', row=(c,pid,u,fd,ty,dev,sz,nd,nm)=>printLine(`${pad(c,9)} ${String(pid).padStart(5)} ${u.padStart(8)} ${fd.padStart(4)} ${ty.padStart(6)} ${dev.padStart(6)} ${String(sz).padStart(8)} ${String(nd).padStart(4)} ${nm}`);
  if(a.includes('+L1')){ const H=Object.entries(d.services).filter(([k,s])=>s.running&&s.holds); if(!elevated||!H.length){ setStatus(1); return; } printLine('COMMAND     PID     USER   FD   TYPE DEVICE  SIZE/OFF NLINK NODE NAME'); H.forEach(([k,s])=>printLine(`${pad(k.slice(0,9),9)} ${String(svcPid(s)).padStart(5)}     root    3w   REG  252,1 ${String(s.holds).padStart(9)}     0 1311 /var/log/${k}/debug.log (deleted)`)); return; }
  const i=a.findIndex(x=>/^-\w*i/.test(x)); if(i<0){ printLine('(the lab supports  lsof -i,  lsof -i :<port>  and  lsof +L1)','sys'); return; } const q=/:(\d+)/.exec(a[i]+' '+(a[i+1]||'')), names={22:'ssh',80:'http',443:'https'}, num=a.some(x=>/^-\w*[nP]/.test(x));
  const L=listeners(d).filter(r=>(!q||r.port===+q[1])&&(elevated||r.user===d.user)); if(!L.length){ setStatus(1); if(!elevated&&listeners(d).some(r=>!q||r.port===+q[1])&&!world.capture) printLine('(without sudo, lsof only shows your own processes)','sys'); return; }
  printLine(head); L.forEach((r,k)=>row(r.cmd,r.pid,r.user,'6u','IPv4',String(18200+k*7),'0t0','TCP',`*:${num?r.port:names[r.port]||r.port} (LISTEN)`));
}
function cmdTcpdump(a,elevated){
  const e=D().interfaces.eth0, ii=a.indexOf('-i'), dev=ii>=0?a[ii+1]:'eth0', ci=a.indexOf('-c'), n=ci>=0?Math.min(20,Math.max(1,+a[ci+1]||5)):6, port=+(a[a.indexOf('port')+1]||0)||null, hi=a.indexOf('host'), host=hi>=0?a[hi+1]:null;
  if(!elevated){ printLine(`tcpdump: ${dev}: You don't have permission to capture on that device\n(socket: Operation not permitted)`,'err'); return; } if(!['eth0','any','lo'].includes(dev)){ printLine(`tcpdump: ${dev}: No such device exists\n(No such device exists)`,'err'); return; }
  printLine(`tcpdump: verbose output suppressed, use -v[v]... for full protocol decode\nlistening on ${dev}, link-type EN10MB (Ethernet), snapshot length 262144 bytes`,'sys');
  const th=M().threat, me=e.ip, T=[]; if(me&&e.up){ if(th) for(let k=0;k<20;k++) T.push([th,40231+k,me,22,'Flags [S], seq '+(3200481+k*911)+', win 64240, length 0']); for(let k=0;k<20;k++) T.push(k%2?[me,22,JUMPHOST,51822,'Flags [.], ack '+(880+k*36)+', win 501, length 0']:[JUMPHOST,51822,me,22,'Flags [P.], seq '+(880+k*36)+':'+(916+k*36)+', ack 1, win 501, length 36']); if(D().services.nginx.running) for(let k=0;k<4;k++) T.push([GATEWAY,50100+k,me,80,'Flags [S], seq 71'+k+'2, win 64240, length 0']); }
  const hit=T.filter(p=>(!port||p[1]===port||p[3]===port)&&(!host||p[0]===host||p[2]===host)).slice(0,n), t0=simNow(), ts=k=>{ const x=new Date(t0+k*37); return x.toTimeString().slice(0,8)+'.'+String(x%1000).padStart(3,'0')+'218'; };
  hit.forEach((p,k)=>emitLine(`${ts(k)} IP ${p[0]}.${p[1]} > ${p[2]}.${p[3]}: ${p[4]}`)); printLine(`${hit.length} packets captured\n${hit.length} packets received by filter\n0 packets dropped by kernel`,'sys'); if(hit.length<n&&!world.capture) printLine('(nothing more to see; the lab stops the capture for you)','sys');
}

Object.assign(EXTRA_CMDS,{
  printf:cmdPrintf, export:cmdExport, env:cmdEnv, printenv:a=>{ if(!a.length) return cmdEnv([]); a.forEach(k=>{ const r=envRows().find(x=>x[0]===k); if(r) printLine(r[1]); else setStatus(1); }); }, unset:a=>{ const d=D(); d.vars=(d.vars||[]).filter(r=>!a.includes(r[0])); },
  alias:cmdAlias, unalias:a=>{ const d=D(); d.aliases=a.includes('-a')?[]:(d.aliases||[]).filter(r=>!a.includes(r[0])); }, type:cmdType, command:(a,e)=>{ if(/^-[vV]$/.test(a[0]||'')){ if(BUILTINS.includes(a[1])) printLine(a[1]); else if(LINUX_CMDS.includes(a[1])) printLine('/usr/bin/'+a[1]); else setStatus(1); } else if(a.length) execSimple(a); },
  read:cmdRead, test:a=>cmdTest(a,'test'), '[':a=>cmdTest(a,'['), '[[':a=>cmdTest(a,'[['), ':':()=>{}, seq:cmdSeq, xargs:cmdXargs, ln:cmdLn,
  break:()=>{ throw { loop:'break' }; }, continue:()=>{ throw { loop:'continue' }; },
  basename:a=>{ if(!a[0]){ printLine('basename: missing operand','err'); return; } let b=a[0].replace(/\/+$/,'').split('/').pop()||'/'; if(a[1]&&b.endsWith(a[1])&&b!==a[1]) b=b.slice(0,-a[1].length); printLine(b); }, dirname:a=>{ if(!a[0]){ printLine('dirname: missing operand','err'); return; } const p=a[0].replace(/\/+$/,''), i=p.lastIndexOf('/'); printLine(i<0?'.':p.slice(0,i)||'/'); },
  readlink:a=>{ const p=plainArgs(a)[0], l=p&&D().fs[resolvePath(p)]; if(a.some(x=>/^-\w*[fe]/.test(x))&&p) printLine(realPath(resolvePath(p))); else if(l&&l.t==='l') printLine(l.to); else setStatus(1); }, realpath:a=>{ const p=plainArgs(a)[0]; if(p) printLine(realPath(resolvePath(p))); },
  crontab:cmdCrontab, dig:cmdDig, nslookup:cmdNslookup, host:cmdHost, lsof:cmdLsof, tcpdump:cmdTcpdump,
  hostnamectl:()=>printBlock(` Static hostname: ${D().hostname}\n       Icon name: computer-vm\n         Chassis: vm\n  Virtualization: kvm\nOperating System: Ubuntu 24.04.1 LTS\n          Kernel: Linux 6.8.0-45-generic\n    Architecture: x86-64`),
  lsblk:()=>printBlock('NAME   MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS\nvda    252:0    0   40G  0 disk \n└─vda1 252:1    0   40G  0 part /')
});
LINUX_CMDS.push('printf','export','env','printenv','unset','alias','unalias','type','read','test','seq','xargs','ln','basename','dirname','readlink','realpath','crontab','dig','nslookup','host','lsof','tcpdump','hostnamectl','lsblk');
PATH_CMDS.push('ln','basename','dirname','readlink','realpath','[','test','crontab');
