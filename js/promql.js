/* ============================================================================
   rackroom — Prometheus: metrics over time and PromQL
   A server keeps a short log of what its targets looked like, one entry per
   change. Every value in the past is calculated from that log, so counters,
   rate() and graphs work without storing samples.
============================================================================ */
"use strict";
const DAY_S=86400, BOOT_S=4.2*DAY_S, SCRAPE=15000, PROM_LOG=60;
/* real traffic is never flat: WAVE(t) runs a little faster and slower than the clock, but never backwards */
const WAVE=t=>{ const s=t/1000, p=2*Math.PI; return s+.17*1900/p*Math.sin(p*s/1900)+.09*430/p*Math.sin(p*s/430+1); };
/* one machine: gauges have v; counters have r (per second) and w (how much of it follows the wave) */
function nodeMetrics(d){
  const s=diskStat(d), dl={device:'/dev/vda1',fstype:'ext4',mountpoint:'/'}, load=loadAvg(d).map(Number), busy=Math.min(.98,.04+load[0]/4), G=(n,h,l,v)=>({n,h,l,v,k:'gauge'}), C=(n,h,l,r,w)=>({n,h,l,r,w,k:'counter'});
  const cpu=['0','1'].flatMap(c=>[['idle',1-busy,-busy],['system',busy*.25,busy*.25],['user',busy*.75,busy*.75]].map(([mode,r,w])=>C('node_cpu_seconds_total','Seconds the CPUs spent in each mode.',{cpu:c,mode},r,w)));
  return [G('node_filesystem_avail_bytes','Filesystem space available to non-root users in bytes.',dl,Math.round(s.avail)),G('node_filesystem_size_bytes','Filesystem size in bytes.',dl,s.size),G('node_load1','1m load average.',{},load[0]),G('node_load5','5m load average.',{},load[1]),G('node_memory_MemAvailable_bytes','Memory information field MemAvailable_bytes.',{},3221225472),G('node_memory_MemTotal_bytes','Memory information field MemTotal_bytes.',{},4101529600),
    ...cpu,C('node_network_receive_bytes_total','Network device statistic receive_bytes.',{device:'eth0'},48200,48200),C('node_network_transmit_bytes_total','Network device statistic transmit_bytes.',{device:'eth0'},191400,191400),G('node_uname_info','Labeled system information as provided by the uname system call.',{nodename:d.hostname,release:'6.8.0-45-generic'},1)];
}
/* an application that counts its own requests: d.app = {port, rps:[[handler,status,perSecond]…]} */
const appMetrics=d=>d.app.rps.map(([handler,status,r])=>({n:'http_requests_total',h:'Requests answered, by page and status code.',l:{handler,status:String(status)},r,w:r,k:'counter'}));
const metricsOf=(d,port)=>port===9100?nodeMetrics(d):d.app&&port===d.app.port?appMetrics(d):null;
const counterNow=(m,t)=>m.r*BOOT_S+m.r*((t/1000)%DAY_S);
const labelStr=l=>{ const K=Object.keys(l).filter(k=>k!=='__name__').sort(); return K.length?`{${K.map(k=>`${k}="${l[k]}"`).join(', ')}}`:''; };
const numStr=v=>!isFinite(v)?(isNaN(v)?'NaN':v>0?'+Inf':'-Inf'):Math.abs(v)>=1e6?v.toExponential().replace('e+','e+0').replace(/e\+0(\d\d)/,'e+$1'):String(+v.toFixed(4));
function promText(M){ let last=''; const t=simNow(); M.forEach(m=>{ if(m.n!==last) printLine(`# HELP ${m.n} ${m.h}\n# TYPE ${m.n} ${m.k}`); last=m.n; printLine(`${m.n}${labelStr(m.l).replace(/, /g,',')} ${numStr(m.k==='counter'?counterNow(m,t):m.v)}`); }); }

/* ---------------------------------- history ------------------------------ */
/* what every target answers right now */
function promTargets(d){
  return ((d.prom||{}).jobs||[]).flatMap(j=>j.targets.map(t=>{ const [h,p]=t.split(':'), port=+p||80, dst=['localhost','127.0.0.1'].includes(h)?d:Object.values(world.devices).find(x=>x.kind==='linux'&&x.interfaces.eth0.up&&(x.interfaces.eth0.ip===h||x.hostname===h)), st=portState(d,dst,port), M=st==='open'?(port===9090?[]:metricsOf(dst,port)):null;
    return { i:t, j:j.job, up:M?1:0, why:M?'':st==='open'?'server returned HTTP status 404 Not Found':st==='refused'?`dial tcp ${h}:${port}: connect: connection refused`:'context deadline exceeded', m:(M||[]).map(m=>m.k==='gauge'?[m.n,m.l,m.v]:[m.n,m.l,m.r,m.w]) }; }));
}
const counterAt=(m,e,t)=>{ const dt=(t-e.t)/1000, dw=WAVE(t)-WAVE(e.t); return Math.max(0,m[4]+m[2]*dt+m[3]*(dw-dt)); };
/* add an entry when something changed; at lets a lab write the past */
function promNote(d,at){
  const p=d.prom; if(!p) return; const L=p.log=Array.isArray(p.log)?p.log:[], T=promTargets(d), t=at||simNow(), key=JSON.stringify(T), last=L[L.length-1]; if(last&&last.k===key) return;
  const e={t,k:key,T}; T.forEach(x=>{ const o=last&&last.T.find(y=>y.i===x.i&&y.j===x.j); x.m.forEach(m=>{ if(m.length!==4) return; const was=o&&o.m.find(y=>y.length===5&&y[0]===m[0]&&labelStr(y[1])===labelStr(m[1])); m.push(was?counterAt(was,last,t):o&&o.up?0:m[2]*(BOOT_S+(t/1000)%DAY_S)); }); });
  L.push(e); if(L.length>PROM_LOG) L.shift();
}
/* all series as they were at time t → [{l,v}] */
function promAt(d,t){
  const L=(d.prom||{}).log||[]; let e=L[0]; for(const x of L) if(x.t<=t) e=x; else break; if(!e) return [];
  return e.T.flatMap(x=>{ const S={instance:x.i,job:x.j}; return [{l:{__name__:'up',...S},v:x.up,why:x.why},...x.m.map(m=>({l:{__name__:m[0],...m[1],...S},v:m.length===5?counterAt(m,e,t):m[2]}))]; });
}
const promSeries=d=>{ promNote(d); return promAt(d,simNow()); };

/* ----------------------------------- parser ------------------------------ */
const OVER={ avg:v=>v.reduce((a,b)=>a+b,0)/v.length, min:v=>Math.min(...v), max:v=>Math.max(...v), sum:v=>v.reduce((a,b)=>a+b,0), count:v=>v.length, last:v=>v[v.length-1] };
const slope=S=>{ const n=S.length, mx=S.reduce((a,s)=>a+s[0],0)/n, my=S.reduce((a,s)=>a+s[1],0)/n; let a=0,b=0; S.forEach(([x,y])=>{ a+=(x-mx)*(y-my); b+=(x-mx)**2; }); const k=b?a/b:0; return [k,my-k*mx]; };
const gain=S=>{ let g=0; for(let i=1;i<S.length;i++) g+=S[i][1]>=S[i-1][1]?S[i][1]-S[i-1][1]:S[i][1]; return g; };   // a counter that drops has restarted
/* functions of a range: samples [[seconds,value]…], length of the range, time, extra argument */
const RANGE_FN={ rate:S=>S.length<2?null:gain(S)/(S[S.length-1][0]-S[0][0]), increase:(S,r)=>S.length<2?null:gain(S)/(S[S.length-1][0]-S[0][0])*r, irate:S=>S.length<2?null:gain(S.slice(-2))/(S[S.length-1][0]-S[S.length-2][0]), delta:(S,r)=>S.length<2?null:(S[S.length-1][1]-S[0][1])/(S[S.length-1][0]-S[0][0])*r, deriv:S=>S.length<2?null:slope(S)[0], predict_linear:(S,r,t,x)=>S.length<2?null:(k=>k[0]*(t+x)+k[1])(slope(S)), changes:S=>S.filter((s,i)=>i&&s[1]!==S[i-1][1]).length };
Object.keys(OVER).forEach(k=>{ RANGE_FN[k+'_over_time']=S=>OVER[k](S.map(s=>s[1])); });
const VALUE_FN={ abs:Math.abs, ceil:Math.ceil, floor:Math.floor, round:(v,n)=>Math.round(v/(n||1))*(n||1), sqrt:Math.sqrt, clamp_min:(v,n)=>Math.max(v,n), clamp_max:(v,n)=>Math.min(v,n) };
const AGG={ sum:OVER.sum, avg:OVER.avg, min:OVER.min, max:OVER.max, count:OVER.count, topk:null, bottomk:null };
const promFail=m=>{ throw {prom:m}; };
function promParse(expr){
  const T=[]; let i=0;
  while(i<expr.length){ const s=expr.slice(i); let m; if((m=/^(\s+|#.*)/.exec(s))){ i+=m[0].length; continue; } const at=i+1;
    if((m=/^\[([^\]]*)\]/.exec(s))){ if(/:/.test(m[1])) promFail(`1:${at}: subqueries are not simulated in this lab`); const r=durSec(m[1].trim()); if(!r) promFail(`1:${at+1}: parse error: ${m[1].trim()?`not a valid duration string: "${m[1].trim()}"`:'missing unit character in duration'}`); T.push({r,at}); }
    else if((m=/^\{([^}]*)\}/.exec(s))){ const M=[]; for(const x of m[1].match(/(?:"(?:\\.|[^"])*"|'[^']*'|[^,"'])+/g)||[]){ if(!x.trim()) continue; const q=/^\s*(\w+)\s*(=~|!~|!=|=)\s*("(.*)"|'(.*)')\s*$/.exec(x); if(!q) promFail(`1:${at}: parse error: unexpected "${x.trim()}" in label matching`); M.push([q[1],q[2],q[4]!==undefined?q[4]:q[5]]); } T.push({M,at}); }
    else if((m=/^\d+(?:ms|[smhdw])(?![\w.])/.exec(s))) T.push({d:durSec(m[0]),at}); else if((m=/^(\d+(\.\d+)?|\.\d+)(e[+-]?\d+)?/i.exec(s))) T.push({n:+m[0],at});
    else if((m=/^[a-zA-Z_:][\w:]*/.exec(s))) T.push({w:m[0],at}); else if((m=/^(==|!=|>=|<=|[><+\-*/%^(),])/.exec(s))) T.push({o:m[0],at}); else promFail(`1:${at}: parse error: unexpected character: '${s[0]}'`);
    i+=m[0].length; }
  if(!T.length) promFail('no expression found in input'); let p=0; const end=expr.length+1;
  const isO=o=>T[p]&&T[p].o===o, isW=w=>T[p]&&T[p].w===w, show=t=>t.o?`<op:${t.o}>`:t.w?`identifier "${t.w}"`:t.M?'"{"':t.r?'"["':'number', unexp=()=>promFail(T[p]?`1:${T[p].at}: parse error: unexpected ${show(T[p])}`:`1:${end}: parse error: unexpected end of input`);
  const eat=o=>{ if(!isO(o)) T[p]||o!==')'?unexp():promFail('1:'+end+': parse error: unclosed left parenthesis'); p++; };
  const names=()=>{ eat('('); const L=[]; while(!isO(')')){ if(!T[p]||!T[p].w) unexp(); L.push(T[p++].w); if(isO(',')) p++; } p++; return L; };
  const post=e=>{ for(;;){ if(T[p]&&T[p].r){ if(e.k!=='sel'||e.r) promFail(`1:${T[p].at}: parse error: ranges only allowed for vector selectors`); e.r=T[p++].r; } else if(isW('offset')){ p++; if(!T[p]||!T[p].d) unexp(); e.off=T[p++].d; } else return e; } };
  const prim=()=>{ const t=T[p]; if(!t) unexp(); if(t.o==='('){ p++; const e=lv(0); eat(')'); return e.k==='sel'?{k:'par',e}:e; } if(t.o==='-'||t.o==='+'){ p++; const e=pow(); return t.o==='-'?{k:'neg',e}:e; } if('n' in t){ p++; return {k:'num',v:t.n}; } if(t.M){ p++; if(!t.M.some(m=>m[2]!=='')) promFail(`1:${t.at}: parse error: vector selector must contain at least one non-empty matcher`); return post({k:'sel',n:null,M:t.M}); } if(!t.w) unexp(); p++;
    if(Object.hasOwn(AGG,t.w)&&(isO('(')||isW('by')||isW('without'))){ const g={k:'agg',f:t.w}; const mod=()=>{ if(isW('by')||isW('without')){ g.mode=T[p++].w; g.L=names(); } }; mod(); eat('('); if(/^(top|bottom)k$/.test(t.w)){ g.q=lv(0); eat(','); } g.e=lv(0); eat(')'); if(!g.mode) mod(); return g; }
    if(isO('(')){ const known=Object.hasOwn(RANGE_FN,t.w)||Object.hasOwn(VALUE_FN,t.w)||['time','vector','scalar','sort','sort_desc','absent'].includes(t.w); if(!known) promFail(/^(histogram_quantile|label_replace|label_join|quantile_over_time|stddev_over_time|resets|holt_winters|group|quantile|stddev|count_values)$/.test(t.w)?`1:${t.at}: ${t.w}() is not simulated in this lab`:`1:${t.at}: parse error: unknown function with name "${t.w}"`);
      p++; const A=[]; while(!isO(')')){ A.push(lv(0)); if(isO(',')) p++; else if(!isO(')')) { if(T[p]) unexp(); eat(')'); } } p++; if(Object.hasOwn(RANGE_FN,t.w)){ if(!A[0]||A[0].k!=='sel'||!A[0].r) promFail(`1:${t.at+t.w.length+1}: parse error: expected type range vector in call to function "${t.w}", got instant vector`); } else if(!A.length&&t.w!=='time') promFail(`1:${t.at}: parse error: expected 1 argument(s) in call to "${t.w}", got 0`); return {k:'call',f:t.w,A}; }
    return post({k:'sel',n:t.w,M:T[p]&&T[p].M?T[p++].M:[]}); };
  const pow=()=>{ const a=prim(); if(isO('^')){ p++; return {k:'bin',o:'^',a,b:pow()}; } return a; };
  const LV=[['or'],['and','unless'],['==','!=','>','<','>=','<='],['+','-'],['*','/','%']];
  const lv=n=>{ if(n>=LV.length) return pow(); let a=lv(n+1); while(T[p]&&LV[n].includes(T[p].o||T[p].w)){ const x={k:'bin',o:T[p].o||T[p].w,a}; p++; if(isW('bool')){ x.bool=true; p++; } if(isW('on')||isW('ignoring')){ x.how=T[p++].w; x.L=names(); } if(isW('group_left')||isW('group_right')) promFail(`1:${T[p].at}: ${T[p].w} is not simulated in this lab`); x.b=lv(n+1); a=x; } return a; };
  const e=lv(0); if(p<T.length) unexp(); return e;
}

/* --------------------------------- evaluation ---------------------------- */
function promEval(d,expr,at){
  const tree=promParse(expr); promNote(d); return promRun(d,tree,at||simNow(),new Map());
}
/* the values between from and to, for graphs: [[t, result]…] */
function promRange(d,expr,from,to,n){ const tree=promParse(expr), memo=new Map(); promNote(d); return Array.from({length:n},(_,i)=>{ const t=from+(to-from)*i/(n-1); return [t,promRun(d,tree,t,memo)]; }); }
function promRun(d,tree,now,memo){
  const all=t=>{ let s=memo.get(t); if(!s){ s=promAt(d,t); if(memo.size<4000) memo.set(t,s); } return s; }, bare=l=>{ const r={...l}; delete r.__name__; return r; };
  const hit=(l,[k,o,v])=>{ const x=String(l[k]===undefined?'':l[k]); if(o==='=') return x===v; if(o==='!=') return x!==v; let re; try{ re=new RegExp(`^(?:${v})$`); }catch(e){ promFail(`error parsing regexp: "${v}"`); } return re.test(x)===(o==='=~'); };
  const pick=(e,t)=>(e.n==='ALERTS'?promAlerts(d).map(x=>({l:{__name__:'ALERTS',alertname:x.name,alertstate:x.state,...x.labels},v:1})):all(t)).filter(x=>(!e.n||x.l.__name__===e.n)&&e.M.every(m=>hit(x.l,m))).map(x=>({l:x.l,v:x.v}));
  const F={'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>a/b,'%':(a,b)=>a%b,'^':(a,b)=>a**b,'==':(a,b)=>a===b,'!=':(a,b)=>a!==b,'>':(a,b)=>a>b,'<':(a,b)=>a<b,'>=':(a,b)=>a>=b,'<=':(a,b)=>a<=b};
  const keyOf=(l,x)=>{ const r=bare(l); if(x.how) Object.keys(r).forEach(k=>{ if(x.L.includes(k)!==(x.how==='on')) delete r[k]; }); return labelStr(r); };
  function run(e){
    if(e.k==='num') return e.v; if(e.k==='par') return run(e.e); if(e.k==='neg'){ const v=run(e.e); return typeof v==='number'?-v:v.map(x=>({l:bare(x.l),v:-x.v})); }
    if(e.k==='sel'){ if(e.r) promFail('a range such as [5m] is a list of samples, not one value: wrap it in a function, for example rate(…)'); return pick(e,now-(e.off||0)*1000); }
    if(e.k==='agg'){ const v=run(e.e); if(typeof v==='number') promFail(`expected type instant vector in aggregation expression, got scalar`); if(e.q){ const k=run(e.q); return v.slice().sort((a,b)=>e.f==='topk'?b.v-a.v:a.v-b.v).slice(0,k); }
      const G=new Map(); v.forEach(x=>{ const l=bare(x.l), r={}; if(e.mode==='by') e.L.forEach(k=>{ if(l[k]!==undefined) r[k]=l[k]; }); else if(e.mode==='without') Object.keys(l).forEach(k=>{ if(!e.L.includes(k)) r[k]=l[k]; }); const k=labelStr(r); if(!G.has(k)) G.set(k,{l:r,V:[]}); G.get(k).V.push(x.v); }); return [...G.values()].map(g=>({l:g.l,v:AGG[e.f](g.V)})); }
    if(e.k==='call') return call(e);
    const a=run(e.a), b=run(e.b), sa=typeof a==='number', sb=typeof b==='number', set=/^(and|or|unless)$/.test(e.o), cmp=/[=<>]/.test(e.o);
    if(set){ if(sa||sb) promFail(`set operator "${e.o}" not allowed in binary scalar expression`); const B=new Set(b.map(x=>keyOf(x.l,e))), A=new Set(a.map(x=>keyOf(x.l,e))); return e.o==='and'?a.filter(x=>B.has(keyOf(x.l,e))):e.o==='unless'?a.filter(x=>!B.has(keyOf(x.l,e))):[...a,...b.filter(x=>!A.has(keyOf(x.l,e)))]; }
    const f=F[e.o]; if(sa&&sb){ if(cmp&&!e.bool) promFail('comparisons between scalars must use BOOL modifier'); return +f(a,b); }
    const out=(x,y,keep)=>cmp?(e.bool?{l:bare(keep.l),v:+f(x,y)}:f(x,y)?{l:keep.l,v:keep.v}:null):{l:bare(keep.l),v:f(x,y)};
    if(sb) return a.map(x=>out(x.v,b,x)).filter(Boolean); if(sa) return b.map(x=>out(a,x.v,x)).filter(Boolean);
    const B=new Map(); b.forEach(x=>{ const k=keyOf(x.l,e); if(B.has(k)) promFail('found duplicate series for the match group on the right hand-side of the operation;many-to-many matching not allowed: matching labels must be unique on one side'); B.set(k,x.v); });
    return a.map(x=>{ const k=keyOf(x.l,e); return B.has(k)?out(x.v,B.get(k),x):null; }).filter(Boolean);
  }
  function call(e){
    if(e.f==='time') return now/1000; if(Object.hasOwn(RANGE_FN,e.f)){
      const s=e.A[0], end=now-(s.off||0)*1000, step=Math.max(SCRAPE,s.r*1000/120), S=new Map(), first=((d.prom||{}).log||[])[0]; if(!first) return []; const extra=e.A[1]?run(e.A[1]):0;
      const t1=Math.floor(end/step)*step; for(let t=t1-Math.ceil(s.r*1000/step)*step;t<=t1;t+=step) if(t>end-s.r*1000) pick(s,t).forEach(x=>{ const k=labelStr(x.l)+x.l.__name__; if(!S.has(k)) S.set(k,{l:x.l,P:[]}); S.get(k).P.push([t/1000,x.v]); });
      return [...S.values()].map(x=>({l:e.f==='last_over_time'?x.l:bare(x.l),v:RANGE_FN[e.f](x.P,s.r,end/1000,extra)})).filter(x=>x.v!==null); }
    const v=run(e.A[0]); if(e.f==='vector') return [{l:{},v:typeof v==='number'?v:NaN}]; if(e.f==='scalar') return typeof v!=='number'&&v.length===1?v[0].v:NaN; if(typeof v==='number') promFail(`parse error: expected type instant vector in call to function "${e.f}", got scalar`);
    if(e.f==='absent') return v.length?[]:[{l:e.A[0].k==='sel'?Object.fromEntries(e.A[0].M.filter(m=>m[1]==='=').map(m=>[m[0],m[2]])):{},v:1}]; if(/^sort/.test(e.f)) return v.slice().sort((a,b)=>e.f==='sort'?a.v-b.v:b.v-a.v);
    const n=e.A[1]?run(e.A[1]):undefined; return v.map(x=>({l:bare(x.l),v:VALUE_FN[e.f](x.v,n)}));
  }
  return run(tree);
}
