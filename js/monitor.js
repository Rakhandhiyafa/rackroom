/* ============================================================================
   rackroom — Grafana and Alertmanager
   Grafana reads a data source file at start and dashboards from disk; the open
   dashboard is drawn in the right panel from real PromQL results. Alertmanager
   routes firing alerts to receivers and keeps silences. Labs: dashboard, oncall.
============================================================================ */
"use strict";
/* --------------------------------- grafana ------------------------------- */
const GRAF_DS='/etc/grafana/provisioning/datasources', GRAF_DB='/var/lib/grafana/dashboards/web.json';
function grafLoad(d){
  d.graf={ds:null}; const f=Object.keys(d.fs).find(k=>k.startsWith(GRAF_DS+'/')&&/\.ya?ml$/.test(k)); if(!f) return null; let y; try{ y=yamlParse(d.fs[f].c); }catch(e){ if(!e.msg) throw e; return `logger=provisioning level=error msg="Failed to provision data sources" error="${e.msg}"`; }
  const L=isMap(y)&&Array.isArray(y.datasources)?y.datasources:null; if(!L||!L.every(x=>isMap(x)&&x.name&&x.type)) return 'logger=provisioning level=error msg="Failed to provision data sources" error="datasources needs a list of entries with name, type and url"';
  const s=L.find(x=>x.type==='prometheus'); if(s) d.graf.ds={name:String(s.name),url:String(s.url||'')}; return null;
}
UNIT_HOOK['grafana-server']={ start:grafLoad };
/* the Prometheus behind the data source, or {err} */
function grafSource(d){
  const s=d.graf&&d.graf.ds; if(!s) return {err:'no data source'}; const m=/^https?:\/\/([\w.-]+)(?::(\d+))?\/?$/.exec(s.url); if(!m) return {err:`invalid data source URL: ${s.url||'(empty)'}`};
  const port=+m[2]||80, p=['localhost','127.0.0.1'].includes(m[1])?d:Object.values(world.devices).find(x=>x.kind==='linux'&&(x.hostname===m[1]||x.interfaces.eth0.ip===m[1])), st=portState(d,p,port); if(st!=='open') return {err:`Post "${s.url}/api/v1/query_range": dial tcp ${m[1]}:${port}: ${st==='refused'?'connect: connection refused':'i/o timeout'}`}; if(port!==9090||!p.prom) return {err:`${s.url} is not a Prometheus server`}; return {p};
}
function grafBoard(d){
  let j; try{ j=JSON.parse((d.fs[GRAF_DB]||{c:''}).c); }catch(e){ return {err:'web.json is not valid JSON: '+e.message.split('\n')[0].slice(0,90)}; } if(!j||!Array.isArray(j.panels)) return {err:'web.json has no list of panels'};
  return { title:String(j.title||''), panels:j.panels.slice(0,6).map(p=>({title:String((p||{}).title||''),unit:String((p||{}).unit||''),expr:String((((p||{}).targets||[])[0]||{}).expr||'')})) };
}
const grafHost=()=>Object.values(world.devices).find(d=>d.kind==='linux'&&d.services['grafana-server']);
const shortNum=v=>!isFinite(v)?'n/a':Math.abs(v)>=1e6?(v/1e6).toFixed(1)+'M':Math.abs(v)>=1e4?(v/1e3).toFixed(0)+'k':Math.abs(v)>=100?v.toFixed(0):Math.abs(v)>=10?v.toFixed(1):v.toFixed(2);
function renderDash(){
  const box=$('#dashBox'); if(!box) return; const d=grafHost(); box.hidden=!d; if(!d) return; const run=d.services['grafana-server'].running, src=run?grafSource(d):{err:'grafana-server is not running'}, B=grafBoard(d), now=simNow();
  if(src.p) promNote(src.p); const key=JSON.stringify([src.err,(d.fs[GRAF_DB]||{}).c,Math.floor(now/SCRAPE),src.p&&(src.p.prom.log||[]).length,LANG]), wrap=$('#dash'); if(wrap.key===key&&wrap.childNodes.length) return; wrap.key=key; wrap.replaceChildren();
  if(B.err||src.err&&!run) { wrap.appendChild(put('p','dash-err',B.err||src.err)); return; } if(src.err) wrap.appendChild(put('p','dash-err',src.err));
  B.panels.forEach(p=>{
    const fig=el('figure','dp'), S=new Map(); let err=src.err?'No data':''; if(!err) try{ promRange(src.p,p.expr,now-36e5,now,40).forEach(([t,v],i)=>(typeof v==='number'?[{l:{},v}]:v).forEach(x=>{ const k=labelStr(x.l); if(!S.has(k)) S.set(k,[]); if(isFinite(x.v)) S.get(k).push([i,x.v]); })); }catch(e){ if(!e.prom) throw e; err=e.prom; }
    const L=[...S.values()].filter(s=>s.length>1).slice(0,8), last=L.length===1?L[0][L[0].length-1][1]:null, cap=el('figcaption'); if(!err&&!L.length) err='No data'; cap.append(put('span','',p.title),put('b','',err?'—':last===null?`${L.length} series`:shortNum(last)+(p.unit?' '+p.unit:''))); fig.appendChild(cap);
    if(err) fig.appendChild(put('p','dash-err',err)); else { const V=L.flat().map(x=>x[1]), hi=Math.max(...V)*1.08||1, lo=Math.min(0,...V), y=v=>(44-(v-lo)/(hi-lo)*42).toFixed(1), path=L.map(s=>`<polyline points="${s.map(([i,v])=>`${(i*260/39).toFixed(1)},${y(v)}`).join(' ')}"/>`).join('');
      const g=el('div'); g.innerHTML=`<svg viewBox="0 0 260 46" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="44.5" x2="260" y2="44.5"/>${path}</svg>`; fig.append(g,put('span','dp-x',t('dash_hour',{max:shortNum(hi/1.08)}))); }
    wrap.appendChild(fig); });
}

/* ------------------------------ alertmanager ----------------------------- */
const AM_FILE='/etc/prometheus/alertmanager.yml';
function amMatcher(s){ const m=/^\s*([A-Za-z_]\w*)\s*(=~|!~|!=|=)\s*"?([^"]*?)"?\s*$/.exec(String(s)); return m?[m[1],m[2],m[3]]:null; }
const amHit=(l,[k,o,v])=>{ const x=String(l[k]===undefined?'':l[k]); if(o==='=') return x===v; if(o==='!=') return x!==v; try{ return new RegExp(`^(?:${v})$`).test(x)===(o==='=~'); }catch(e){ return false; } };
/* → {err} or {route:{receiver,wait,M,kids}, receivers} */
function amConfig(d,path){
  const n=d.fs[path]; if(!n) return {err:`open ${path}: no such file or directory`}; let y; try{ y=yamlParse(n.c); }catch(e){ if(!e.msg) throw e; return {err:e.msg}; } if(!isMap(y)) return {err:'no route provided in config'};
  for(const k in y) if(!['global','route','receivers','inhibit_rules','templates','time_intervals'].includes(k)) return {err:`yaml: unmarshal errors:\n  field ${k} not found in type config.plain`}; const names=[];
  for(const r of Array.isArray(y.receivers)?y.receivers:[]){ if(!isMap(r)||!r.name) return {err:'missing name in receiver'}; if(names.includes(String(r.name))) return {err:`notification config name "${r.name}" is not unique`}; names.push(String(r.name)); }
  if(!isMap(y.route)) return {err:'no route provided in config'}; if(!y.route.receiver) return {err:'root route must specify a default receiver'}; if(y.route.matchers||y.route.match) return {err:'root route must not have any matchers'}; let bad=null;
  const walk=(r,up)=>{ if(!isMap(r)){ bad=bad||'yaml: unmarshal errors: a route must be a mapping'; return null; } for(const k in r) if(!['receiver','matchers','match','routes','continue','group_by','group_wait','group_interval','repeat_interval'].includes(k)) bad=bad||`yaml: unmarshal errors:\n  field ${k} not found in type config.plain`;
    const rec=r.receiver?String(r.receiver):up.receiver; if(!names.includes(rec)) bad=bad||`undefined receiver "${rec}" used in route`; if(r.matchers&&!Array.isArray(r.matchers)) bad=bad||'yaml: unmarshal errors: cannot unmarshal !!str into []string (matchers must be a list)'; const w=r.group_wait?durSec(r.group_wait):up.wait; if(w===null) bad=bad||`not a valid duration string: "${r.group_wait}"`;
    const M=[...(Array.isArray(r.matchers)?r.matchers:[]).map(x=>{ const m=amMatcher(x); if(!m) bad=bad||`bad matcher format: ${x}`; return m; }),...(isMap(r.match)?Object.entries(r.match).map(([k,v])=>[k,'=',String(v)]):[])]; const me={receiver:rec,wait:w,M:M.filter(Boolean),on:!!r.continue,kids:[]}; if(r.routes&&!Array.isArray(r.routes)) bad=bad||'yaml: unmarshal errors: routes must be a list'; me.kids=(Array.isArray(r.routes)?r.routes:[]).map(x=>walk(x,me)).filter(Boolean); return me; };
  const route=walk(y.route,{receiver:'',wait:30}); return bad?{err:bad}:{route,receivers:names};
}
/* the routes that get an alert with these labels */
function amRoutes(r,l){ const R=[]; for(const k of r.kids) if(k.M.every(m=>amHit(l,m))){ R.push(...amRoutes(k,l)); if(!k.on) break; } return R.length?R:[r]; }
function amLoad(d){ const c=amConfig(d,AM_FILE); if(c.err) return `level=error component=configuration msg="Loading configuration file failed" file=${AM_FILE} err="${c.err.split('\n').join(' ')}"`; d.am={conf:c,silences:(d.am||{}).silences||[],sent:(d.am||{}).sent||{}}; return null; }
UNIT_HOOK['prometheus-alertmanager']={ start:amLoad, reload(d){ const e=amLoad(d); if(e){ logJournal(d,'prometheus-alertmanager',e,'alertmanager[2590]'); printLine('Job for prometheus-alertmanager.service failed.\nSee "systemctl status prometheus-alertmanager.service" and "journalctl -xeu prometheus-alertmanager.service" for details.','err'); } check(); } };
const amOn=d=>!!d.am&&!!d.services['prometheus-alertmanager']&&d.services['prometheus-alertmanager'].running;
/* firing alerts from every Prometheus that names this server as its Alertmanager */
function amAlerts(d){
  return Object.values(world.devices).filter(p=>p.kind==='linux'&&p.prom&&p.services.prometheus&&p.services.prometheus.running&&(p.prom.am||[]).some(a=>{ const [h,q]=a.split(':'); return +q===9093&&(['localhost','127.0.0.1'].includes(h)?p===d:h===d.hostname||h===d.interfaces.eth0.ip); })).flatMap(promAlerts).filter(x=>x.state==='firing').map(x=>({l:{alertname:x.name,...x.labels},notes:x.notes,at:x.since+x.wait*1000}));
}
/* after the drill the player has to look: an empty list on the screen */
const amLooked=A=>{ if(world.events.am_quiet&&!A.length) world.events.am_clear=true; return A; };
const amSilenced=(d,l,now)=>d.am.silences.some(s=>s.until>now&&s.from<=now&&s.M.every(m=>amHit(l,m)));
function amTick(now){
  Object.values(world.devices).forEach(d=>{ if(d.kind!=='linux'||!amOn(d)) return; const A=amAlerts(d), live=new Set();
    const tell=(r,l,st)=>{ (world.events.notified=world.events.notified||{})[r+'|'+l.alertname+'|'+st]=true; printLine(`[${r}] ${st==='firing'?'FIRING':'RESOLVED'}  ${l.alertname}  ${l.instance||''}`,r==='chat'||world.capture?'sys':'warn'); };
    A.forEach(a=>amRoutes(d.am.conf.route,a.l).forEach(r=>{ const k=r.receiver+labelStr(a.l); live.add(k); if(d.am.sent[k]||now<a.at+r.wait*1000||amSilenced(d,a.l,now)) return; d.am.sent[k]=[r.receiver,a.l]; tell(r.receiver,a.l,'firing'); }));
    Object.entries(d.am.sent).forEach(([k,[r,l]])=>{ if(live.has(k)) return; delete d.am.sent[k]; if(!A.some(a=>labelStr(a.l)===labelStr(l))&&!amSilenced(d,l,now)) tell(r,l,'resolved'); }); });
}
CLOCK_HOOKS.push(amTick);
const amTime=ms=>new Date(ms).toISOString().slice(0,19).replace('T',' ')+' UTC';
const matcherStr=([k,o,v])=>`${k}${o}"${v}"`;
function cmdAmtool(a){
  const d=D(); if(!d.services['prometheus-alertmanager']){ printLine('amtool: command not found','err'); world.status=127; return; }
  const opt=(...N)=>{ for(let i=0;i<a.length;i++) for(const n of N){ if(a[i]===n) return a[i+1]; if(a[i].startsWith(n+'=')) return a[i].slice(n.length+1); } }, TAKES=['--config.file','--alertmanager.url','--comment','-c','--duration','-d','--author','-a','-o','--output'], P=a.filter((x,i)=>!x.startsWith('-')&&!TAKES.includes(a[i-1])), [x,y,...rest]=P, usage=()=>printLine('usage: amtool check-config <file> | config routes [test <label>=<value>…] | alert query | silence add <label>=<value>… --comment=<text> [--duration=1h] | silence query | silence expire <id>','err');
  if(x==='check-config'){ const p=resolvePath(y||AM_FILE), c=amConfig(d,p); if(c.err){ printLine(`Checking '${p}'  FAILED: ${c.err}`,'err'); printLine('amtool: error: failed to validate 1 file(s)','err'); return; } printLine(`Checking '${p}'  SUCCESS`,'ok'); printLine(`Found:\n - global config\n - route\n - 0 inhibit rules\n - ${c.receivers.length} receivers\n - 0 templates`); world.events.am_checked=d.fs[p].c; return check(); }
  if(x==='config'&&y==='routes'){ const f=opt('--config.file'), c=f?amConfig(d,resolvePath(f)):amOn(d)?d.am.conf:{err:'Get "http://localhost:9093/api/v2/status": dial tcp 127.0.0.1:9093: connect: connection refused'}; if(c.err){ printLine('amtool: error: '+c.err,'err'); return; }
    if(rest[0]==='test'){ const l={}; for(const m of rest.slice(1)){ const i=m.indexOf('='); if(i<1){ printLine(`amtool: error: expected label=value, got '${m}'`,'err'); return; } l[m.slice(0,i)]=m.slice(i+1).replace(/^"|"$/g,''); } const R=amRoutes(c.route,l).map(r=>r.receiver).join(','); printLine(R); (world.events.am_tested=world.events.am_tested||{})[labelStr(l)]=R; return check(); }
    const show=(r,pre,last,top)=>{ printLine((top?'.\n└── default-route':pre+(last?'└── ':'├── ')+`{${r.M.map(matcherStr).join(',')}}`)+`  receiver: ${r.receiver}`); r.kids.forEach((k,i)=>show(k,pre+(top?'    ':last?'    ':'│   '),i===r.kids.length-1)); }; printLine('Routing tree:'); show(c.route,'',true,true); return; }
  if(['alert','silence'].includes(x)&&!amOn(d)){ printLine('amtool: error: Get "http://localhost:9093/api/v2/alerts": dial tcp 127.0.0.1:9093: connect: connection refused','err'); return; } const now=simNow();
  if(x==='alert'&&(!y||y==='query')){ promTick(); amLooked(amAlerts(d)); const M=rest.map(m=>amMatcher(m.includes('=')||m.includes('~')?m:'alertname='+m)).filter(Boolean), A=amAlerts(d).filter(q=>M.every(m=>amHit(q.l,m))&&(a.includes('--silenced')||a.includes('-s')?amSilenced(d,q.l,now):!amSilenced(d,q.l,now))); printLine('Alertname     Starts At                Summary                                State'); A.forEach(q=>printLine(`${pad(q.l.alertname,13)} ${amTime(q.at)}  ${pad(String((q.notes||{}).summary||'').replace(/\{\{\s*\$labels\.(\w+)\s*\}\}/g,(m,k)=>q.l[k]||''),38)} ${amSilenced(d,q.l,now)?'suppressed':'active'}`)); return check(); }
  if(x==='silence'&&y==='add'){ if(!opt('--comment','-c')){ printLine('amtool: error: comment required by config','err'); return; } const D1=opt('--duration','-d')||'1h', s=durSec(D1); if(!s){ printLine(`amtool: error: not a valid duration string: "${D1}"`,'err'); return; } if(!rest.length){ printLine('amtool: error: no matchers specified','err'); return; }
    const M=rest.map((m,i)=>amMatcher(!i&&!/[=~]/.test(m)?'alertname='+m:m)), b=M.findIndex(m=>!m); if(b>=0){ printLine(`amtool: error: bad matcher format: ${rest[b]}`,'err'); return; } if(M.every(m=>amHit({},m))){ printLine('amtool: error: at least one matcher must not match the empty string','err'); return; }
    const id=`${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`; d.am.silences.push({id,M,from:now,until:now+s*1000,by:opt('--author','-a')||d.user,note:String(opt('--comment','-c'))}); printLine(id); return check(); }
  if(x==='silence'&&(!y||y==='query')){ printLine(`${pad('ID',38)}${pad('Matchers',44)}${pad('Ends At',25)}${pad('Created By',12)}Comment`); d.am.silences.filter(s=>s.until>now).forEach(s=>printLine(`${pad(s.id,38)}${pad(s.M.map(matcherStr).join(' '),44)}${pad(amTime(s.until),25)}${pad(s.by,12)}${s.note}`)); return; }
  if(x==='silence'&&y==='expire'){ const s=d.am.silences.find(q=>q.id===rest[0]); if(!s){ printLine(`amtool: error: [DELETE /silence/{silenceID}][404] silence not found`,'err'); return; } s.until=now; return check(); } usage();
}
EXTRA_CMDS.amtool=cmdAmtool; LINUX_CMDS.push('amtool'); SUB_CMDS.amtool=['check-config','config','alert','silence'];
Object.assign(HTTP_SERVICES,{
  3000:(d,path)=>{ if(path==='/api/health') printLine('{\n  "commit": "83b9528bce85cf9371320f6d6e450916156da3f6",\n  "database": "ok",\n  "version": "11.2.0"\n}'); else printLine('<a href="/login">Found</a>.   (the dashboard is drawn in the panel on the right)'); },
  9093:(d,path)=>{ if(/^\/-\/(healthy|ready)$/.test(path)) printLine('OK'); else if(path.startsWith('/api/v2/alerts')) printLine(JSON.stringify(amLooked(amAlerts(d)).map(x=>({labels:x.l,annotations:x.notes,startsAt:new Date(x.at).toISOString(),status:{state:amSilenced(d,x.l,simNow())?'suppressed':'active'}})))); else if(path.startsWith('/api/v2/silences')) printLine(JSON.stringify(d.am.silences.map(s=>({id:s.id,comment:s.note,endsAt:new Date(s.until).toISOString()})))); else printLine('<a href="/#/alerts">Found</a>.   (the web UI is not simulated: use amtool or /api/v2/alerts)'); }
});
APT['prometheus-alertmanager']={ver:'0.26.0+ds-1ubuntu0.2',svc:true,setup(d){ seedAm(d); d.services['prometheus-alertmanager'].running=false; }};
const AM_YML='route:\n  receiver: chat\n  group_wait: 30s\n\nreceivers:\n  - name: chat\n    webhook_configs:\n      - url: http://chat.rackroom.local/hook\n  - name: pager\n    webhook_configs:\n      - url: http://pager.rackroom.local/hook\n';
function seedAm(d){ if(!d.packages.includes('prometheus-alertmanager')) d.packages.push('prometheus-alertmanager'); d.services['prometheus-alertmanager']={...svcOf('Alertmanager for prometheus',9093,'alerts','/usr/bin/prometheus-alertmanager','prometheus'),running:true,enabled:true}; d.fs['/etc/prometheus']=d.fs['/etc/prometheus']||{t:'d'}; d.fs[AM_FILE]={t:'f',c:AM_YML}; amLoad(d); }

/* ----------------------------------- labs -------------------------------- */
{
const {F,DIR,V,monPair,NODE_JOB,EXPORTER,RULES}=LAB_KIT, W1=()=>V('web-01'), M1=()=>V('mon-01'), DEV={role:'DevOps',roleCls:'role-dev'}, Q='promtool query instant http://localhost:9090 ';
/* web-01 with a running exporter that mon-01 may read */
function watched(){ const {w,m}=monPair(); APT[EXPORTER].setup(w); w.packages.push(EXPORTER); Object.assign(w.services[EXPORTER],{running:true,enabled:true}); w.firewall.rules.push({to:'9100/tcp',action:'ALLOW',from:'10.10.20.30',port:9100,proto:'tcp'}); m.fs['/etc/prometheus/prometheus.yml'].c=PROM_YML+NODE_JOB; world.activeId='mon-01'; return {w,m}; }
const reread=m=>{ const c=promConfig(m,'/etc/prometheus/prometheus.yml'); m.prom.jobs=c.jobs; m.prom.am=c.am; };

const E_RPS='sum(rate(http_requests_total[5m]))', E_ERR='100 * sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))', E_CPU='100 - avg(rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100';
const BOARD=(...E)=>JSON.stringify({title:'Shop',panels:[['Requests per second','req/s'],['Failed requests','%'],['CPU used on web-01','%']].map(([title,unit],i)=>({title,unit,type:'timeseries',targets:[{expr:E[i]}]}))},null,2)+'\n';
const one=(e)=>{ try{ const v=promEval(M1(),e); return typeof v==='number'?v:v.length===1?v[0].v:NaN; }catch(x){ if(!x.prom) throw x; return NaN; } }, near=(v,w)=>Math.abs(v-w)<=Math.abs(w)*.12;
const COUNTS=/\b(rate|irate|increase)\s*\(/;
/* any sensible range is a right answer, so v may match the query with a shorter or longer one */
const WAYS=[e=>e,e=>e.replace(/\brate/g,'irate'),...['1m','2m','10m','15m','30m'].map(r=>e=>e.replace(/5m/g,r))], fits=(v,want)=>isFinite(v)&&WAYS.some(f=>near(v,one(f(want)))), right=(expr,want)=>COUNTS.test(expr)&&fits(one(expr),want);
const DS_YML='apiVersion: 1\n\ndatasources:\n  - name: Prometheus\n    type: prometheus\n    access: proxy\n    url: http://localhost:9091\n    isDefault: true\n';
insertAfter('monitoring',{ id:'dashboard', ...DEV, title:'A dashboard that tells the truth',
  brief:[ "Support says some customers cannot pay. The dashboard on <code>mon-01</code> should show it, but its panels are empty, and before they were empty they only went up.",
    "First connect Grafana to Prometheus: the data source is in <code>/etc/grafana/provisioning/datasources/prometheus.yaml</code>, and Grafana reads it when it starts. Then repair the three panels in <code>/var/lib/grafana/dashboards/web.json</code>. That file is read again as soon as you save it.",
    "<code>http_requests_total</code> and <code>node_cpu_seconds_total</code> are counters: they only grow. <code>rate(x[5m])</code> turns a counter into a speed per second. Try each query with <code>promtool</code> before you put it on the wall." ],
  setup(){
    const {w,m}=watched(), OK=[['/',200,14],['/product',200,22],['/checkout',200,5.1],['/checkout',500,.02],['/checkout',503,.01]]; w.services.shop={...svcOf('Shop application',8080,'shop','/opt/shop/shop-web','www-data'),running:true,enabled:true}; w.firewall.rules.push({to:'8080/tcp',action:'ALLOW',from:'10.10.20.30',port:8080,proto:'tcp'}); w.app={port:8080,rps:OK};
    m.fs['/etc/prometheus/prometheus.yml'].c+="  - job_name: shop\n    static_configs:\n      - targets: ['10.10.20.10:8080']\n"; reread(m);
    const now=simNow(); m.prom.log=[]; promNote(m,now-3*36e5); w.app={port:8080,rps:[['/',200,14],['/product',200,22],['/checkout',200,2.4],['/checkout',500,1.9],['/checkout',503,.8]]}; promNote(m,now-22*6e4);
    m.services['grafana-server']={...svcOf('Grafana instance',3000,'grafana','/usr/share/grafana/bin/grafana server','grafana'),running:true,enabled:true}; m.packages.push('grafana'); ['/etc/grafana','/etc/grafana/provisioning',GRAF_DS,'/var/lib','/var/lib/grafana','/var/lib/grafana/dashboards'].forEach(p=>{ m.fs[p]=DIR(); }); m.fs[GRAF_DS+'/prometheus.yaml']=F(DS_YML); m.fs[GRAF_DB]=F(BOARD('http_requests_total','http_requests_total{status="500"}','node_cpu_seconds_total')); grafLoad(m); },
  evidence(shown,line){ const e=world.events; if(world.activeId!=='mon-01'||!/query/.test(line)) return; const N=(shown.match(/=> (-?[\d.]+(?:e[+-]\d+)?)/g)||[]).map(x=>+x.slice(3)); if(COUNTS.test(line)&&N.length===1){ if(/http_requests_total/.test(line)){ if(!/status/.test(line)&&fits(N[0],E_RPS)) e.q_rps=true; if(/status/.test(line)&&(fits(N[0],E_ERR)||fits(N[0]*100,E_ERR))) e.q_err=true; } if(/node_cpu/.test(line)&&(fits(N[0],E_CPU)||fits(N[0]*100,E_CPU))) e.q_cpu=true; } if(COUNTS.test(line)&&/status/.test(line)&&/handler="\/checkout"/.test(shown)&&!/handler="\/(product)?"/.test(shown)) e.q_page=true; },
  objectives:[
    {id:'source', text:'On mon-01, connect Grafana to Prometheus on port 9090', hint:`connect mon-01\nsudo sed -i 's/9091/9090/' ${GRAF_DS}/prometheus.yaml\nsudo systemctl restart grafana-server`, check:()=>M1().services['grafana-server'].running&&!!grafSource(M1()).p },
    {id:'rps', text:'Query the requests per second of the whole shop, as one number', hint:`connect mon-01\n${Q}'${E_RPS}'`, check:()=>!!world.events.q_rps },
    {id:'errors', text:'Query the share of requests that fail (status 5xx), in percent', hint:`connect mon-01\n${Q}'${E_ERR}'`, check:()=>!!world.events.q_err },
    {id:'cpu', text:'Query how busy the CPU of web-01 is, in percent', hint:`connect mon-01\n${Q}'${E_CPU}'`, check:()=>!!world.events.q_cpu },
    {id:'panels', text:'Put the three queries into the dashboard', hint:`connect mon-01\nsudo nano ${GRAF_DB}\n(replace the three "expr" lines, in this order:)\n"expr": "${E_RPS}"\n"expr": "${E_ERR.replace(/"/g,'\\"')}"\n"expr": "${E_CPU.replace(/"/g,'\\"')}"`, check:()=>{ const B=grafBoard(M1()); return !B.err&&!!grafSource(M1()).p&&[E_RPS,E_ERR,E_CPU].every((e,i)=>B.panels[i]&&right(B.panels[i].expr,e)); } },
    {id:'page', text:'Find out which page is failing', hint:`connect mon-01\n${Q}'sum by (handler) (rate(http_requests_total{status=~"5.."}[5m]))'`, check:()=>!!world.events.q_page },
  ]});

const AM_ROUTE=AM_YML.replace('group_wait: 30s\n','group_wait: 30s\n  routes:\n    - matchers:\n        - severity="page"\n      receiver: pager\n'), ALERTING="\nalerting:\n  alertmanagers:\n    - static_configs:\n        - targets: ['localhost:9093']\n";
const TICKET='      - alert: HighLoad\n        expr: node_load1 > 4\n        for: 10m\n        labels:\n          severity: ticket\n', GONE={alertname:'InstanceDown',instance:'10.10.20.10:9100',job:'node',severity:'page'};
const routed=c=>{ const to=l=>amRoutes(c.route,l).map(r=>r.receiver).join(); return to(GONE)==='pager'&&to({alertname:'HighLoad',instance:'10.10.20.10:9100',job:'node',severity:'ticket'})==='chat'&&to({alertname:'X'})==='chat'; };
insertAfter('alerting',{ id:'oncall', ...DEV, title:'Wake the right person',
  brief:[ "Prometheus on <code>mon-01</code> knows when a server is gone, but it tells nobody. That is the job of Alertmanager, which already runs on port 9093 of the same machine and is not connected yet.",
    "Send alerts from Prometheus to <code>localhost:9093</code> with an <code>alerting:</code> block in <code>/etc/prometheus/prometheus.yml</code>. Then add a route in <code>/etc/prometheus/alertmanager.yml</code>: <code>severity=\"page\"</code> goes to the receiver <code>pager</code>, everything else stays in <code>chat</code>.",
    "Hold a drill: stop the node exporter on <code>web-01</code> and wait for the page. Then treat it as planned work: silence that one server for an hour, not the whole alert, and bring it back. <code>sleep 60</code> moves the lab clock." ],
  setup(){ const {m}=watched(); m.fs['/etc/prometheus/rules/web.yml']=F(RULES+TICKET); m.prom.rules=promRules(m,'/etc/prometheus/rules/web.yml').rules; reread(m); seedAm(m); },
  objectives:[
    {id:'wire', text:'Make Prometheus send its alerts to Alertmanager', hint:`connect mon-01\nsudo nano /etc/prometheus/prometheus.yml\n(add at the very end, without indentation:)${ALERTING.trimEnd()}\npromtool check config /etc/prometheus/prometheus.yml\nsudo systemctl reload prometheus`, check:()=>amOn(M1())&&(M1().prom.am||[]).some(x=>/^(localhost|127\.0\.0\.1|mon-01|10\.10\.20\.30):9093$/.test(x)) },
    {id:'route', text:'Route severity="page" to the pager, and everything else to chat', hint:`connect mon-01\nsudo nano ${AM_FILE}\n(the route section should read:)\nroute:\n  receiver: chat\n  group_wait: 30s\n  routes:\n    - matchers:\n        - severity="page"\n      receiver: pager\n(then:)\namtool check-config ${AM_FILE}\nsudo systemctl reload prometheus-alertmanager`, check:()=>amOn(M1())&&routed(M1().am.conf) },
    {id:'test', text:'Test the route without causing an alert', hint:'connect mon-01\namtool config routes test severity=page', check:()=>Object.entries(world.events.am_tested||{}).some(([l,r])=>/severity="page"/.test(l)&&r==='pager')&&routed(M1().am.conf) },
    {id:'drill', text:'Drill: stop the exporter on web-01 and get paged', hint:`connect web-01\nsudo systemctl stop ${EXPORTER}\nconnect mon-01\nsleep 60\nsleep 60\namtool alert query`, check:()=>!!(world.events.notified||{})['pager|InstanceDown|firing'] },
    {id:'silence', text:'Silence alerts from web-01 only, for the planned work', hint:'connect mon-01\namtool silence add instance=10.10.20.10:9100 --duration=1h --comment="planned work on web-01"', check:()=>!!world.events.am_quiet||(!!(world.events.notified||{})['pager|InstanceDown|firing']&&amSilenced(M1(),GONE,simNow())&&!amSilenced(M1(),{...GONE,instance:'10.10.20.99:9100'},simNow())&&(world.events.am_quiet=true)) },
    {id:'clear', text:'Bring the exporter back and see that no alert is left', hint:`connect web-01\nsudo systemctl start ${EXPORTER}\nconnect mon-01\namtool alert query --silenced`, check:()=>!!world.events.am_clear&&W1().services[EXPORTER].running&&(promTick(),!amAlerts(M1()).length) },
  ]});
}
