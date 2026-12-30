/* ============================================================================
   rackroom — operations tools
   Permissions, users and groups, systemd units, processes, archives, cron,
   TLS, ssh keys, fail2ban, docker compose and Prometheus. Everything here acts
   on plain device data, so js/persist.js can store and restore it.
============================================================================ */
"use strict";
const simNow=()=>Date.now()+(world.events.skew||0);
const deny=(who,f)=>printLine(`${who}: ${f}: Permission denied`,'err');
const plainArgs=a=>a.filter(x=>!x.startsWith('-'));

/* ------------------------------- permissions ----------------------------- */
function rwx(m){
  const p=m.padStart(4,'0'), sp=+p[0], s=[...p.slice(1)].map(d=>(d&4?'r':'-')+(d&2?'w':'-')+(d&1?'x':'-')).join('').split('');
  if(sp&4) s[2]=s[2]==='x'?'s':'S'; if(sp&2) s[5]=s[5]==='x'?'s':'S'; if(sp&1) s[8]=s[8]==='x'?'t':'T'; return s.join('');
}
function applyMode(cur,spec,isDir){
  if(/^[0-7]{3,4}$/.test(spec)) return spec.replace(/^0(?=\d{3}$)/,'');
  const m=cur.slice(-3).split('').map(Number);
  for(const part of spec.split(',')){
    const k=/^([ugoa]*)([+\-=])([rwxX]*)$/.exec(part); if(!k) return null;
    const bits=[...k[3]].reduce((s,c)=>s|({r:4,w:2,x:1,X:isDir||m.some(d=>d&1)?1:0}[c]),0), who=!k[1]||k[1].includes('a')?'ugo':k[1];
    [...'ugo'].forEach((w,i)=>{ if(who.includes(w)) m[i]=k[2]==='+'?m[i]|bits:k[2]==='-'?m[i]&~bits:bits; });
  }
  return (cur.length>3?cur[0]:'')+m.join('');
}
const treeOf=p=>Object.keys(D().fs).filter(k=>k===p||k.startsWith(p==='/'?'/':p+'/'));
function setMode(n,m){ n.m=m; n.x=n.t==='f'&&/[1357]/.test(m.slice(-3)); }
function cmdChmod(a,elevated){
  const spec=a.find(x=>/^[0-7]{3,4}$/.test(x)||/^[ugoa]*[+\-=][rwxX]*(,[ugoa]*[+\-=][rwxX]*)*$/.test(x)&&x!=='-R'), rec=a.includes('-R'), files=a.filter(x=>x!==spec&&x!=='-R'&&x!=='-v');
  if(!spec){ printLine(files.length>1?`chmod: invalid mode: ‘${files[0]}’\nTry 'chmod --help' for more information.`:'chmod: missing operand','err'); return; }
  if(!files.length){ printLine(`chmod: missing operand after ‘${spec}’`,'err'); return; }
  files.forEach(f=>{ const p=resolvePath(f), n=fsGet(p); if(!n){ printLine(`chmod: cannot access '${f}': No such file or directory`,'err'); return; }
    if(!elevated&&ownerOf(p,n)[0]!==(world.asUser||D().user)){ printLine(`chmod: changing permissions of '${f}': Operation not permitted`,'err'); return; }
    (rec?treeOf(p):[p]).forEach(k=>{ const x=D().fs[k]; setMode(x,applyMode(modeOf(x),spec,x.t==='d')); }); });
  check();
}
function cmdChown(a,elevated){
  const rec=a.includes('-R'), [who,...files]=plainArgs(a);
  if(!who||!files.length){ printLine('chown: missing operand','err'); return; }
  const [u,g]=who.split(':');
  if(u&&!passwdRows().some(r=>r[0]===u)){ printLine(`chown: invalid user: ‘${who}’`,'err'); return; }
  if(g&&!groupRows().some(r=>r[0]===g)){ printLine(`chown: invalid group: ‘${who}’`,'err'); return; }
  files.forEach(f=>{ const p=resolvePath(f), n=fsGet(p); if(!n){ printLine(`chown: cannot access '${f}': No such file or directory`,'err'); return; }
    if(!elevated){ printLine(`chown: changing ownership of '${f}': Operation not permitted`,'err'); return; }
    (rec?treeOf(p):[p]).forEach(k=>{ const x=D().fs[k], o=ownerOf(k,x); x.o=(u||o[0])+':'+(g||(who.endsWith(':')?u:o[1])); }); });
  check();
}
function cmdStat(a){
  const ci=a.indexOf('-c'), fmt=ci>=0?a[ci+1]:null, files=a.filter((x,i)=>!x.startsWith('-')&&!(ci>=0&&i===ci+1)); if(!files.length){ printLine('stat: missing operand','err'); return; }
  files.forEach(f=>{ const p=resolvePath(f), n=fsGet(p); if(!n){ printLine(`stat: cannot statx '${f}': No such file or directory`,'err'); return; }
    const [u,g]=ownerOf(p,n), m=modeOf(n), V={a:m,A:(n.t==='d'?'d':'-')+rwx(m),U:u,G:g,n:f,s:n.t==='d'?4096:nodeSize(n)};
    if(fmt) printLine(fmt.replace(/%([aAUGns])/g,(x,k)=>V[k])); else printBlock(`  File: ${f}\n  Size: ${V.s}\t${n.t==='d'?'directory':'regular file'}\nAccess: (${m.padStart(4,'0')}/${V.A})  Uid: ${u}   Gid: ${g}`); });
}

/* ------------------------------ users & groups --------------------------- */
const saveGroups=R=>putFile('/etc/group',R.map(g=>[g[0],g[1],g[2],g[3]||''].join(':')).join('\n')+'\n');
function cmdId(cmd,name){
  const r=passwdRows().find(x=>x[0]===name); if(!r&&name!=='root'){ printLine(`${cmd}: ‘${name}’: no such user`,'err'); return; }
  const G=groupsOf(name); if(cmd==='groups'){ printLine(`${name===D().user?'':name+' : '}${G.map(g=>g[0]).join(' ')}`); return; }
  const uid=r?r[2]:'0', un=uid==='0'?'root':name; printLine(`uid=${uid}(${un}) gid=${G[0][2]}(${G[0][0]}) groups=${G.map(g=>`${g[2]}(${g[0]})`).join(',')}`);
}
function userAdd(name,id,a,R){
  const d=D(), si=a.indexOf('-s'), si2=a.indexOf('--shell'), sh=a[(si>=0?si:si2)+1]; if((si>=0||si2>=0)&&sh) R[R.length-1][6]=sh;
  if(!/^[a-z_][a-z0-9_-]*$/.test(name)){ printLine(`useradd: invalid user name '${name}'`,'err'); return; }
  const gi=a.findIndex(x=>x==='-G'||x==='--groups'), want=gi>=0?a[gi+1].split(','):[], missing=want.find(g=>!groupRows().some(r=>r[0]===g));
  if(missing){ printLine(`useradd: group '${missing}' does not exist`,'err'); return; }
  if(a.includes('-m')) d.fs['/home/'+name]={t:'d',m:'750',o:`${name}:${name}`};
  const G=groupRows(); G.push([name,'x',String(id),'']); want.forEach(g=>addMember(G,g,name)); saveGroups(G); savePasswd(R); check();
}
function addMember(G,g,u){ const r=G.find(x=>x[0]===g), m=(r[3]||'').split(',').filter(Boolean); if(!m.includes(u)) m.push(u); r[3]=m.join(','); }
/* usermod -G replaces the list, -aG adds to it: the classic way to lose sudo */
function userGroups(name,a){
  const gi=a.findIndex(x=>/^-a?G$/.test(x)||x==='--groups'); if(gi<0) return true;
  const want=(a[gi+1]||'').split(',').filter(Boolean), G=groupRows(), missing=want.find(g=>!G.some(r=>r[0]===g));
  if(missing||!want.length){ printLine(`usermod: group '${missing||''}' does not exist`,'err'); return false; }
  const append=a[gi].includes('a')||a.includes('-a')||a.includes('--append');
  if(!append) G.forEach(r=>{ r[3]=(r[3]||'').split(',').filter(x=>x&&x!==name).join(','); });
  want.forEach(g=>addMember(G,g,name)); saveGroups(G); return true;
}
function cmdGroupadd(cmd,a,elevated){
  const g=plainArgs(a).pop(), G=groupRows(); if(!elevated){ printLine(`${cmd}: Permission denied.\n${cmd}: cannot lock /etc/group; try again later.`,'err'); return; }
  if(!g){ printLine(`Usage: ${cmd} [options] GROUP`,'err'); return; } const has=G.some(r=>r[0]===g);
  if(cmd==='groupadd'){ if(has){ printLine(`groupadd: group '${g}' already exists`,'err'); return; } if(!/^[a-z_][a-z0-9_-]*$/.test(g)){ printLine(`groupadd: '${g}' is not a valid group name`,'err'); return; } G.push([g,'x',String(Math.max(1000,...G.map(r=>+r[2]).filter(n=>n<60000))+1),'']); saveGroups(G); return; }
  if(!has){ printLine(`groupdel: group '${g}' does not exist`,'err'); return; } if(passwdRows().some(r=>r[0]===g)){ printLine(`groupdel: cannot remove the primary group of user '${g}'`,'err'); return; } saveGroups(G.filter(r=>r[0]!==g));
}
function cmdGpasswd(a,elevated){
  const op=a[0], [u,g]=a.slice(1), G=groupRows(), r=G.find(x=>x[0]===g); if(!elevated){ printLine('gpasswd: Permission denied.','err'); return; }
  if(!['-a','-d'].includes(op)||!u||!g){ printLine('Usage: gpasswd -a USER GROUP   |   gpasswd -d USER GROUP','err'); return; }
  if(!r){ printLine(`gpasswd: group '${g}' does not exist in /etc/group`,'err'); return; }
  if(!passwdRows().some(x=>x[0]===u)){ printLine(`gpasswd: user '${u}' does not exist`,'err'); return; }
  const m=(r[3]||'').split(',').filter(Boolean); if(op==='-d'&&!m.includes(u)){ printLine(`gpasswd: user '${u}' is not a member of '${g}'`,'err'); return; }
  printLine(op==='-a'?`Adding user ${u} to group ${g}`:`Removing user ${u} from group ${g}`); r[3]=(op==='-a'?[...m.filter(x=>x!==u),u]:m.filter(x=>x!==u)).join(','); saveGroups(G);
}
/* sudoers: one rule per line, "user HOST=(runas) [NOPASSWD:] command[, command]" */
function sudoersRules(text){
  const R=[]; let bad=0; toLines(text).forEach((l,i)=>{ const s=l.replace(/#.*$/,'').trim(); if(!s||bad||/^(Defaults|@includedir)\b/.test(s)) return;
    const m=/^(%?[a-z_][\w-]*|ALL)\s+(\w[\w.-]*)\s*=\s*(\([^)]*\))?\s*((?:NOPASSWD|PASSWD)\s*:)?\s*(\S.*)$/.exec(s), cmds=m&&m[5].split(',').map(x=>x.trim());
    if(!m||cmds.some(c=>c!=='ALL'&&!c.startsWith('/'))) bad=i+1; else R.push({who:m[1],runas:m[3]||'',nopass:!!m[4]&&/NOPASSWD/.test(m[4]),cmds}); });
  return { rules:R, bad };
}
function cmdVisudo(a,elevated){
  if(!elevated){ printLine('visudo: /etc/sudoers: Permission denied','err'); return; }
  const fi=a.findIndex(x=>/^-c?f$/.test(x)), f=(fi>=0&&a[fi+1])||'/etc/sudoers';
  if(!a.some(x=>/^-\w*c/.test(x))){ printLine('(interactive visudo is not simulated: edit the file under /etc/sudoers.d with nano, then check it with  sudo visudo -cf <file>)','sys'); return; }
  const n=fsGet(resolvePath(f)); if(!n||n.t!=='f'){ printLine(`visudo: unable to open ${f}: No such file or directory`,'err'); return; }
  const r=sudoersRules(n.c); if(r.bad){ printLine(`${f}:${r.bad}:1: syntax error\n${toLines(n.c)[r.bad-1]}\n^`,'err'); return; }
  printLine(`${f}: parsed OK`,'ok'); (world.events.sudoers_ok=world.events.sudoers_ok||{})[resolvePath(f)]=n.c; check();
}

/* --------------------------- processes and services ---------------------- */
function loadAvg(d){ d=d||D(); const h=(d.procs||[]).filter(p=>p.hog).length; return h?[(h*2.6+0.12).toFixed(2),(h*2.4+0.2).toFixed(2),(h*1.7+0.1).toFixed(2)]:d.wasBusy?['0.64','4.87','4.51']:['0.08','0.03','0.01']; }
function procTable(){
  const d=D(), n=(u,pid,c,m,cmd,tty)=>({u,pid,c,m,cmd,tty:tty||'?'});
  const R=[n('root',1,0,.2,'/sbin/init')];
  if(d.services.ssh.running) R.push(n('root',612,0,.3,'/usr/sbin/sshd -D'));
  R.push(n(d.user,1803,0,.1,'-bash','pts/0'));
  if(d.services.nginx.running) R.push(n('root',2050,0,.4,'nginx: master process'),n('www-data',2051,0,.2,'nginx: worker process'));
  Object.entries(d.services).forEach(([k,s])=>{ if(['nginx','ssh'].includes(k)||!s.running) return; R.push(n(s.user||(s.unit&&s.unit.User)||'root',svcPid(s),.1,.6,s.cmd||(s.unit&&s.unit.ExecStart)||'/usr/bin/'+k)); });
  (d.procs||[]).forEach(p=>R.push(n(p.user,p.pid,p.cpu,p.mem,p.cmd))); return R;
}
const svcPid=s=>s.pid||(s.pid=2300+Math.floor(Math.random()*5000));
function cmdPs(a){
  const s=a.join(' '), full=/aux/.test(s)||a.includes('-ef')||/\ba\b/.test(s); let R=procTable();
  if(!full){ printBlock('    PID TTY          TIME CMD\n   1803 pts/0    00:00:00 bash\n   2210 pts/0    00:00:00 ps'); return; }
  if(/--sort[= ]-?(%?cpu|pcpu)/.test(s)) R=R.sort((x,y)=>y.c-x.c); if(/--sort[= ]-?(%?mem|pmem)/.test(s)) R=R.sort((x,y)=>y.m-x.m);
  printLine('USER         PID %CPU %MEM TTY      STAT START   TIME COMMAND'); R.forEach(procLine);
}
const procLine=r=>printLine(`${pad(r.u,8)} ${String(r.pid).padStart(7)} ${r.c.toFixed(1).padStart(4)} ${r.m.toFixed(1).padStart(4)} ${pad(r.tty,8)} ${r.c>50?'R   ':'S   '} 03:0${r.pid%10}   ${r.c>50?'9:41':'0:00'} ${r.cmd}`,r.c>50&&!world.capture?'warn':'out');
function cmdTop(){
  const R=procTable().sort((x,y)=>y.c-x.c), busy=Math.min(99.4,R.reduce((s,r)=>s+r.c,0)/4);
  printLine(`top - ${new Date().toTimeString().slice(0,8)} up 3 days,  4:21,  1 user,  load average: ${loadAvg().join(', ')}\nTasks: ${108+R.length} total,   ${1+R.filter(r=>r.c>50).length} running\n%Cpu(s): ${busy.toFixed(1)} us,  0.6 sy, ${(99.4-busy).toFixed(1)} id\nMiB Mem :   3911.5 total,   2457.6 free,    612.0 used\n`);
  printLine('USER         PID %CPU %MEM TTY      STAT START   TIME COMMAND'); R.slice(0,10).forEach(procLine);
  printLine('(one snapshot, like  top -b -n 1)','sys'); if(world.events) world.events.load_seen=true;
}
/* end a process; a systemd service follows its Restart= policy */
function killPid(pid,sig){
  const d=D(), p=(d.procs||[]).find(x=>x.pid===pid);
  if(p){ d.procs=d.procs.filter(x=>x!==p); if(p.hog&&!d.procs.some(x=>x.hog)) d.wasBusy=true; return true; }
  const s=Object.entries(d.services).find(([k,x])=>x.running&&(k==='nginx'?pid===2050:k==='ssh'?pid===612:x.pid===pid)); if(!s) return false;
  serviceDied(s[0],sig); return true;
}
function serviceDied(name,sig){
  const d=D(), S=d.services[name], hard=sig===9, policy=(S.unit&&S.unit.Restart)||'no', old=S.pid;
  logJournal(d,name,hard?`${name}.service: Main process exited, code=killed, status=9/KILL`:`${name}.service: Deactivated successfully.`); S.running=false; S.pid=null; S.failed=hard;
  if(policy==='always'||(policy==='on-failure'&&hard)){ S.restarts=(S.restarts||0)+1; S.failed=false; logJournal(d,name,`${name}.service: Scheduled restart job, restart counter is at ${S.restarts}.`); S.running=true; while(svcPid(S)===old) S.pid=null; logJournal(d,name,`Started ${name}.service - ${S.desc||name}.`); world.events['revived_'+name]=true; }
}
function cmdKill(cmd,a,elevated){
  let sig=15; const rest=[]; for(let i=0;i<a.length;i++){ const m=/^-(?:SIG)?(9|KILL|15|TERM|1|HUP)$/.exec(a[i]); if(a[i]==='-s'){ sig=/KILL|^9$/.test(a[++i]||'')?9:15; continue; } if(m) sig=/^(9|KILL)$/.test(m[1])?9:15; else if(!a[i].startsWith('-')) rest.push(a[i]); }
  if(!rest.length){ printLine(`${cmd}: usage: ${cmd} [-9] ${cmd==='kill'?'pid …':'pattern'}`,'err'); return; }
  const R=procTable(), hits=cmd==='kill'?rest.map(x=>R.find(r=>r.pid===+x)||{miss:x}):R.filter(r=>r.cmd.includes(rest[0]));
  if(!hits.length){ world.status=1; return; }
  hits.forEach(r=>{ if('miss' in r){ printLine(/^\d+$/.test(r.miss)?`bash: kill: (${r.miss}) - No such process`:`bash: kill: ${r.miss}: arguments must be process or job IDs`,'err'); return; }
    if(!elevated&&r.u!==D().user){ printLine(cmd==='kill'?`bash: kill: (${r.pid}) - Operation not permitted`:`pkill: killing pid ${r.pid} failed: Operation not permitted`,'err'); return; }
    if(r.pid===1||r.pid===1803||r.pid===612){ printLine('(that would end your own session; the lab keeps it running)','sys'); return; } killPid(r.pid,sig); });
  renderRack(); check();
}
const cmdPgrep=a=>{ const p=plainArgs(a)[0]||'', R=procTable().filter(r=>r.cmd.includes(p)); if(!R.length||!p){ world.status=1; return; } R.forEach(r=>printLine(a.some(x=>/^-\w*[al]/.test(x))?`${r.pid} ${r.cmd}`:String(r.pid))); };
/* waiting moves the lab clock, so timers such as an alert's "for:" can pass */
/* js/monitor.js sends due notifications from here */
const CLOCK_HOOKS=[];
function cmdSleep(a){ const m=/^(\d+(?:\.\d+)?)([smh]?)$/.exec(a[0]||''); if(!m){ printLine(a[0]?`sleep: invalid time interval ‘${a[0]}’`:'sleep: missing operand','err'); return; } const s=+m[1]*({m:60,h:3600}[m[2]]||1); promTick(); world.events.skew=(world.events.skew||0)+s*1000; if(s>=5) printLine(`(${s} seconds pass)`,'sys'); promTick(); }

/* systemd units written by the player live in /etc/systemd/system */
const UNIT_HOOK=Object.create(null);                 // service → { start(d,S)→error|null, reload(d,S) }
const unitPath=svc=>`/etc/systemd/system/${svc}.service`;
function parseUnit(text){ const u={}; let sec=''; toLines(text).forEach(l=>{ const s=l.trim(), h=/^\[(\w+)\]$/.exec(s), k=/^(\w+)\s*=\s*(.*)$/.exec(s); if(h) sec=h[1]; else if(k&&sec) u[k[1]]=k[2]; }); return u; }
function loadUnit(svc){ const n=fsGet(unitPath(svc)); if(!n||n.t!=='f') return; const S=D().services, u=parseUnit(n.c); S[svc]=Object.assign(S[svc]||{running:false,enabled:false},{installed:true,unit:u,loaded:n.c,desc:u.Description||svc}); }
const unitStale=svc=>{ const s=D().services[svc], n=fsGet(unitPath(svc)); return !!(s&&s.unit&&n&&n.c!==s.loaded); };
function systemctlExtra(a,elevated){
  const act=a[0], S=D().services, name=x=>(x||'').replace(/\.service$/,'');
  if(act==='daemon-reload'){ if(!elevated){ printLine('Failed to reload daemon: Access denied   (try: sudo systemctl daemon-reload)','err'); return true; }
    childrenOf('/etc/systemd/system').filter(f=>f.endsWith('.service')).forEach(f=>loadUnit(name(f))); world.events.daemon_reload=true; check(); return true; }
  if(a.includes('--now')&&['enable','disable'].includes(act)){ const rest=a.filter(x=>x!=='--now'); cmdSystemctl(rest,elevated); if(!world.status) cmdSystemctl([act==='enable'?'start':'stop',...rest.slice(1)],elevated); return true; }
  if(act==='--failed'||(act==='list-units'&&a.includes('--failed'))){ const F=Object.entries(S).filter(([k,s])=>s.failed); printLine('  UNIT                     LOAD   ACTIVE SUB    DESCRIPTION'); F.forEach(([k,s])=>printLine(`● ${pad(k+'.service',24)} loaded failed failed ${s.desc||k}`,'warn')); printLine(`\n${F.length} loaded units listed.`); return true; }
  if(act==='kill'){ const i=a.findIndex(x=>x==='-s'||x==='--signal'), sig=/KILL|\b9\b/.test((i>=0?a[i+1]:'')+' '+(a.find(x=>/^--signal=/.test(x))||''))?9:15, svc=name(a.filter((x,k)=>k&&!x.startsWith('-')&&k!==i+1||k&&i<0&&!x.startsWith('-')).pop());
    if(!elevated){ printLine(`Failed to kill unit ${svc}.service: Access denied`,'err'); return true; } if(!S[svc]||!S[svc].running||svc==='ssh'){ printLine(`Failed to kill unit ${svc}.service: Unit ${svc}.service not loaded.`,'err'); return true; } serviceDied(svc,sig); renderRack(); check(); return true; }
  const svc=name(a[1]); if(svc&&!S[svc]) loadUnit(svc);
  if(act==='cat'){ const n=fsGet(unitPath(svc)); if(!n) printLine(`No files found for ${svc}.service.`,'err'); else printBlock(`# ${unitPath(svc)}\n${n.c.trimEnd()}`); return true; }
  return false;
}
function unitStatus(action,svc){
  const d=D(), s=d.services[svc];
  if(action==='is-active'){ printLine(s.running?'active':s.failed?'failed':'inactive',s.running?'ok':'warn'); world.status=s.running?0:3; return; }
  if(action==='is-enabled'){ printLine(s.enabled?'enabled':'disabled',s.enabled?'ok':'warn'); world.status=s.enabled?0:1; return; }
  if(unitStale(svc)) printLine(`Warning: The unit file, source configuration file or drop-ins of ${svc}.service changed on disk. Run 'systemctl daemon-reload' to reload units.`,'warn');
  printBlock(`${s.failed?'×':s.running?'●':'○'} ${svc}.service - ${s.desc||svc}\n     Loaded: loaded (${s.unit?unitPath(svc):`/usr/lib/systemd/system/${svc}.service`}; ${s.enabled?'enabled':'disabled'}; preset: enabled)\n     Active: ${s.running?'active (running) since Sun 2026-10-04 03:12:40 UTC':s.failed?`failed (Result: exit-code)`:'inactive (dead)'}${s.running?`\n   Main PID: ${svcPid(s)} (${(s.cmd||(s.unit&&s.unit.ExecStart)||svc).split(/\s/)[0].split('/').pop()})`:''}\n`,s.running?'ok':'warn');
  (d.journal||[]).filter(e=>e.u===svc).slice(-5).forEach(e=>printLine(e.l,/fail|error/i.test(e.l)?'warn':'out')); if(!s.running) world.status=3;
}
function unitChange(action,svc){
  const d=D(), S=d.services[svc], H=UNIT_HOOK[svc]||{};
  if(unitStale(svc)) printLine(`Warning: The unit file, source configuration file or drop-ins of ${svc}.service changed on disk. Run 'systemctl daemon-reload' to reload units.`,'warn');
  if(action==='stop'||action==='restart'){ d.disk.held-=(S.holds||0); S.holds=0; if(S.running) logJournal(d,svc,`Stopped ${svc}.service - ${S.desc||svc}.`); S.running=false; S.failed=false; S.pid=null; }
  if(action==='reload'){
    if(!S.running){ printLine(`${svc}.service is not active, cannot reload.`,'err'); return; }
    if(!H.reload){ printLine(`Failed to reload ${svc}.service: Job type reload is not applicable for unit ${svc}.service.`,'err'); return; } H.reload(d,S); return; }
  if((action==='start'||action==='restart')&&!S.running){
    const u=S.unit; let err=null;
    if(u){ const exe=(u.ExecStart||'').split(/\s+/)[0], n=exe&&fsGet(exe);
      if(!u.ExecStart){ printLine(`Failed to ${action} ${svc}.service: Unit ${svc}.service has a bad unit file setting.`,'err'); return; }
      if(u.User&&!passwdRows().some(r=>r[0]===u.User)) err=[`${svc}.service: Failed to determine user credentials: No such process`,`${svc}.service: Main process exited, code=exited, status=217/USER`];
      else if(!n) err=[`${svc}.service: Unable to locate executable '${exe}': No such file or directory`,`${svc}.service: Main process exited, code=exited, status=203/EXEC`];
      else if(!n.x) err=[`${svc}.service: Failed to execute ${exe}: Permission denied`,`${svc}.service: Main process exited, code=exited, status=203/EXEC`]; }
    if(err){ err.concat(`${svc}.service: Failed with result 'exit-code'.`).forEach(l=>logJournal(d,svc,l)); S.failed=true; printLine(`(systemctl returns without an error for Type=simple units. Look at the result:  systemctl status ${svc})`,'sys'); return; }
    const he=H.start&&H.start(d,S); if(he){ logJournal(d,svc,he,svc+'['+(1000+Math.floor(Math.random()*8000))+']'); logJournal(d,svc,`${svc}.service: Failed with result 'exit-code'.`); S.failed=true; printBlock(`Job for ${svc}.service failed because the control process exited with error code.\nSee "systemctl status ${svc}.service" and "journalctl -xeu ${svc}.service" for details.`,'err'); return; }
    S.running=true; S.failed=false; svcPid(S); logJournal(d,svc,`Started ${svc}.service - ${S.desc||svc}.`); }
  if(action==='enable'){ if(S.unit&&!S.unit.WantedBy){ printLine(`The unit files have no installation config (WantedBy=, RequiredBy=, UpheldBy=, Also=, or Alias= settings in the [Install] section). This means they are not meant to be enabled using systemctl.`,'err'); return; } if(!S.enabled) printLine(`Created symlink /etc/systemd/system/multi-user.target.wants/${svc}.service → ${S.unit?unitPath(svc):`/usr/lib/systemd/system/${svc}.service`}.`,'sys'); S.enabled=true; }
  if(action==='disable') S.enabled=false;
}

/* --------------------------------- packages ------------------------------ */
function aptInstall(pkg){
  const p=APT[pkg], d=D(); if(d.packages.includes(pkg)){ printBlock(`Reading package lists... Done\nBuilding dependency tree... Done\n${pkg} is already the newest version (${p.ver}).\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.`); return; }
  printBlock(`Reading package lists... Done\nBuilding dependency tree... Done\nThe following NEW packages will be installed:\n  ${pkg}\n0 upgraded, 1 newly installed, 0 to remove and 0 not upgraded.\nGet:1 http://archive.ubuntu.com/ubuntu noble/universe amd64 ${pkg} amd64 ${p.ver}\nUnpacking ${pkg} (${p.ver}) ...\nSetting up ${pkg} (${p.ver}) ...`);
  d.packages.push(pkg); p.setup(d); if(p.svc) printLine('invoke-rc.d: policy-rc.d denied execution of start.   (service installed but not started)','sys'); renderRack(); check();
}
const svcOf=(desc,port,chip,cmd,user)=>({installed:true,running:false,enabled:false,desc,port,chip,cmd,user});

/* ------------------------- copy, archives, compare, cron ----------------- */
function cmdCpMv(cmd,a,elevated){
  const rec=a.some(x=>/^-\w*[rRa]/.test(x)), P=plainArgs(a), dst=P.pop(), d=D();
  if(!P.length){ printLine(dst?`${cmd}: missing destination file operand after '${dst}'`:`${cmd}: missing file operand`,'err'); return; }
  P.forEach(f=>{ const s=resolvePath(f), n=fsGet(s); if(!n){ printLine(`${cmd}: cannot stat '${f}': No such file or directory`,'err'); return; }
    if(n.t==='d'&&cmd==='cp'&&!rec){ printLine(`cp: -r not specified; omitting directory '${f}'`,'err'); return; }
    let t=resolvePath(dst); const tn=fsGet(t); if(tn&&tn.t==='d') t=(t==='/'?'':t)+'/'+s.split('/').pop();
    if(t===s||t.startsWith(s+'/')){ printLine(`${cmd}: '${f}' and '${dst}' are the same file`,'err'); return; }
    const par=fsGet(t.replace(/\/[^/]+$/,'')||'/'); if(!par||par.t!=='d'){ printLine(`${cmd}: cannot create regular file '${dst}': No such file or directory`,'err'); return; }
    if(n.t==='f'&&!canRead(s,n)){ printLine(`cp: cannot open '${f}' for reading: Permission denied`,'err'); return; }
    if(!elevated&&(needsRoot(t)||(cmd==='mv'&&needsRoot(s)))){ printLine(`${cmd}: cannot ${cmd==='cp'?'create regular file':'move'} '${cmd==='cp'?dst:f}': Permission denied`,'err'); return; }
    treeOf(s).forEach(k=>{ const c=JSON.parse(JSON.stringify(d.fs[k])), to=t+k.slice(s.length); if(cmd==='cp'){ delete c.o; delete c.heldBy; } if(c.t==='f'){ d.fs[to]=c; if(to==='/etc/ssh/sshd_config') parseSshd(c.c); } else d.fs[to]=c; if(cmd==='mv') delete d.fs[k]; }); });
  check();
}
function cmdTar(a,elevated){
  let f='', arch=null, C=null; const paths=[];
  for(let i=0;i<a.length;i++){ const t=a[i]; if(t==='-C'||t==='--directory') C=a[++i]; else if(i===0||/^-[a-zA-Z]+$/.test(t)){ f+=t.replace(/^-/,''); if(/f$/.test(t)) arch=a[++i]; } else if(!t.startsWith('--')) paths.push(t); }
  const mode=['c','x','t'].filter(m=>f.includes(m)), d=D();
  if(mode.length!==1){ printLine("tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options\nTry 'tar --help' or 'tar --usage' for more information.",'err'); return; }
  if(!arch){ printLine('tar: Refusing to write archive contents to terminal (missing -f option?)','err'); return; }
  const ap=resolvePath(arch), base=C?resolvePath(C):d.cwd;
  if(C&&!(fsGet(base)||{}).t){ printLine(`tar: ${C}: Cannot open: No such file or directory\ntar: Error is not recoverable: exiting now`,'err'); return; }
  if(mode[0]==='c'){
    if(!paths.length){ printLine('tar: Cowardly refusing to create an empty archive','err'); return; }
    if(needsRoot(ap)&&!elevated){ printLine(`tar (child): ${arch}: Cannot open: Permission denied\ntar (child): Error is not recoverable: exiting now`,'err'); return; }
    if((fsGet(ap.replace(/\/[^/]+$/,'')||'/')||{}).t!=='d'){ printLine(`tar (child): ${arch}: Cannot open: No such file or directory`,'err'); return; }
    if(paths.some(p=>p.startsWith('/'))) printLine("tar: Removing leading `/' from member names",'sys');
    const E=[]; let bad=false; paths.forEach(p=>{ const s=p.startsWith('/')?resolvePath(p):resolvePath(base+'/'+p), n=fsGet(s); if(!n){ printLine(`tar: ${p}: Cannot stat: No such file or directory`,'err'); bad=true; return; }
      treeOf(s).sort().forEach(k=>{ const x=d.fs[k]; if(k===ap) return; if(x.t==='f'&&!canRead(k,x)){ printLine(`tar: ${k}: Cannot open: Permission denied`,'err'); bad=true; return; } const name=(p.replace(/^\/+/,'').replace(/\/$/,'')+k.slice(s.length)); E.push([name+(x.t==='d'?'/':''),JSON.parse(JSON.stringify({...x,o:ownerOf(k,x).join(':'),m:modeOf(x)}))]); if(f.includes('v')) printLine(name+(x.t==='d'?'/':'')); }); });
    if(bad) printLine('tar: Exiting with failure status due to previous errors','err');
    d.fs[ap]={t:'f',c:'\u001f\ufffd\b (gzip compressed data)\n',tar:E}; return check();
  }
  const n=fsGet(ap); if(!n||n.t!=='f'){ printLine(`tar (child): ${arch}: Cannot open: No such file or directory\ntar: Error is not recoverable: exiting now`,'err'); return; }
  if(!n.tar){ printLine('\ngzip: stdin: not in gzip format\ntar: Child returned status 1\ntar: Error is not recoverable: exiting now','err'); return; }
  if(mode[0]==='t'){ n.tar.forEach(([k,x])=>printLine(f.includes('v')?`${x.t==='d'?'d':'-'}${rwx(x.m)} ${x.o.replace(':','/')} ${String(x.t==='d'?0:nodeSize(x)).padStart(8)} 2026-10-04 03:11 ${k}`:k)); (world.events.tar_listed=world.events.tar_listed||{})[ap]=true; return check(); }
  if(needsRoot(base+'/x')&&!elevated){ printLine(`tar: ${n.tar[0][0]}: Cannot open: Permission denied`,'err'); return; }
  n.tar.forEach(([k,x])=>{ const p=(base==='/'?'':base)+'/'+k.replace(/\/$/,''); p.split('/').slice(1,-1).reduce((q,s)=>{ q+='/'+s; if(!d.fs[q]) d.fs[q]={t:'d'}; return q; },''); const c=JSON.parse(JSON.stringify(x)); if(!elevated) delete c.o; d.fs[p]=c; if(f.includes('v')) printLine(k); });
  check();
}
function cmdDiff(a){
  let [x,y]=plainArgs(a), px=resolvePath(x||''), py=resolvePath(y||''), A=fsGet(px), B=fsGet(py); if(!x||!y){ printLine('diff: missing operand','err'); return; }
  /* a directory and a file: compare with the file of that name inside the directory */
  if(A&&B&&A.t!==B.t){ const into=(d,p)=>d.replace(/\/$/,'')+'/'+p.split('/').pop(); if(A.t==='d'){ x=into(x,py); px=resolvePath(x); A=fsGet(px); } else { y=into(y,px); py=resolvePath(y); B=fsGet(py); } if(A&&B&&A.t!==B.t){ printLine(`File ${x} is a ${A.t==='d'?'directory':'regular file'} while file ${y} is a ${B.t==='d'?'directory':'regular file'}`); world.status=1; return; } }
  if(!A||!B){ printLine(`diff: ${A?y:x}: No such file or directory`,'err'); world.status=2; return; }
  const file=(p,q,n1,n2)=>{ if(!canRead(p,fsGet(p))||!canRead(q,fsGet(q))){ deny('diff',canRead(p,fsGet(p))?n2:n1); return false; } const R=lineDiff(toLines(fsGet(p).c),toLines(fsGet(q).c)); if(!R.some(r=>r[0]!==' ')) return true; R.filter(r=>r[0]!==' ').forEach(([s,l])=>printLine((s==='-'?'< ':'> ')+l,s==='-'?'del':'ok')); return false; };
  let same=true;
  if(A.t==='d'&&B.t==='d'){ const kids=p=>treeOf(p).map(k=>k.slice(p.length)).filter(Boolean), KA=kids(px), KB=kids(py);
    [...new Set([...KA,...KB])].sort().forEach(k=>{ const only=!KA.includes(k)?y:!KB.includes(k)?x:null, cut=k.lastIndexOf('/'); if(only){ same=false; printLine(`Only in ${only}${k.slice(0,cut)}: ${k.slice(cut+1)}`); return; } if(D().fs[px+k].t==='f'){ const before=same; if(!file(px+k,py+k,x+k,y+k)) same=false; if(before&&!same) printLine(`(differs: ${k.slice(1)})`,'sys'); } });
  } else same=file(px,py,x,y);
  world.status=same?0:1; if(same){ world.events.same=[px,py]; if(!world.capture) printLine('(no output from diff means: identical)','sys'); } check();
}
/* /etc/cron.d lines → [{min,hour,dom,mon,dow,user,cmd}], or null for a line cron would ignore */
function cronJobs(text){
  const ok=(f,lo,hi)=>f.split(',').every(p=>{ const m=/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(p); return m&&(m[1]==='*'||m[1].split('-').every(n=>+n>=lo&&+n<=hi)); });
  return toLines(text).map(l=>l.trim()).filter(l=>l&&!l.startsWith('#')&&!/^\w+\s*=/.test(l)).map(l=>{ const w=l.split(/\s+/), F=w.slice(0,5); return w.length>6&&[[0,59],[0,23],[1,31],[1,12],[0,7]].every(([lo,hi],i)=>ok(F[i],lo,hi))&&passwdRows().some(r=>r[0]===w[5])?{min:F[0],hour:F[1],dom:F[2],mon:F[3],dow:F[4],user:w[5],cmd:w.slice(6).join(' ')}:null; });
}

/* ---------------------------------- TLS ---------------------------------- */
const pem=(kind,seed)=>`-----BEGIN ${kind}-----\n${Array.from({length:5},(_,i)=>btoaSafe(seed+i)).join('\n')}\n-----END ${kind}-----\n`;
function btoaSafe(s){ const A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let h=7, r=''; for(let i=0;i<64;i++){ h=(h*31+s.charCodeAt(i%s.length)+i)>>>0; r+=A[h%64]; } return r; }
function cmdOpenssl(a,elevated){
  const at=k=>{ const i=a.indexOf(k); return i>=0?a[i+1]:null; };
  if(a[0]==='version'){ printLine('OpenSSL 3.0.13 30 Jan 2024'); return; }
  if(a[0]==='rand'){ printLine(a.includes('-hex')?hex(2*(+a[a.length-1]||16)):btoaSafe(hex(8)).slice(0,Math.ceil((+a[a.length-1]||16)/3)*4)); return; }
  if(a[0]==='req'){
    if(!a.includes('-x509')){ printLine('(certificate requests for a public CA are not simulated; this lab uses a self-signed one:  openssl req -x509 …)','sys'); return; }
    const key=at('-keyout'), crt=at('-out'), subj=at('-subj')||'', cn=(/\/CN=([^/]+)/.exec(subj)||[])[1], days=+at('-days')||30;
    if(!key||!crt){ printLine('req: -keyout and -out are both needed here, so the key and the certificate land where nginx can read them','err'); return; }
    if(!cn){ printLine('(the lab does not ask the certificate questions; pass the name with  -subj "/CN=web-01.rackroom.local")','err'); return; }
    for(const f of [key,crt]){ const p=resolvePath(f); if(needsRoot(p)&&!elevated){ printLine(`Can't open "${f}" for writing, Permission denied`,'err'); return; } if((fsGet(p.replace(/\/[^/]+$/,'')||'/')||{}).t!=='d'){ printLine(`Can't open "${f}" for writing, No such file or directory`,'err'); return; } }
    if(!a.includes('-nodes')&&!a.includes('-noenc')) printLine('(without -nodes the key is encrypted, and nginx would need its passphrase at every start; the lab stores it unencrypted)','sys');
    const id=hex(12); printBlock('....+++++++++++++++++++++++++++++++++++++++*.......+++++\n-----','sys');
    putFile(resolvePath(key),pem('PRIVATE KEY','k'+id)); Object.assign(fsGet(resolvePath(key)),{m:'600',pair:id});
    putFile(resolvePath(crt),pem('CERTIFICATE','c'+id)); Object.assign(fsGet(resolvePath(crt)),{pair:id,cn,days}); return check();
  }
  if(a[0]==='x509'){ const f=at('-in'), n=f&&fsGet(resolvePath(f)); if(!n||!n.cn){ printLine(`Could not open file or uri for loading certificate from ${f||'<stdin>'}`,'err'); return; }
    const end=new Date(Date.now()+n.days*864e5).toUTCString().replace(/^\w+, (\d+) (\w+) (\d+) ([\d:]+) GMT$/,'$2 $1 $4 $3 GMT'), all=a.includes('-text'); if(all||a.includes('-subject')) printLine(`subject=CN = ${n.cn}`); if(all||a.includes('-issuer')) printLine(`issuer=CN = ${n.cn}`); if(all||a.includes('-dates')||a.includes('-enddate')) printLine(`notAfter=${end}`); if(!a.includes('-noout')) printBlock(n.c.trimEnd()); return; }
  printLine(`openssl: '${a[0]||''}' is not simulated here   (available: req -x509, x509 -in … -noout -subject -dates, rand, version)`,'err');
}
const NGX='/etc/nginx/sites-available/default';
const NGX_CONF='server {\n    listen 80 default_server;\n    root /var/www/html;\n    index index.html;\n    server_name _;\n}\n';
function seedNginx(d){ ['/etc/nginx','/etc/nginx/sites-available','/etc/ssl','/etc/ssl/certs','/etc/ssl/private'].forEach(p=>{ if(!d.fs[p]) d.fs[p]={t:'d'}; }); if(!d.fs[NGX]) d.fs[NGX]={t:'f',c:NGX_CONF}; }
/* → { err } or { sites:[{listen:[…], ssl, crt, key, ret}] } */
function nginxParse(){
  const n=fsGet(NGX); if(!n) return {sites:[]};
  const L=toLines(n.c), sites=[]; let depth=0, cur=null; const E=(m,i)=>({err:`${m} in ${NGX}:${i+1}`});
  const known=['listen','root','index','server_name','ssl_certificate','ssl_certificate_key','return','location','try_files','add_header','ssl_protocols','proxy_pass','access_log','error_log','proxy_set_header','http2'];
  for(let i=0;i<L.length;i++){ let s=L[i].replace(/#.*$/,'').trim(); if(!s) continue;
    for(const st of s.match(/[^;{}]+;|[^;{}]*\{|\}|[^;{}]+$/g)||[]){ const x=st.trim();
      if(x==='}'){ if(--depth<0) return E('nginx: [emerg] unexpected "}"',i); if(!depth) cur=null; continue; }
      if(x.endsWith('{')){ const w=x.slice(0,-1).trim(); if(depth===0){ if(w!=='server') return E(`nginx: [emerg] unknown directive "${w.split(/\s/)[0]}"`,i); cur={listen:[]}; sites.push(cur); } else if(!w.startsWith('location')) return E(`nginx: [emerg] unknown directive "${w.split(/\s/)[0]}"`,i); depth++; continue; }
      const w=x.replace(/;$/,'').trim().split(/\s+/); if(!known.includes(w[0])||!cur) return E(cur?`nginx: [emerg] unknown directive "${w[0]}"`:`nginx: [emerg] "${w[0]}" directive is not allowed here`,i);
      if(!x.endsWith(';')) return E(`nginx: [emerg] directive "${w[0]}" is not terminated by ";"`,i);
      if(w[0]==='listen') cur.listen.push([+(/(\d+)$/.exec(w[1])||[0,80])[1],w.includes('ssl')]); if(w[0]==='ssl_certificate') cur.crt=w[1]; if(w[0]==='ssl_certificate_key') cur.key=w[1]; if(w[0]==='return'&&depth===1) cur.ret=w.slice(1); } }
  if(depth) return E('nginx: [emerg] unexpected end of file, expecting "}"',L.length-1);
  for(const s of sites) if(s.listen.some(l=>l[1])){ if(!s.crt) return {err:`nginx: [emerg] no "ssl_certificate" is defined for the "listen ... ssl" directive in ${NGX}:1`}; if(!s.key) return {err:`nginx: [emerg] no "ssl_certificate_key" is defined for certificate "${s.crt}"`};
    const c=fsGet(s.crt), k=fsGet(s.key); if(!c||!c.cn) return {err:`nginx: [emerg] cannot load certificate "${s.crt}": BIO_new_file() failed (SSL: error:80000002:system library::No such file or directory)`}; if(!k||!k.pair) return {err:`nginx: [emerg] cannot load certificate key "${s.key}": BIO_new_file() failed (SSL: error:80000002:system library::No such file or directory)`}; if(k.pair!==c.pair) return {err:`nginx: [emerg] SSL_CTX_use_PrivateKey("${s.key}") failed (SSL: error:05800074:x509 certificate routines::key values mismatch)`}; }
  return {sites};
}
function cmdNginx(a,elevated){
  if(!D().services.nginx.installed){ printLine('nginx: command not found','err'); world.status=127; return; }
  if(a[0]==='-v'){ printLine('nginx version: nginx/1.24.0 (Ubuntu)'); return; }
  if(a[0]==='-t'||a[0]==='-T'){ if(!elevated){ printLine('nginx: [emerg] open() "/run/nginx.pid" failed (13: Permission denied)\nnginx: configuration file /etc/nginx/nginx.conf test failed   (try: sudo nginx -t)','err'); return; }
    const r=nginxParse(); if(r.err){ printLine(r.err+'\nnginx: configuration file /etc/nginx/nginx.conf test failed','err'); return; } printLine('nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful','ok'); world.events.nginx_tested=(fsGet(NGX)||{c:''}).c; return check(); }
  if(a[0]==='-s'&&a[1]==='reload') return cmdSystemctl(['reload','nginx'],elevated);
  printLine('(manage the service with systemctl; here nginx supports -t, -v and -s reload)','sys');
}
/* read the site config into the running service; false when nginx refuses it */
function nginxApply(){
  const d=D(), r=nginxParse(); if(r.err){ logJournal(d,'nginx',r.err,'nginx[2207]'); printBlock('Job for nginx.service failed because the control process exited with error code.\nSee "systemctl status nginx.service" and "journalctl -xeu nginx.service" for details.','err'); return false; }
  const ssl=r.sites.find(s=>s.listen.some(l=>l[0]===443&&l[1])), plain=r.sites.find(s=>s.listen.some(l=>l[0]===80));
  d.nginxTls=ssl?{cn:fsGet(ssl.crt).cn,crt:ssl.crt}:null; d.nginxRet=plain&&plain.ret||null; d.nginxNo80=r.sites.length>0&&!plain; return true;
}

/* ------------------------------ http and ports --------------------------- */
const deviceAt=h=>['localhost','127.0.0.1'].includes(h)?D():Object.values(world.devices).find(d=>d.kind==='linux'&&d.interfaces.eth0.up&&(d.interfaces.eth0.ip===h||d.hostname===h));
const inNet=(ip,spec)=>{ const [n,c]=spec.split('/'); return spec==='Anywhere'||(c?sameSubnet(ip,n,+c):ip===n); };
function fwAllows(dst,srcIp,port){ if(!dst.firewall.enabled) return true; const r=dst.firewall.rules.find(x=>(!x.port||x.port===port)&&inNet(srcIp,x.from)); return !!r&&r.action==='ALLOW'; }
function portState(src,dst,port){
  if(!dst) return 'timeout'; if(src!==dst&&!fwAllows(dst,src.interfaces.eth0.ip,port)) return 'timeout';
  const S=dst.services, up=port===80?S.nginx.running&&!dst.nginxNo80:port===443?S.nginx.running&&!!dst.nginxTls:port===22?S.ssh.running:Object.values(S).some(s=>s.port===port&&s.running)||(dst.docker.containers||[]).some(c=>c.running&&(c.ports||'').includes(`:${port}->`));
  return up?'open':'refused';
}
/* URLs beyond the plain nginx page: TLS, redirects, exporters, Prometheus, other hosts */
/* port → page(device, path), for services that answer HTTP themselves */
const HTTP_SERVICES={ 9100:(d,path)=>{ if(path==='/metrics') promText(nodeMetrics(d)); else printLine('<html><head><title>Node Exporter</title></head><body><a href="/metrics">Metrics</a></body></html>'); }, 9090:(d,path)=>promHttp(d,path) };
const httpService=(d,port)=>HTTP_SERVICES[port]||(d&&d.app&&d.app.port===port?(x,path)=>{ if(path==='/metrics') promText(appMetrics(x)); else printLine('{"status":"ok","service":"shop"}'); }:null);
function httpExtra(url,a,cmd){
  const m=/^(?:(https?):\/\/)?([\w.\-]+)(?::(\d+))?(\/[^\s]*)?$/i.exec(url); if(!m) return false;
  const tls=(m[1]||'').toLowerCase()==='https', host=m[2], port=+m[3]||(tls?443:80), path=m[4]||'/', src=D();
  if(world.net){ netCurl(host,port,cmd,a); return true; }
  let dst=deviceAt(host); if(!dst&&tls&&src.nginxTls&&src.nginxTls.cn===host) dst=src;
  const st=dst&&portState(src,dst,port), special=tls||!!httpService(dst,port)||(dst&&dst!==src)||(port===80&&dst===src&&(src.nginxRet||src.nginxNo80)); if(!special||(!dst)) return false;
  if(st==='timeout'){ printLine(`curl: (28) Failed to connect to ${host} port ${port} after 5001 ms: Timeout was reached`,'err'); return true; }
  if(st==='refused'){ printLine(`curl: (7) Failed to connect to ${host} port ${port} after 0 ms: Connection refused`,'err'); return true; }
  const head=a.some(x=>/^-\w*I/.test(x)), follow=a.some(x=>/^-\w*L/.test(x)), insecure=a.some(x=>/^-\w*k/.test(x))||a.includes('--insecure'), page=()=>{ const n=dst.fs['/var/www/html/index.html']; printBlock(head?'HTTP/1.1 200 OK\nServer: nginx/1.24.0 (Ubuntu)\nContent-Type: text/html':n?n.c:'404 Not Found'); };
  if(tls){ const ca=a[a.indexOf('--cacert')+1], T=dst.nginxTls;
    if(!T){ printLine(`curl: (35) OpenSSL/3.0.13: error:0A00010B:SSL routines::wrong version number`,'err'); return true; }
    if(!insecure&&!(a.includes('--cacert')&&resolvePath(ca)===T.crt)){ printLine(`curl: (60) SSL certificate problem: self-signed certificate\nMore details here: https://curl.se/docs/sslcerts.html`,'err'); printLine('(nobody has signed this certificate but you. -k skips the check; --cacert <file> trusts exactly this one)','sys'); return true; }
    if(!insecure&&host!==T.cn){ printLine(`curl: (60) SSL: no alternative certificate subject name matches target host name '${host}'`,'err'); return true; }
    page(); world.events.https_ok=true; check(); return true; }
  if(port===80&&dst.nginxRet){ const [code,to]=dst.nginxRet, loc=(to||'').replace(/\$(host|server_name)/g,host).replace('$request_uri',path); if(follow&&/^https:/.test(loc)) return httpExtra(loc,a,cmd); printBlock(head?`HTTP/1.1 ${code} ${code==='301'?'Moved Permanently':code==='302'?'Moved Temporarily':''}\nServer: nginx/1.24.0 (Ubuntu)\nLocation: ${loc}`:`<html>\n<head><title>${code} Moved Permanently</title></head>\n</html>`); if(/^30[128]$/.test(code)&&/^https:\/\//.test(loc)) world.events.redirect_ok=true; check(); return true; }
  const own=httpService(dst,port); if(own){ own(dst,path); return true; }
  page(); return true;
}
function cmdNc(a){
  const P=plainArgs(a), [host,port]=[P[P.length-2],+P[P.length-1]]; if(!host||!port){ printLine('usage: nc -zv host port','err'); return; }
  const names={22:'ssh',80:'http',443:'https'}, st=world.net?netPort(world.activeId,host,port):portState(D(),deviceAt(host),port);
  if(st==='open') printLine(`Connection to ${host} ${port} port [tcp/${names[port]||'*'}] succeeded!`,'ok'); else printLine(`nc: connect to ${host} port ${port} (tcp) failed: ${st==='refused'?'Connection refused':'Connection timed out'}`,'err');
}

/* ----------------------------------- ssh --------------------------------- */
const KEYF='/home/ops/.ssh/id_ed25519';
function cmdKeygen(a){
  const d=D(), t=a[a.indexOf('-t')+1], fi=a.indexOf('-f'), f=fi>=0?resolvePath(a[fi+1]):KEYF;
  if(a.includes('-l')){ const n=fsGet(f)||fsGet(f+'.pub'); if(n&&n.fp) printLine(`256 SHA256:${n.fp} ops@${d.hostname} (ED25519)`); else printLine(`ssh-keygen: ${f}: No such file or directory`,'err'); return; }
  if(a.includes('-t')&&t!=='ed25519'){ printLine(`(this lab uses modern keys: ssh-keygen -t ed25519)`,'err'); return; }
  if(needsRoot(f)){ printLine(`Saving key "${f}" failed: Permission denied`,'err'); return; }
  if(fsGet(f)){ printLine(`${f} already exists.   (kept: overwriting a key locks you out of every server that trusts it)`,'err'); return; }
  const fp=btoaSafe(hex(9)).slice(0,43), dir=f.replace(/\/[^/]+$/,''); if(!d.fs[dir]) d.fs[dir]={t:'d',m:'700'};
  d.fs[f]={t:'f',c:pem('OPENSSH PRIVATE KEY',fp),m:'600',fp}; d.fs[f+'.pub']={t:'f',c:`ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fp} ops@${d.hostname}\n`,fp};
  printBlock(`Generating public/private ed25519 key pair.\n${a.includes('-N')?'':'Enter passphrase (empty for no passphrase): \n'}Your identification has been saved in ${f}\nYour public key has been saved in ${f}.pub\nThe key fingerprint is:\nSHA256:${fp} ops@${d.hostname}`); if(!a.includes('-N')) printLine('(passphrase left empty; on a real laptop, set one)','sys'); check();
}
function sshTarget(a){
  const oi=a.findIndex(x=>/^-o/.test(x)), P=[]; for(let i=0;i<a.length;i++){ if(['-o','-i','-p','-l'].includes(a[i])){ i++; continue; } if(!a[i].startsWith('-')) P.push(a[i]); }
  const [u,h]=(P[0]||'').includes('@')?P[0].split('@'):[D().user,P[0]||'']; const id=Object.keys(world.devices).find(k=>{ const x=world.devices[k]; return x.kind==='linux'&&(x.interfaces.eth0.ip===h||x.hostname===h)&&x.interfaces.eth0.up; });
  return { user:u, host:h, id, cmd:P.slice(1).join(' '), nokey:oi>=0&&/PubkeyAuthentication=no/i.test(a.join(' ')) };
}
/* 'key' | 'password' | an error message */
function sshAuth(t){
  const from=D(), to=world.devices[t.id], key=from.fs[KEYF], pub=from.fs[KEYF+'.pub'], ak=to.fs[`/home/${t.user}/.ssh/authorized_keys`], cfg=to.services.ssh.config;
  if(!to.services.ssh.running) return `ssh: connect to host ${t.host} port 22: Connection refused`;
  if(key&&!t.nokey&&!/00$/.test(modeOf(key))) printBlock(`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nPermissions 0${modeOf(key)} for '${KEYF}' are too open.`,'warn');
  else if(key&&pub&&!t.nokey&&ak&&ak.c.includes(pub.c.split(' ')[1])) return 'key';
  if(!passwdLine(to,t.user)) return `${t.user}@${t.host}: Permission denied (publickey,password).`;
  const live=world.events.sshd_restarted?cfg.PasswordAuthentication:'yes'; return live==='no'?`${t.user}@${t.host}: Permission denied (publickey).`:'password';
}
const passwdLine=(d,u)=>(d.fs['/etc/passwd'].c.split('\n').some(l=>l.startsWith(u+':')));
function cmdSsh(a){
  const t=sshTarget(a), sys=printLine; if(!t.host){ printLine('usage: ssh [-i identity_file] [-o option] [user@]hostname','err'); return; }
  if(!t.id){ sys(Object.keys(world.devices).length>1&&!world.net?`ssh: connect to host ${t.host} port 22: No route to host`:'ssh: in this lab you work at the device console directly; no jump host needed.',world.net||Object.keys(world.devices).length<2?'sys':'err'); return; }
  if(t.id===world.activeId){ sys('(you are already on this host)','sys'); return; }
  const r=sshAuth(t); if(r!=='key'&&r!=='password'){ printLine(r,'err'); world.status=255; if(t.nokey&&/publickey\)\.$/.test(r)) world.events.pw_refused=true; return check(); }
  if(r==='password') printLine(`${t.user}@${t.host}'s password:   (accepted; the lab never asks you to type one)`,'sys'); else world.events.key_login=true;
  if(t.cmd){ const back=world.activeId; world.activeId=t.id; try{ execSimple(t.cmd.split(/\s+/)); } finally { world.activeId=back; } return check(); }
  const from=world.activeId; printLine(`Welcome to Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-45-generic x86_64)`); world.devices[t.id].sshFrom=from; connectDevice(t.id); check();
}
function sshLeave(){ const d=D(), back=d.sshFrom; d.sshFrom=null; printLine(`logout\nConnection to ${d.hostname} closed.`); connectDevice(back); }
function cmdCopyId(a){
  const t=sshTarget(a), pub=fsGet(KEYF+'.pub'); if(!t.host){ printLine('Usage: ssh-copy-id [-i identity_file] [user@]hostname','err'); return; }
  if(!pub){ printLine('/usr/bin/ssh-copy-id: ERROR: No identities found   (create one first: ssh-keygen -t ed25519)','err'); return; }
  if(!t.id||t.id===world.activeId){ printLine(`/usr/bin/ssh-copy-id: ERROR: ssh: connect to host ${t.host} port 22: No route to host`,'err'); return; }
  const r=sshAuth(t); if(r==='key'){ printLine('/usr/bin/ssh-copy-id: WARNING: All keys were skipped because they already exist on the remote system.','warn'); return; }
  if(r!=='password'){ printLine(r,'err'); return; }
  const to=world.devices[t.id], dir=`/home/${t.user}/.ssh`, f=dir+'/authorized_keys'; if(!to.fs[dir]) to.fs[dir]={t:'d',m:'700'}; to.fs[f]={t:'f',c:(to.fs[f]?to.fs[f].c:'')+pub.c,m:'600'};
  printBlock(`/usr/bin/ssh-copy-id: INFO: attempting to log in with the new key(s), to filter out any that are already installed\n${t.user}@${t.host}'s password:   (accepted; the lab never asks you to type one)\n\nNumber of key(s) added: 1\n\nNow try logging into the machine, with:   "ssh '${t.user}@${t.host}'"`); check();
}

/* -------------------------------- fail2ban ------------------------------- */
const secs=v=>{ const m=/^(-?\d+)([smhdw]?)$/.exec(String(v).trim()); return m?+m[1]*({'':1,s:1,m:60,h:3600,d:86400,w:604800}[m[2]]):null; };
function iniParse(text){ const o={}; let s=null; for(const [i,l] of toLines(text).entries()){ const x=l.replace(/^[#;].*$/,'').trim(), h=/^\[([^\]]+)\]$/.exec(x), k=/^([\w.]+)\s*=\s*(.*)$/.exec(x); if(!x) continue; if(h) s=o[h[1]]=o[h[1]]||{}; else if(k&&s) s[k[1]]=k[2]; else return {err:i+1,line:l}; } return o; }
UNIT_HOOK.fail2ban={ start(d){ return f2bLoad(d); }, reload(d){ const e=f2bLoad(d); if(e) printLine(e,'err'); check(); } };
function f2bLoad(d){
  const c=iniParse((d.fs['/etc/fail2ban/jail.local']||{c:''}).c); if(c.err) return `fail2ban-server: ERROR Failed during configuration: File contains parsing errors: '/etc/fail2ban/jail.local' [line ${c.err}]: ${JSON.stringify(c.line)}`;
  const D0=c.DEFAULT||{}, j={...D0,...(c.sshd||{})}, conf={enabled:/^(true|yes|1)$/i.test(j.enabled||''),maxretry:+(j.maxretry||5),bantime:secs(j.bantime||'10m'),findtime:secs(j.findtime||'10m'),ignore:(j.ignoreip||'').split(/[\s,]+/).filter(Boolean)};
  if(conf.enabled&&(!conf.maxretry||conf.bantime===null||conf.findtime===null)) return `fail2ban-server: ERROR Failed during configuration: sshd: 'maxretry', 'bantime' and 'findtime' must be numbers or times such as 10m`;
  const n={}; toLines((d.fs['/var/log/auth.log']||{c:''}).c).forEach(l=>{ const m=/Failed password.* from (\S+)/.exec(l); if(m) n[m[1]]=(n[m[1]]||0)+1; });
  const old=d.f2b||{}, free=old.free||[]; d.f2b={conf,fails:n,free,banned:conf.enabled?Object.keys(n).filter(ip=>n[ip]>=conf.maxretry&&!conf.ignore.some(s=>isIP(s.split('/')[0])&&inNet(ip,s))&&!free.includes(ip)):[]}; return null;
}
function cmdF2b(a,elevated){
  const d=D(), S=d.services.fail2ban, f=d.f2b; if(!S){ printLine('fail2ban-client: command not found','err'); world.status=127; return; }
  if(!elevated){ printLine('ERROR   Permission denied to socket: /var/run/fail2ban/fail2ban.sock, (you must be root)','err'); return; }
  if(!S.running||!f){ printLine('ERROR   Failed to access socket path: /var/run/fail2ban/fail2ban.sock. Is fail2ban running?','err'); return; }
  if(a[0]==='reload'){ const e=f2bLoad(d); printLine(e||'OK',e?'err':'ok'); renderRack(); return check(); }
  if(a[0]==='status'&&!a[1]){ printBlock(`Status\n|- Number of jail:\t${f.conf.enabled?1:0}\n\`- Jail list:\t${f.conf.enabled?'sshd':''}`); return; }
  if((a[0]==='status'||a[0]==='set')&&(a[1]!=='sshd'||!f.conf.enabled)){ printLine(`ERROR   NOK: ('${a[1]}',)\nSorry but the jail '${a[1]}' does not exist`,'err'); return; }
  if(a[0]==='status'){ const tot=Object.values(f.fails).reduce((x,y)=>x+y,0); printBlock(`Status for the jail: sshd\n|- Filter\n|  |- Currently failed:\t${Object.keys(f.fails).length}\n|  |- Total failed:\t${tot}\n|  \`- File list:\t/var/log/auth.log\n\`- Actions\n   |- Currently banned:\t${f.banned.length}\n   |- Total banned:\t${f.banned.length+f.free.length}\n   \`- Banned IP list:\t${f.banned.join(' ')}`); return; }
  if(a[0]==='set'&&['unbanip','banip'].includes(a[2])&&isIP(a[3])){ const was=f.banned.includes(a[3]); f.banned=f.banned.filter(x=>x!==a[3]); if(a[2]==='banip') f.banned.push(a[3]); else if(was) f.free.push(a[3]); printLine(a[2]==='unbanip'?(was?'1':'0'):'1'); renderRack(); return check(); }
  printLine('usage: fail2ban-client status [sshd] | set sshd unbanip <ip> | reload','err');
}

/* ---------------------------------- YAML --------------------------------- */
/* The subset used by Compose and Prometheus files. Throws { line, msg }. */
function yamlParse(src){
  const L=[], bad=(line,msg)=>{ throw { line, msg:`yaml: line ${line}: ${msg}` }; };
  const uncomment=s=>{ let q=''; for(let i=0;i<s.length;i++){ const c=s[i]; if(q){ if(c===q) q=''; } else if(c==='"'||c==="'") q=c; else if(c==='#'&&(i===0||/\s/.test(s[i-1]))) return s.slice(0,i); } return s; };
  String(src).split('\n').forEach((raw,k)=>{ if(/^\s*\t/.test(raw)) bad(k+1,'found character that cannot start any token'); const s=uncomment(raw).trimEnd(); if(!s.trim()||/^---$/.test(s)) return; L.push({i:s.search(/\S/),s:s.trim(),n:k+1}); });
  const KV=/^("[^"]*"|'[^']*'|[^\s:"'[\]{}][^:]*?):(?:\s+(.*))?$/; let p=0;
  const splitTop=s=>{ const R=[]; let d=0,q='',c=''; for(const ch of s){ if(q){ if(ch===q) q=''; } else if(ch==='"'||ch==="'") q=ch; else if('[{'.includes(ch)) d++; else if(']}'.includes(ch)) d--; if(ch===','&&!d&&!q){ R.push(c); c=''; } else c+=ch; } if(c.trim()) R.push(c); return R; };
  const scalar=(v,n)=>{ v=v.trim(); if(/^(["']).*\1$/.test(v)&&v.length>1) return v.slice(1,-1); if(/^["']/.test(v)) bad(n,'found unexpected end of stream'); if(v[0]==='['){ if(!v.endsWith(']')) bad(n,"did not find expected ',' or ']'"); return splitTop(v.slice(1,-1)).map(x=>scalar(x,n)); } if(v[0]==='{'){ if(!v.endsWith('}')) bad(n,"did not find expected ',' or '}'"); const o=Object.create(null); splitTop(v.slice(1,-1)).forEach(x=>{ const m=/^\s*([^:]+?)\s*:\s*(.*)$/.exec(x); if(!m) bad(n,"did not find expected ':'"); o[m[1].replace(/^["']|["']$/g,'')]=scalar(m[2],n); }); return o; } if(/^[*&%@`]/.test(v)) bad(n,'found character that cannot start any token'); if(v===''||v==='~'||v==='null') return null; if(v==='true'||v==='false') return v==='true'; if(/^-?\d+(\.\d+)?$/.test(v)) return +v; return v; };
  function block(ind){
    if(/^-(\s|$)/.test(L[p].s)){ const A=[]; while(p<L.length&&L[p].i===ind&&/^-(\s|$)/.test(L[p].s)){ const rest=L[p].s.slice(1), inner=rest.trim(), off=ind+1+rest.search(/\S|$/); if(!inner){ p++; A.push(p<L.length&&L[p].i>ind?block(L[p].i):null); } else if(KV.test(inner)){ L[p]={i:off,s:inner,n:L[p].n}; A.push(block(off)); } else { A.push(scalar(inner,L[p].n)); p++; } } if(p<L.length&&L[p].i>ind) bad(L[p].n,"did not find expected '-' indicator"); return A; }
    const o=Object.create(null); while(p<L.length&&L[p].i===ind){ const ln=L[p], m=KV.exec(ln.s); if(!m) bad(ln.n,"could not find expected ':'"); const k=m[1].replace(/^["']|["']$/g,'').trim(); if(k in o) bad(ln.n,`mapping key "${k}" already defined`);
      p++; const next=L[p]; if(m[2]!==undefined&&m[2]!==''){ if(/^[|>][+-]?$/.test(m[2])){ const T=[]; while(p<L.length&&L[p].i>ind) T.push(L[p++].s); o[k]=T.join(m[2][0]==='|'?'\n':' '); } else { if(next&&next.i>ind) bad(next.n,'mapping values are not allowed in this context'); o[k]=scalar(m[2],ln.n); } } else o[k]=next&&(next.i>ind||(next.i===ind&&/^-(\s|$)/.test(next.s)))?block(next.i):null; }
    if(p<L.length&&L[p].i>ind) bad(L[p].n,'did not find expected key'); return o;
  }
  if(!L.length) return null; const r=block(L[0].i); if(p<L.length) bad(L[p].n,'did not find expected key'); return r;
}
const isMap=x=>!!x&&typeof x==='object'&&!Array.isArray(x);

/* ------------------------------ docker compose --------------------------- */
function composeLoad(){
  const d=D(), f=['compose.yaml','compose.yml','docker-compose.yaml','docker-compose.yml'].map(x=>d.cwd+'/'+x).find(x=>fsGet(x)); if(!f) return {err:'no configuration file provided: not found'};
  let y; try{ y=yamlParse(fsGet(f).c); }catch(e){ if(!e.msg) throw e; return {err:e.msg}; }
  if(!isMap(y)||!isMap(y.services)) return {err:'services must be a mapping'};
  for(const k in y) if(!['services','volumes','networks','name','version'].includes(k)) return {err:`(root) Additional property ${k} is not allowed`};
  const S={}; for(const n in y.services){ const s=y.services[n]; if(!isMap(s)) return {err:`services.${n} must be a mapping`}; for(const k in s) if(!['image','build','ports','environment','volumes','depends_on','restart','command','healthcheck','networks','container_name'].includes(k)) return {err:`services.${n} Additional property ${k} is not allowed`};
    if(!s.image&&!s.build) return {err:`service "${n}" has neither an image nor a build context specified: invalid compose project`}; const env={}; if(Array.isArray(s.environment)) s.environment.forEach(e=>{ const i=String(e).indexOf('='); env[String(e).slice(0,i)]=String(e).slice(i+1); }); else if(isMap(s.environment)) for(const k in s.environment) env[k]=String(s.environment[k]);
    for(const k of ['ports','volumes']) if(s[k]&&!Array.isArray(s[k])) return {err:`services.${n}.${k} must be a list`}; const vols=(s.volumes||[]).map(String), deps=Array.isArray(s.depends_on)?s.depends_on:isMap(s.depends_on)?Object.keys(s.depends_on):[];
    const nv=vols.map(v=>v.split(':')[0]).find(v=>/^[\w][\w.-]*$/.test(v)&&!(isMap(y.volumes)&&v in y.volumes)); if(nv) return {err:`service "${n}" refers to undefined volume ${nv}: invalid compose project`}; const nd=deps.find(x=>!(x in y.services)); if(nd) return {err:`service "${n}" depends on undefined service "${nd}": invalid compose project`};
    S[n]={image:String(s.image||`${d.cwd.split('/').pop()}-${n}`),ports:(s.ports||[]).map(String),env,vols,deps}; }
  return { S, name:d.cwd.split('/').pop(), volumes:isMap(y.volumes)?Object.keys(y.volumes):[], text:fsGet(f).c };
}
/* what each container does once started: a Postgres-like database and a web app that needs it */
function composeRun(C,list){
  const db=c=>/^postgres\b/.test(c.image);
  list.filter(db).forEach(c=>{ const ok=!!c.env.POSTGRES_PASSWORD; c.running=ok; c.status=ok?'Up 2 seconds':'Exited (1) 1 second ago'; c.log=ok?['PostgreSQL init process complete; ready for start up.','LOG:  listening on IPv4 address "0.0.0.0", port 5432','LOG:  database system is ready to accept connections']:['Error: Database is uninitialized and superuser password is not specified.','       You must specify POSTGRES_PASSWORD to a non-empty value for the superuser.']; });
  list.filter(c=>!db(c)).forEach(c=>{ const h=c.env.DB_HOST, to=list.find(x=>x.svc===h), start='[INFO] shop-web 2.1 starting, listening on 0.0.0.0:80'; let err=null;
    if(!h) err='[ERROR] DB_HOST is not set'; else if(h==='localhost'||h==='127.0.0.1') err=`[ERROR] connection to server at "${h}" (127.0.0.1), port 5432 failed: Connection refused\n        Is the server running on that host and accepting TCP/IP connections?`; else if(!to) err=`[ERROR] could not translate host name "${h}" to address: Name or service not known`; else if(!db(to)||!to.running) err=`[ERROR] connection to server at "${h}", port 5432 failed: Connection refused`; else if(c.env.DB_PASSWORD!==to.env.POSTGRES_PASSWORD) err='[ERROR] FATAL:  password authentication failed for user "postgres"';
    if(!/shop-web/.test(c.image)) err=null; c.running=!err; c.status=err?'Exited (1) 1 second ago':'Up 1 second'; c.log=err?[start,...err.split('\n'),'[INFO] shutting down']:[start,`[INFO] connected to database at ${h}:5432`,'[INFO] ready']; c.body='{"status":"ok","service":"shop-web","database":"connected"}'; });
}
function cmdCompose(a){
  const sub=a.find(x=>!x.startsWith('-')), rest=a.slice(a.indexOf(sub)+1), dk=D().docker; if(!sub){ printBlock('Usage:  docker compose [OPTIONS] COMMAND\n  up  down  ps  logs  config  restart','sys'); return; } if(sub==='version'){ printLine('Docker Compose version v2.29.1'); return; }
  if(!['up','down','ps','logs','config','restart'].includes(sub)){ printLine(`unknown docker command: "compose ${sub}"`,'err'); didYouMean(sub,['up','down','ps','logs','config','restart'],'docker compose '); return; }
  const C=composeLoad(); if(C.err){ printLine(C.err,'err'); return; } const mine=dk.containers.filter(c=>c.project===C.name), nm=s=>`${C.name}-${s}-1`;
  if(sub==='config'){ printBlock(`name: ${C.name}\n${C.text.trimEnd()}`); return; }
  if(sub==='up'){
    dk.volumes=dk.volumes||[]; const steps=[]; if(!mine.length) steps.push(`Network ${C.name}_default`,'Created'); C.volumes.forEach(v=>{ const f=`${C.name}_${v}`; if(!dk.volumes.includes(f)){ dk.volumes.push(f); steps.push(`Volume "${f}"`,'Created'); } });
    const order=[]; const visit=(n,seen)=>{ if(order.includes(n)||seen.includes(n)) return; C.S[n].deps.forEach(x=>visit(x,[...seen,n])); order.push(n); }; Object.keys(C.S).forEach(n=>visit(n,[]));
    const clash=order.flatMap(n=>C.S[n].ports.map(p=>p.split(':')[0])).find(p=>dk.containers.some(c=>c.running&&c.project!==C.name&&(c.ports||'').includes(`:${p}->`))||(p==='80'&&D().services.nginx.running)); if(clash){ printLine(`Error response from daemon: driver failed programming external connectivity: Bind for 0.0.0.0:${clash} failed: port is already allocated`,'err'); return; }
    const list=order.map(n=>{ const s=C.S[n], conf=JSON.stringify(s), old=mine.find(c=>c.svc===n); if(old&&old.conf===conf){ steps.push(`Container ${nm(n)}`,old.running?'Running':'Started'); return old; } steps.push(`Container ${nm(n)}`,old?'Recreated':'Started'); return {id:hex(12),name:nm(n),svc:n,project:C.name,image:s.image,env:s.env,vols:s.vols,conf,ports:s.ports.map(p=>{ const [h,c]=p.split(':'); return `0.0.0.0:${h}->${c||h}/tcp`; }).join(', '),created:'2 seconds ago'}; });
    dk.containers=dk.containers.filter(c=>c.project!==C.name).concat(list); composeRun(C,list);
    printLine(`[+] Running ${steps.length/2}/${steps.length/2}`,'sys'); for(let i=0;i<steps.length;i+=2) printLine(` ✔ ${pad(steps[i],34)} ${steps[i+1]}`,'ok');
    if(!rest.includes('-d')&&!rest.includes('--detach')) printLine('(without -d compose stays attached to the logs; the lab gives you the prompt back)','sys');
    world.events.compose_up=true; renderRack(); return check();
  }
  if(sub==='ps'){ const L=mine.filter(c=>c.running||rest.includes('-a')||rest.includes('--all')); printLine('NAME          IMAGE                             SERVICE   STATUS                      PORTS'); L.forEach(c=>printLine(`${pad(c.name,13)} ${pad(c.image,33)} ${pad(c.svc,9)} ${pad(c.status,27)} ${c.ports}`,c.running?'out':'warn')); if(mine.length>L.length) printLine('(stopped containers are hidden; add -a)','sys'); return; }
  if(sub==='logs'){ const want=plainArgs(rest), miss=want.find(w=>!(w in C.S)); if(miss){ printLine(`no such service: ${miss}`,'err'); return; } mine.filter(c=>!want.length||want.includes(c.svc)).forEach(c=>c.log.forEach(l=>printLine(`${pad(c.svc+'-1',6)} | ${l}`,/ERROR|FATAL/.test(l)&&!world.capture?'warn':'out'))); return; }
  if(sub==='restart'){ composeRun(C,mine); mine.forEach(c=>printLine(` ✔ Container ${pad(c.name,24)} Started`,'ok')); renderRack(); return check(); }
  mine.forEach(c=>printLine(` ✔ Container ${pad(c.name,24)} Removed`,'ok')); if(mine.length) printLine(` ✔ Network ${C.name}_default Removed`,'ok'); dk.containers=dk.containers.filter(c=>c.project!==C.name);
  if(rest.includes('-v')||rest.includes('--volumes')){ (dk.volumes||[]).filter(v=>v.startsWith(C.name+'_')).forEach(v=>printLine(` ✔ Volume ${v} Removed`,'warn')); dk.volumes=(dk.volumes||[]).filter(v=>!v.startsWith(C.name+'_')); } renderRack(); check();
}

/* -------------------------------- Prometheus ----------------------------- */
const durSec=v=>{ const m=/^(\d+)(ms|s|m|h|d|w)$/.exec(String(v)); return m?+m[1]*({ms:.001,s:1,m:60,h:3600,d:86400,w:604800}[m[2]]):null; };
/* → { err } or { jobs, ruleFiles } */
function promConfig(d,path){
  const n=d.fs[path]; if(!n) return {err:`open ${path}: no such file or directory`}; let y; try{ y=yamlParse(n.c); }catch(e){ if(!e.msg) throw e; return {err:`parsing YAML file ${path}: ${e.msg}`}; }
  const E=m=>({err:`parsing YAML file ${path}: ${m}`}), field=(k,t)=>E(`yaml: unmarshal errors:\n  field ${k} not found in type config.${t}`); if(!isMap(y)) return E('config is empty');
  for(const k in y) if(!['global','scrape_configs','rule_files','alerting'].includes(k)) return field(k,'plain');
  const jobs=[]; if(y.scrape_configs&&!Array.isArray(y.scrape_configs)) return E('yaml: unmarshal errors: cannot unmarshal !!map into []*config.ScrapeConfig');
  for(const j of y.scrape_configs||[]){ if(!isMap(j)) return E('empty or null scrape config section'); for(const k in j) if(!['job_name','static_configs','scrape_interval','metrics_path','scheme','scrape_timeout'].includes(k)) return field(k,'ScrapeConfig'); if(!j.job_name) return E('job_name is empty'); if(jobs.some(x=>x.job===String(j.job_name))) return E(`found multiple scrape configs with job name "${j.job_name}"`);
    if(j.static_configs&&!Array.isArray(j.static_configs)) return E('yaml: unmarshal errors: cannot unmarshal !!map into []*targetgroup.Group'); const T=[]; for(const s of j.static_configs||[]){ if(!isMap(s)||!Array.isArray(s.targets)) return E('yaml: unmarshal errors: cannot unmarshal !!str into []string (targets must be a list)'); for(const t of s.targets){ if(/[/]/.test(String(t))) return E(`"${t}" is not a valid hostname`); T.push(String(t)); } } jobs.push({job:String(j.job_name),targets:T}); }
  const am=[], al=y.alerting; if(al!==undefined&&al!==null){ if(!isMap(al)) return E('yaml: unmarshal errors: cannot unmarshal into config.plain'); for(const k in al) if(!['alertmanagers','alert_relabel_configs'].includes(k)) return field(k,'plain'); if(al.alertmanagers&&!Array.isArray(al.alertmanagers)) return E('yaml: unmarshal errors: cannot unmarshal !!map into []*config.AlertmanagerConfig');
    for(const x of al.alertmanagers||[]){ if(!isMap(x)) return E('empty or null Alertmanager config section'); for(const k in x) if(!['static_configs','scheme','path_prefix','timeout','api_version'].includes(k)) return field(k,'AlertmanagerConfig'); for(const g of Array.isArray(x.static_configs)?x.static_configs:[]){ if(!isMap(g)||!Array.isArray(g.targets)) return E('yaml: unmarshal errors: cannot unmarshal !!str into []string (targets must be a list)'); const w=g.targets.find(t=>/[/]/.test(String(t))); if(w) return E(`"${w}" is not a valid hostname`); am.push(...g.targets.map(String)); } } }
  return { jobs, am, ruleFiles:(Array.isArray(y.rule_files)?y.rule_files:[]).map(String) };
}
function promRules(d,path){
  const n=d.fs[path]; if(!n) return {err:`open ${path}: no such file or directory`}; let y; try{ y=yamlParse(n.c); }catch(e){ if(!e.msg) throw e; return {err:`${path}: ${e.msg}`}; } if(!isMap(y)||!Array.isArray(y.groups)) return {err:`${path}: groups must be a list`}; const R=[];
  for(const g of y.groups){ if(!isMap(g)||!g.name) return {err:`${path}: Groupname must not be empty`}; for(const [i,r] of (Array.isArray(g.rules)?g.rules:[]).entries()){ const E=m=>({err:`${path}: group "${g.name}", rule ${i+1}, "${(r&&(r.alert||r.record))||''}": ${m}`}); if(!isMap(r)) return E('empty rule'); for(const k in r) if(!['alert','record','expr','for','labels','annotations'].includes(k)) return E(`field ${k} not found in type rulefmt.Rule`);
      if(!r.alert&&!r.record) return E('one of \'record\' or \'alert\' must be set'); if(r.expr===null||r.expr===undefined) return E("field 'expr' must be set in rule"); const w=r.for===undefined||r.for===null?0:durSec(r.for); if(w===null) return E(`not a valid duration string: "${r.for}"`); try{ promEval(d,String(r.expr)); }catch(e){ if(!e.prom) throw e; return E(`could not parse expression: ${e.prom}`); }
      if(r.alert) R.push({name:String(r.alert),expr:String(r.expr),wait:w,labels:isMap(r.labels)?{...r.labels}:{},notes:isMap(r.annotations)?{...r.annotations}:{}}); } }
  return { rules:R };
}
function ruleFilesOf(d,pats){ return pats.flatMap(p=>{ const full=p.startsWith('/')?p:'/etc/prometheus/'+p, cut=full.lastIndexOf('/'), re=globRe(full.slice(cut+1)); return Object.keys(d.fs).filter(k=>d.fs[k].t==='f'&&k.slice(0,cut)===full.slice(0,cut)&&!k.slice(cut+1).includes('/')&&re.test(k.slice(cut+1))).sort(); }); }
function promLoad(d){
  const c=promConfig(d,'/etc/prometheus/prometheus.yml'); if(c.err) return `level=error msg="Error loading config (--config.file=/etc/prometheus/prometheus.yml)" err="${c.err.split('\n').join(' ')}"`;
  const rules=[]; for(const f of ruleFilesOf(d,c.ruleFiles)){ const r=promRules(d,f); if(r.err) return `level=error msg="Failed to apply configuration" err="${r.err}"`; rules.push(...r.rules); }
  const act=(d.prom||{}).active||{}; d.prom={jobs:c.jobs,am:c.am,rules,active:act,log:(d.prom||{}).log||[]}; promTick(); return null;
}
UNIT_HOOK.prometheus={ start:d=>promLoad(d), reload(d){ const e=promLoad(d); if(e){ logJournal(d,'prometheus',e,'prometheus[2412]'); printLine('Job for prometheus.service failed.\nSee "systemctl status prometheus.service" and "journalctl -xeu prometheus.service" for details.','err'); } else logJournal(d,'prometheus','level=info msg="Completed loading of configuration file" filename=/etc/prometheus/prometheus.yml','prometheus[2412]'); check(); } };
function promAlerts(d){ const now=simNow(); return Object.values((d.prom||{}).active||{}).map(x=>({...x,state:now-x.since>=x.wait*1000?'firing':'pending'})); }
/* evaluate alert rules; called before every command and while the lab clock moves */
function promTick(){
  const now=simNow(); Object.values(world.devices).forEach(d=>{ if(d.kind!=='linux'||!d.prom||!d.services.prometheus||!d.services.prometheus.running) return; const old=d.prom.active||{}, A={}; promNote(d);
    d.prom.rules.forEach(r=>{ let v=[]; try{ v=promEval(d,r.expr); }catch(e){ return; } (Array.isArray(v)?v:[]).forEach(x=>{ const l={...x.l,...r.labels}; delete l.__name__; const k=r.name+labelStr(l); A[k]={name:r.name,labels:l,notes:r.notes,wait:r.wait,since:old[k]?old[k].since:now}; }); }); d.prom.active=A; });
  CLOCK_HOOKS.forEach(f=>f(now));
}
function promHttp(d,path){
  const J=o=>printLine(JSON.stringify({status:'success',data:o})), [p,q]=path.split('?'), ts=+(simNow()/1000).toFixed(3); promTick();
  if(p==='/-/healthy'||p==='/-/ready'){ printLine(`Prometheus Server is ${p==='/-/ready'?'Ready':'Healthy'}.`); return; }
  if(p==='/api/v1/query'){ const e=decodeURIComponent(((/(?:^|&)query=([^&]*)/.exec(q||'')||[])[1]||'').replace(/\+/g,' ')); try{ const v=promEval(d,e); J(typeof v==='number'?{resultType:'scalar',result:[ts,String(v)]}:{resultType:'vector',result:v.map(x=>({metric:x.l,value:[ts,String(x.v)]}))}); }catch(x){ if(!x.prom) throw x; printLine(JSON.stringify({status:'error',errorType:'bad_data',error:`invalid parameter "query": ${x.prom}`})); } return; }
  if(p==='/api/v1/query_range'){ const g=k=>decodeURIComponent(((new RegExp('(?:^|&)'+k+'=([^&]*)').exec(q||'')||[])[1]||'').replace(/\+/g,' ')), to=+g('end')||ts, from=+g('start')||to-3600, st=Math.max(15,durSec(g('step'))||+g('step')||60), n=Math.min(500,Math.max(2,Math.floor((to-from)/st)+1)); try{ const S=new Map(); promRange(d,g('query'),from*1000,to*1000,n).forEach(([t,v])=>(typeof v==='number'?[{l:{},v}]:v).forEach(x=>{ const k=labelStr(x.l); if(!S.has(k)) S.set(k,{metric:x.l,values:[]}); S.get(k).values.push([Math.round(t/1000),numStr(x.v)]); })); J({resultType:'matrix',result:[...S.values()]}); }catch(x){ if(!x.prom) throw x; printLine(JSON.stringify({status:'error',errorType:'bad_data',error:`invalid parameter "query": ${x.prom}`})); } return; }
  if(p==='/api/v1/targets'){ J({activeTargets:promSeries(d).filter(x=>x.l.__name__==='up').map(x=>({labels:{instance:x.l.instance,job:x.l.job},scrapeUrl:`http://${x.l.instance}/metrics`,lastError:x.why,health:x.v?'up':'down'}))}); return; }
  if(p==='/api/v1/alerts'){ J({alerts:promAlerts(d).map(x=>({labels:{alertname:x.name,...x.labels},annotations:x.notes,state:x.state,activeAt:new Date(x.since).toISOString()}))}); return; }
  if(p==='/api/v1/rules'){ J({groups:[{name:'loaded',rules:d.prom.rules.map(r=>({name:r.name,query:r.expr,duration:r.wait}))}]}); return; }
  if(p==='/metrics'){ printLine('prometheus_build_info{version="2.45.3"} 1'); return; } printLine('<a href="/graph">Found</a>.   (the web UI is not simulated: use promtool or /api/v1/query)');
}
function cmdPromtool(a){
  const d=D(); if(!d.services.prometheus){ printLine('promtool: command not found','err'); world.status=127; return; } const [x,y,...rest]=a;
  if(x==='check'&&(y==='config'||y==='rules')){ const f=plainArgs(rest)[0]; if(!f){ printLine(`promtool: error: required argument '${y}-files' not provided`,'err'); return; } const p=resolvePath(f); printLine(`Checking ${f}`);
    if(y==='rules'){ const r=promRules(d,p); if(r.err){ printLine(`  FAILED:\n${r.err}`,'err'); return; } printLine(`  SUCCESS: ${r.rules.length} rules found`,'ok'); world.events.rules_ok=d.fs[p].c; return check(); }
    const c=promConfig(d,p); if(c.err){ printLine(`  FAILED: ${c.err}`,'err'); return; } const F=ruleFilesOf(d,c.ruleFiles); if(c.ruleFiles.length) printLine(`  SUCCESS: ${F.length} rule files found`,'ok'); printLine(` SUCCESS: ${f} is valid prometheus config file syntax`,'ok'); F.forEach(k=>{ const r=promRules(d,k); printLine(`\nChecking ${k}`); printLine(r.err?`  FAILED:\n${r.err}`:`  SUCCESS: ${r.rules.length} rules found`,r.err?'err':'ok'); }); if(!world.status) world.events.prom_checked=d.fs[p].c; return check(); }
  if(x==='query'&&y==='instant'){ const [srv,...e]=rest, m=/^http:\/\/([\w.-]+):9090\/?$/.exec(srv||''), dst=m&&deviceAt(m[1]); if(!m||!e.length){ printLine('usage: promtool query instant http://localhost:9090 <expr>','err'); return; } if(!dst||portState(d,dst,9090)!=='open'){ printLine(`query error: Post "${srv}/api/v1/query": dial tcp ${m[1]}:9090: connect: connection refused`,'err'); return; }
    promTick(); try{ const v=promEval(dst,e.join(' ')), ts=Math.floor(simNow()/1000); if(typeof v==='number') printLine(`scalar: ${numStr(v)} @[${ts}]`); else if(!v.length){ if(!world.capture) printLine('(empty result: no series match right now)','sys'); world.events.empty_query=e.join(' '); check(); } else v.forEach(s=>printLine(`${s.l.__name__||''}${labelStr(s.l)||(s.l.__name__?'':'{}')} => ${numStr(s.v)} @[${ts}]`)); }catch(er){ if(!er.prom) throw er; printLine(`query error: bad_data: invalid parameter "query": ${er.prom}`,'err'); } return; }
  printLine('usage: promtool check config <file> | check rules <file> | query instant <server> <expr>','err');
}
Object.assign(APT,{
  'prometheus-node-exporter':{ver:'1.7.0-1ubuntu0.3',svc:true,setup(d){ d.services['prometheus-node-exporter']=svcOf('Prometheus exporter for machine metrics',9100,'node_exporter','/usr/bin/prometheus-node-exporter','prometheus'); }},
  prometheus:{ver:'2.45.3+ds-2ubuntu0.3',svc:true,setup(d){ seedProm(d); d.services.prometheus.running=false; }},
  fail2ban:{ver:'1.0.2-3ubuntu0.1',svc:true,setup(d){ d.services.fail2ban=svcOf('Fail2Ban Service',0,'fail2ban','/usr/bin/fail2ban-server -xf start'); if(!d.fs['/etc/fail2ban']) d.fs['/etc/fail2ban']={t:'d'}; d.fs['/etc/fail2ban/jail.conf']={t:'f',c:'# Do not edit this file: package updates overwrite it.\n# Put your changes in jail.local instead.\n[DEFAULT]\nbantime  = 10m\nfindtime  = 10m\nmaxretry = 5\n\n[sshd]\nport    = ssh\nlogpath = %(sshd_log)s\n'}; }}
});
const PROM_YML="global:\n  scrape_interval: 15s\n\nrule_files:\n  - rules/*.yml\n\nscrape_configs:\n  - job_name: prometheus\n    static_configs:\n      - targets: ['localhost:9090']\n";
function seedProm(d){ if(!d.packages.includes('prometheus')) d.packages.push('prometheus'); d.services.prometheus={...svcOf('Monitoring system and time series database',9090,'prometheus','/usr/bin/prometheus','prometheus'),enabled:true,running:true}; Object.assign(d.fs,{'/etc/prometheus':{t:'d'},'/etc/prometheus/rules':{t:'d'},'/etc/prometheus/prometheus.yml':{t:'f',c:PROM_YML}}); const c=promConfig(d,'/etc/prometheus/prometheus.yml'); d.prom={jobs:c.jobs,am:[],rules:[],active:{},log:[]}; }

Object.assign(EXTRA_CMDS,{ stat:cmdStat, cp:(a,e)=>cmdCpMv('cp',a,e), mv:(a,e)=>cmdCpMv('mv',a,e), tar:cmdTar, diff:cmdDiff, groupadd:(a,e)=>cmdGroupadd('groupadd',a,e), groupdel:(a,e)=>cmdGroupadd('groupdel',a,e), gpasswd:cmdGpasswd, visudo:cmdVisudo, top:cmdTop, htop:cmdTop, kill:(a,e)=>cmdKill('kill',a,e), pkill:(a,e)=>cmdKill('pkill',a,e), pgrep:cmdPgrep, openssl:cmdOpenssl, nginx:cmdNginx, nc:cmdNc, 'ssh-keygen':cmdKeygen, 'ssh-copy-id':cmdCopyId, 'fail2ban-client':cmdF2b, promtool:cmdPromtool });
LINUX_CMDS.push('groups','ssh','stat','cp','mv','tar','diff','groupadd','groupdel','gpasswd','visudo','top','kill','pkill','pgrep','openssl','nginx','nc','ssh-keygen','ssh-copy-id','fail2ban-client','promtool');
PATH_CMDS.push('chown','stat','cp','mv','tar','diff','visudo');
SUB_CMDS.systemctl.push('daemon-reload','kill','cat'); SUB_CMDS.docker.push('compose'); Object.assign(SUB_CMDS,{ promtool:['check','query'], 'fail2ban-client':['status','set','reload'], openssl:['req','x509','rand','version'] });
