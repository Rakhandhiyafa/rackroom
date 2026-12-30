/* ============================================================================
   rackroom — shell layer
   Everything between "the player pressed Enter" and a single Linux command:
   quoting, variables, $(…), loops, pipes, && || ;, redirects, globs, "did you
   mean", plus the text
   filters (grep, awk, sed, sort …) that make pipelines worth typing.
   Loaded after app.js; shares its global scope.
============================================================================ */
"use strict";

/* ------------------------------- lexer/parser ---------------------------- */
/* A word keeps its parts, because expansion happens when the command runs, not when it is read:
   p = [[mode,text]…]  mode 0 bare (splits and globs), 1 literal, 2 inside double quotes. */
const RESERVED=['for','while','until','if','then','elif','else','fi','do','done','in','{','}','!'];
/* index just after the $(…), ${…} or `…` that starts at i, or -1 when it never closes */
function skipSub(s,i){
  if(s[i]==='`'){ for(let j=i+1;j<s.length;j++){ if(s[j]==='\\') j++; else if(s[j]==='`') return j+1; } return -1; }
  const open=s[i+1], close=open==='('?')':'}'; let depth=0;
  for(let j=i+1;j<s.length;j++){ const c=s[j];
    if(c==='\\'){ j++; continue; }
    if(c==="'"&&open==='('){ j=s.indexOf("'",j+1); if(j<0) return -1; continue; }
    if(c==='"'){ j=endQuote(s,j+1); if(j<0) return -1; continue; }
    if(c===open) depth++; else if(c===close&&!--depth) return j+1; }
  return -1;
}
/* the closing double quote, looking past escapes and nested substitutions */
function endQuote(s,j){
  for(;j<s.length;j++){ if(s[j]==='\\'){ j++; continue; } if(s[j]==='"') return j; if(s[j]==='`'||(s[j]==='$'&&/[({]/.test(s[j+1]||''))){ j=skipSub(s,j)-1; if(j<0) return -1; } }
  return -1;
}
function lex(line){
  const toks=[], here=[]; let cur=null;
  const add=(mode,s)=>{ cur=cur||{t:'w',v:'',q:false,p:[]}; cur.v+=s; if(mode) cur.q=true; const l=cur.p[cur.p.length-1]; if(l&&l[0]===mode) l[1]+=s; else cur.p.push([mode,s]); };
  const push=()=>{ if(cur){ const h=here.find(x=>!x.word); if(h&&toks[toks.length-1]===h.tok) h.word=cur; toks.push(cur); } cur=null; };
  for(let i=0;i<line.length;i++){
    const ch=line[i];
    if(ch==="'"||ch==='"'){
      const j=ch==="'"?line.indexOf(ch,i+1):endQuote(line,i+1);
      if(j<0) return { err:`bash: unexpected EOF while looking for matching \`${ch}'` };
      add(ch==="'"?1:2,line.slice(i+1,j)); i=j; continue;
    }
    if(ch==='\\'){ if(line[i+1]==='\n'){ i++; continue; } if(i+1<line.length){ add(1,line[++i]); continue; } }
    if(ch==='`'||(ch==='$'&&/[({]/.test(line[i+1]||''))){
      const j=skipSub(line,i); if(j<0) return { err:`bash: unexpected EOF while looking for matching \`${ch==='`'?'`':line[i+1]==='('?')':'}'}'` };
      add(0,line.slice(i,j)); i=j-1; continue;
    }
    if(ch==='\n'){ push(); toks.push({t:'op',v:'newline',nl:true});
      while(here.length){                                              // bodies of here-documents start on the next line
        const h=here.shift(), L=[]; let done=false;
        while(i<line.length&&!done){ const e=line.indexOf('\n',i+1), to=e<0?line.length:e; let l=line.slice(i+1,to); if(h.tok.v==='<<-') l=l.replace(/^\t+/,''); i=to; if(l===h.word.v) done=true; else L.push(l); if(e<0&&!done) return { more:true }; }
        if(!done) return { more:true }; h.tok.body=L.length?L.join('\n')+'\n':''; h.tok.raw=h.word.q; if(!here.length&&i<line.length) i--; }
      continue; }
    if(/\s/.test(ch)){ push(); continue; }
    if(ch==='#'&&!cur){ while(i+1<line.length&&line[i+1]!=='\n') i++; continue; }
    const rest=line.slice(i);
    const rd=(!cur?/^(2>&1|1?>&2|&>|2>>|2>|1>|>>|>|<<<|<<-|<<|<)/:/^(&>|>>|>|<<<|<<-|<<|<)/).exec(rest);
    if(rd){ push(); const tok={t:'op',v:rd[1]==='1>'?'>':rd[1]==='1>&2'?'>&2':rd[1]}; toks.push(tok); if(/^<<-?$/.test(tok.v)) here.push({tok}); i+=rd[1].length-1; continue; }
    const two=rest.slice(0,2);
    if(two==='&&'||two==='||'){ push(); toks.push({t:'op',v:two}); i++; continue; }
    if(ch==='('||ch===')'){
      if(ch==='('&&cur) return { err:'bash: arrays and functions are not simulated here' };
      push(); const l=toks[toks.length-1]; if(ch==='('&&l&&/^[<>]$/.test(l.v)&&l.t==='op') return { err:`bash: ${l.v}( ) is not simulated here; put the output in a file first` }; toks.push({t:'op',v:ch}); continue; }
    if(ch==='|'||ch===';'||ch==='&'){ push(); toks.push({t:'op',v:ch}); continue; }
    add(0,ch);
  }
  push();
  if(here.some(h=>h.word)) return { more:true };
  return { toks };
}
/* → { list:[ {op, stages:[ {words, redir, merge} | {kind:'for'|'while'|'if'|'group'|'sub', …} ]} ] },  { err },  or { more:true }
   when the player still has to type the rest (a loop without "done", a here-document) */
function parseShell(line){
  const lx=lex(line); if(lx.err||lx.more) return lx;
  const T=lx.toks; let i=0;
  const bad=v=>{ throw { err:`bash: syntax error near unexpected token \`${v}'` }; };
  const kw=()=>T[i]&&T[i].t==='w'&&!T[i].q?T[i].v:null, nls=()=>{ while(T[i]&&T[i].nl) i++; }, isEnd=k=>k.t==='op'&&['|','&&','||',';','&','newline','(',')'].includes(k.v);
  const need=(w,sep)=>{ if(sep&&T[i]&&T[i].v===';'&&T[i].t==='op') i++; nls(); if(!T[i]) throw { more:true }; if(kw()!==w) bad(T[i].v); i++; };
  const redirs=c=>{ while(T[i]&&T[i].t==='op'&&!isEnd(T[i])){ const k=T[i++]; if(k.v==='2>&1'){ c.merge=true; continue; } if(k.v==='>&2'){ c.toErr=true; continue; } const nx=T[i]; if(!nx||nx.t!=='w') bad(nx?nx.v:'newline'); c.redir.push({op:k.v,word:nx,body:k.body,raw:k.raw}); i++; } return c; };
  const body=stop=>{ const L=list(stop); if(!L.length) bad(T[i].v); return L; };
  function command(){
    const c={words:[],redir:[]}, w=kw();
    if(w==='!'){ i++; const x=command(); x.neg=!x.neg; return x; }
    if(w==='for'){ i++; if(!T[i]) throw { more:true }; c.kind='for'; c.name=T[i].v; if(c.name==='(') throw { err:"bash: C-style loops are not simulated here; use  for i in $(seq 1 5)" }; if(!/^[A-Za-z_]\w*$/.test(c.name)) throw { err:`bash: \`${c.name}': not a valid identifier` }; i++; nls();
      if(kw()==='in'){ i++; while(T[i]&&T[i].t==='w') c.words.push(T[i++]); if(!T[i]) throw { more:true }; if(T[i].v!==';'&&!T[i].nl) bad(T[i].v); } need('do',true); c.body=body(['done']); i++; return tail(c); }
    if(w==='while'||w==='until'){ i++; c.kind='while'; c.until=w==='until'; c.cond=body(['do']); i++; c.body=body(['done']); i++; return tail(c); }
    if(w==='if'){ i++; c.kind='if'; c.arms=[]; let a={cond:body(['then'])}; i++; for(;;){ a.body=body(['elif','else','fi']); c.arms.push(a); const x=kw(); i++; if(x==='fi') return tail(c); if(x==='elif'){ a={cond:body(['then'])}; i++; continue; } c.other=body(['fi']); i++; return tail(c); } }
    if(T[i]&&T[i].t==='op'&&T[i].v==='('){ i++; c.kind='sub'; c.body=list([')']); if(!c.body.length) bad(')'); i++; return tail(c); }
    if(w==='case'||w==='function') throw { err:`bash: ${w} is not simulated here; use if … then … fi` };
    if(w==='{'){ i++; c.kind='group'; c.body=body(['}']); i++; return tail(c); }
    if(w&&RESERVED.includes(w)&&w!=='in') bad(w);
    for(;T[i]&&!isEnd(T[i]);){ if(T[i].t==='w') c.words.push(T[i++]); else redirs(c); }
    if(!c.words.length&&!c.redir.length) bad(T[i]?T[i].v:'newline'); return c;
  }
  function tail(c){ redirs(c); if(T[i]&&T[i].t==='w'&&!RESERVED.includes(kw())) bad(T[i].v); return c; }
  function list(stop){
    const L=[]; let op='';
    for(;;){
      nls(); if(!T[i]){ if(op==='&&'||op==='||') bad('newline'); if(stop.length) throw { more:true }; return L; }
      if(stop.includes(kw())||(T[i].t==='op'&&stop.includes(T[i].v))) return L;
      const stages=[command()]; while(T[i]&&T[i].t==='op'&&T[i].v==='|'){ i++; nls(); stages.push(command()); }
      L.push({op,stages}); const k=T[i]; if(!k) { op=''; continue; } if(k.t==='w'){ if(stop.includes(kw())) return L; bad(k.v); } if(k.v==='('||k.v===')'){ if(stop.includes(k.v)) return L; bad(k.v); } i++; op=k.v==='&&'||k.v==='||'?k.v:';';
      if(T[i]&&T[i].t==='op'&&T[i].v===';') bad(k.v===';'?';;':';');
    }
  }
  try{ return { list:list([]) }; }catch(e){ if(e.err||e.more) return e; throw e; }
}

/* ------------------------------- expansion ------------------------------- */
/* shell variables live on the device as rows [name,value,exported], so no name can touch an object prototype */
const VARNAME=/^[A-Za-z_]\w*$/;
const shellBase=d=>({ HOME:'/home/'+d.user, USER:d.user, LOGNAME:d.user, SHELL:'/bin/bash', PATH:'/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', LANG:'C.UTF-8', TERM:'xterm-256color', PWD:d.cwd, HOSTNAME:d.hostname });
const varRow=k=>(D().vars||[]).find(r=>r[0]===k);
function getVar(k){ const r=varRow(k), B=shellBase(D()); return k==='RANDOM'?String(Math.floor(Math.random()*32768)):r?r[1]:Object.hasOwn(B,k)?B[k]:undefined; }
function setVar(k,v,exported){ const d=D(), r=varRow(k); d.vars=d.vars||[]; if(r){ r[1]=v; if(exported) r[2]=1; } else d.vars.push([k,v,exported||Object.hasOwn(shellBase(d),k)?1:0]); }
const envRows=()=>{ const d=D(), M=new Map(Object.entries(shellBase(d)).filter(([k])=>k!=='HOSTNAME')); (d.vars||[]).forEach(([k,v,x])=>{ if(x) M.set(k,v); }); return [...M]; };
/* $((…)): integers, + - * / % ** comparisons and parentheses. Never handed to the JavaScript engine. */
function arith(src){
  const T=src.match(/\d+|[A-Za-z_]\w*|\*\*|[<>=!]=|&&|\|\||[-+*/%()<>!]|\S/g)||[]; let p=0;
  const fail=m=>{ throw { sh:`bash: ${src.trim()}: ${m}` }; }, num=v=>{ const n=parseInt(v,10); return isNaN(n)?0:n; };
  const prim=()=>{ const t=T[p++]; if(t===undefined) fail('syntax error: operand expected (error token is "")'); if(t==='('){ const v=lv(0); if(T[p++]!==')') fail('missing `)\''); return v; } if(t==='-') return -prim(); if(t==='+') return prim(); if(t==='!') return prim()?0:1; if(/^\d/.test(t)) return num(t); if(VARNAME.test(t)) return num(getVar(t)); return fail(`syntax error: operand expected (error token is "${T.slice(p-1).join('')}")`); };
  const pow=()=>{ const a=prim(); if(T[p]==='**'){ p++; return a**pow(); } return a; };
  const OPS=[['||'],['&&'],['==','!='],['<','>','<=','>='],['+','-'],['*','/','%']], F={'||':(a,b)=>+!!(a||b),'&&':(a,b)=>+!!(a&&b),'==':(a,b)=>+(a===b),'!=':(a,b)=>+(a!==b),'<':(a,b)=>+(a<b),'>':(a,b)=>+(a>b),'<=':(a,b)=>+(a<=b),'>=':(a,b)=>+(a>=b),'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>Math.trunc(a/b),'%':(a,b)=>a%b};
  const lv=n=>{ if(n>=OPS.length) return pow(); let a=lv(n+1); while(OPS[n].includes(T[p])){ const o=T[p++], b=lv(n+1); if((o==='/'||o==='%')&&!b) fail('division by 0 (error token is "0")'); a=F[o](a,b); } return a; };
  const v=lv(0); if(p<T.length) fail(`syntax error in expression (error token is "${T.slice(p).join('')}")`); return String(v);
}
function expandParam(b){
  const m=/^(#?)([A-Za-z_]\w*|[?$#0-9@*!])(.*)$/s.exec(b), badSub=()=>{ throw { sh:`bash: \${${b}}: bad substitution` }; }; if(!m) return badSub();
  const v=special(m[2]), rest=m[3], s=v===undefined?'':v; if(m[1]) return rest?badSub():String(s.length); if(!rest) return s; let q;
  const sub=x=>segments(x,false).map(k=>k[0]).join('');
  if((q=/^:?([-=+?])(.*)$/s.exec(rest))){ const unset=rest[0]===':'?!s:v===undefined; if(q[1]==='+') return unset?'':sub(q[2]); if(!unset) return s; if(q[1]==='?') throw { sh:`bash: ${m[2]}: ${sub(q[2])||'parameter null or not set'}` }; const w=sub(q[2]); if(q[1]==='=') setVar(m[2],w); return w; }
  if((q=/^(%%?|##?)(.*)$/s.exec(rest))){ const re=globRe(sub(q[2])), L=q[1].length===2, end=q[1][0]==='%'; const at=[...Array(s.length+1).keys()]; if(end!==L) at.reverse(); for(const k of at) if(re.test(end?s.slice(k):s.slice(0,k))) return end?s.slice(0,k):s.slice(k); return s; }
  if((q=/^\/(\/?)((?:\\.|[^/\\])+)(?:\/(.*))?$/s.exec(rest))){ const re=new RegExp(globRe(sub(q[2])).source.slice(1,-1),q[1]?'g':''), to=sub(q[3]||''); return s.replace(re,()=>to); }
  if((q=/^:\s*(-?\d+)(?::(\d+))?$/.exec(rest))) return s.slice(+q[1],q[2]===undefined?undefined:(+q[1]<0?s.length+ +q[1]:+q[1])+ +q[2]);
  return badSub();
}
const special=k=>k==='?'?String(world.lastStatus||0):k==='$'?'1803':k==='#'?'0':k==='0'?'-bash':/^[\d@*!]$/.test(k)?'':getVar(k);
/* text with $ and ` in it → [[string, cameFromAnExpansion]…] */
function segments(s,quoted){
  const R=[]; let lit=''; const put=v=>{ if(lit) R.push([lit,false]); lit=''; R.push([v,true]); };
  for(let i=0;i<s.length;i++){ const c=s[i], n=s[i+1]||'';
    if(quoted&&c==='\\'&&/[$`"\\\n]/.test(n)){ if(n!=='\n') lit+=n; i++; continue; }
    if(c==='`'){ const j=skipSub(s,i); if(j<0){ lit+=c; continue; } put(captureRun(s.slice(i+1,j-1).replace(/\\([`$\\])/g,'$1'))); i=j-1; continue; }
    if(c!=='$'){ lit+=c; continue; }
    if(n==='('||n==='{'){ const j=skipSub(s,i); if(j<0){ lit+=c; continue; } const b=s.slice(i+2,j-1); put(n==='{'?expandParam(b):b[0]==='('&&b.endsWith(')')?arith(segments(b.slice(1,-1),true).map(x=>x[0]).join('')):captureRun(b)); i=j-1; continue; }
    const m=/^\$([A-Za-z_]\w*|[?$#0-9@*!])/.exec(s.slice(i)); if(!m){ lit+=c; continue; } const v=special(m[1]); put(v===undefined?'':v); i+=m[0].length-1; }
  if(lit) R.push([lit,false]); return R;
}
function braces(s){
  const g=/\{([^{}]*,[^{}]*|-?\d+\.\.-?\d+|[a-z]\.\.[a-z])\}/g; let h; do h=g.exec(s); while(h&&s[h.index-1]==='$'); if(!h) return [s]; const m=[s,s.slice(0,h.index),h[1],s.slice(h.index+h[0].length)]; let L; const r=m[2].split('..');
  if(m[2].includes(',')) L=m[2].split(','); else { const num=/\d/.test(r[0]), a=num?+r[0]:r[0].charCodeAt(0), z=num?+r[1]:r[1].charCodeAt(0), w=num&&/^0\d/.test(r[0])?r[0].length:0; L=Array.from({length:Math.min(500,Math.abs(z-a)+1)},(_,i)=>{ const v=a<=z?a+i:a-i; return num?String(v).padStart(w,'0'):String.fromCharCode(v); }); }
  return L.flatMap(x=>braces(m[1]+x+m[3]));
}
/* one parsed word → the arguments it becomes */
function expandWord(w,whole){
  if(!whole&&w.p.length===1&&!w.p[0][0]){ const B=braces(w.p[0][1]); if(B.length>1) return B.flatMap(b=>expandWord({v:b,q:false,p:[[0,b]]})); }
  const out=[]; let cur=null; const add=(s,g)=>{ cur=cur||[]; for(const c of s) cur.push([c,g&&/[*?[\]]/.test(c)]); };
  w.p.forEach(([mode,s],k)=>{
    if(mode===1) return add(s,false);
    if(mode===2){ add('',false); return segments(s,true).forEach(x=>add(x[0],false)); }
    if(!k) s=s.replace(/^~(?=\/|$)/,()=>'/home/'+D().user);
    segments(s,false).forEach(([t,x])=>{ if(!x||whole) return add(t,true); t.split(/(\s+)/).forEach(b=>{ if(!b) return; if(/^\s/.test(b)){ if(cur) out.push(cur); cur=null; } else add(b,true); }); }); });
  if(cur) out.push(cur); const text=f=>f.map(c=>c[0]).join('');
  if(whole) return [out.map(text).join('')];
  return out.flatMap(f=>f.some(c=>c[1])?globField(f):[text(f)]);
}
const globRe=p=>new RegExp('^'+p.replace(/[.+^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*').replace(/\?/g,'.')+'$');
/* file names that match, or the pattern itself when nothing does */
function globField(f){
  const text=f.map(c=>c[0]).join(''), S=[[]]; f.forEach(c=>{ if(c[0]==='/') S.push([]); else S[S.length-1].push(c); });
  let hits=[text[0]==='/'?'/':'']; if(text[0]==='/') S.shift();
  const re=p=>{ let s='', i=0; while(i<p.length){ const [c,g]=p[i]; if(g&&c==='['){ const j=p.findIndex((x,k)=>k>i+1&&x[0]===']'); if(j>0){ s+='['+p.slice(i+1,j).map(x=>x[0]).join('').replace(/^!/,'^').replace(/\\/g,'\\\\')+']'; i=j+1; continue; } } s+=g&&c==='*'?'.*':g&&c==='?'?'.':c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); i++; } try{ return new RegExp('^'+s+'$'); }catch(e){ return /^$/; } };
  S.forEach((p,k)=>{ const lit=p.map(c=>c[0]).join(''), last=k===S.length-1;
    if(!p.some(c=>c[1])){ hits=hits.map(h=>h+lit+(last?'':'/')).filter(h=>last?!lit||!!fsGet(resolvePath(h)):(fsGet(resolvePath(h||'.'))||{}).t==='d'); return; }
    const r=re(p); hits=hits.flatMap(h=>childrenOf(resolvePath(h||'.')).filter(x=>r.test(x)&&(lit[0]==='.'||x[0]!=='.')).map(x=>h+x)).filter(h=>last||(fsGet(resolvePath(h))||{}).t==='d').map(h=>last?h:h+'/'); });
  return hits.length?hits:[text];
}

/* -------------------------------- execution ------------------------------ */
const LINE_BUDGET=600;                                  // commands one line may run, so "while true" ends
function execLinux(raw){
  const line=raw.trim(); if(!line) return;
  world.lastLine=line;
  const p=parseShell(line);
  if(p.err){ printLine(p.err,'err'); world.status=2; return; }
  if(p.more){ askMore(raw); return; }
  world.budget=LINE_BUDGET;
  try{ runList(p.list); }catch(e){ if(e.stop) printLine(`(stopped: one line may run ${LINE_BUDGET} commands here)`,'warn'); else if(e.sh) printLine(e.sh,'err'); else if(!e.loop) throw e; }
}
/* bash's "> " prompt: the line is not complete yet */
function askMore(raw){
  world.ask={ prompt:'> ', raw:true, cb:next=>{ if(next===null) return; const c=world.cmds[world.cmds.length-1]; if(c) c.cmd+='\n'+next; execLinux(raw+'\n'+next); } }; refreshPrompt();
}
function runList(list){
  for(const item of list){
    if(item.op==='&&'&&world.status) continue;
    if(item.op==='||'&&!world.status) continue;
    runPipeline(item.stages);
  }
}
/* runs a command line and returns what it printed, for $(…) */
function captureRun(src){
  const keep={}; ['capture','stdin','inh','sink','hushErr','mergeErr','elevated','asUser'].forEach(k=>{ keep[k]=world[k]; }); const buf=[], d=D(), cwd=d.cwd, vars=JSON.stringify(d.vars||[]);
  world.capture=null; world.sink=buf; world.inh=null; world.hushErr=false; world.mergeErr=false;
  try{ const p=parseShell(src); if(p.err||p.more) throw { sh:p.err||'bash: unexpected end of file' }; runList(p.list); world.lastStatus=world.status; }
  finally { Object.assign(world,keep); if(d.cwd!==cwd){ d.cwd=cwd; refreshPrompt(); } d.vars=JSON.parse(vars); }
  return buf.join('\n').replace(/\n+$/,'');
}
function runCompound(s){
  const each=body=>{ try{ runList(body); }catch(e){ if(!e.loop) throw e; return e.loop; } };
  if(s.kind==='group') return runList(s.body);
  if(s.kind==='sub'){ const d=D(), cwd=d.cwd, v=JSON.stringify(d.vars||[]); try{ return runList(s.body); } finally { if(d.cwd!==cwd){ d.cwd=cwd; refreshPrompt(); } d.vars=JSON.parse(v); } }
  if(s.kind==='if'){ for(const a of s.arms){ runList(a.cond); if(!world.status) return runList(a.body); } world.status=0; if(s.other) runList(s.other); return; }
  if(s.kind==='for'){ for(const v of s.words.flatMap(w=>expandWord(w))){ setVar(s.name,v); if(each(s.body)==='break') break; } return; }
  for(;;){ if(--world.budget<0) throw { stop:true }; runList(s.cond); if(!!world.status!==s.until){ world.status=0; return; } if(each(s.body)==='break') return; }
}
/* NAME=value words in front of a command; alone they set shell variables */
function takeAssignments(words){
  let n=0; const A=[]; for(;n<words.length;n++){ const w=words[n], m=!w.p[0][0]&&/^([A-Za-z_]\w*)(\+?)=/.exec(w.p[0][1]); if(!m) break; const v=expandWord({v:'',q:w.q,p:[[0,w.p[0][1].slice(m[0].length)],...w.p.slice(1)]},true)[0]; A.push([m[1],m[2]?(getVar(m[1])||'')+v:v]); }
  return { A, rest:words.slice(n) };
}
function runWords(words,aliased){
  const { A, rest }=takeAssignments(words); if(!rest.length){ A.forEach(([k,v])=>setVar(k,v)); return; }
  const al=!aliased&&!rest[0].q&&(D().aliases||[]).find(r=>r[0]===rest[0].v);
  if(al){ const p=lex(al[1]); return runWords([...(p.toks||[]).filter(k=>k.t==='w'),...rest.slice(1)],true); }
  const args=rest.flatMap(w=>expandWord(w)); if(!args.length) return;
  const d=D(), was=A.length?JSON.stringify(d.vars||[]):null; A.forEach(([k,v])=>setVar(k,v,true));
  try{ execSimple(args); } finally { if(was) d.vars=JSON.parse(was); }
}
function runPipeline(stages){
  if(--world.budget<0) throw { stop:true };
  const top=!world.depth, outer=world.sink||null, oh=!!world.hushErr&&!top, om=!!world.mergeErr&&!top, inh=top?null:world.inh, held=top?null:world.capture;
  world.depth=(world.depth||0)+1; world.hold++; world.lastStatus=world.status||0;
  if(top){ world.shown=[]; world.reads=new Set(); world.sink=null; world.inh=null; }
  let input=null;
  try{
    stages.forEach((s,i)=>{
      const last=i===stages.length-1;
      world.capture=null; world.hushErr=oh; world.mergeErr=om; world.status=0;
      const R=s.redir.map(r=>({op:r.op,path:/^<<-?$/.test(r.op)?'':expandWord(r.word,true)[0],r}));
      const to=R.find(r=>['>','>>','&>'].includes(r.op)), from=R.find(r=>r.op[0]==='<');
      const sink=(!last||to)?[]:top?null:outer, done=got=>{ world.capture=null; world.hushErr=oh; world.mergeErr=om; world.stdin=null; input=got; };
      let feed=input||inh;
      if(from){
        if(from.op==='<<<') feed=toLines(from.path); else if(from.op!=='<') feed=toLines(from.r.raw?from.r.body:segments(from.r.body,true).map(x=>x[0]).join('')); else {
        const n=fsGet(resolvePath(from.path));
        if(!n||n.t!=='f'){ if(resolvePath(from.path)!=='/dev/null'){ printLine(`bash: ${from.path}: No such file or directory`,'err'); return done([]); } feed=[]; }
        else { world.elevated=false; world.asUser=null; if(!canRead(resolvePath(from.path),n)){ printLine(`bash: ${from.path}: Permission denied`,'err'); return done([]); }
        world.reads.add(resolvePath(from.path)); feed=toLines(n.c); } }
      }
      world.hushErr=oh||R.some(r=>['2>','2>>','&>'].includes(r.op)); world.mergeErr=om||!!s.merge; world.stdin=feed;
      if(s.kind){ const k=[world.sink,world.inh]; world.sink=s.toErr?null:sink; world.inh=feed; try{ runCompound(s); } finally { [world.sink,world.inh]=k; } }
      else { const c=s.toErr?null:sink, w=world.sink; world.capture=null; world.sink=c; try{ world.capture=c; runWords(s.words); } finally { world.sink=w; } }
      if(s.neg) world.status=world.status?0:1;
      const st=world.status; done(sink===outer?null:sink||[]);
      if(to){ input=[]; redirectTo(to.path,sink||[],to.op==='>>'); if(st) world.status=st; }
    });
  } finally { world.capture=held; world.hushErr=oh; world.mergeErr=om; world.stdin=null; world.sink=outer; world.hold--; world.depth--; }
  if(!top) return;
  const shown=world.shown.join('\n');
  if(/(^|\n)\s*3[23]G\b.*reporting|reporting\/debug\.log/.test(shown)) world.events.sawhog=true;
  world.checkPending=true;
  world.reads.forEach(p=>markViewed(p,shown));
  if(M().evidence) M().evidence(shown,world.lastLine,world.reads);
  world.checkPending=false; check();
}
function redirectTo(file,lines,append){
  const path=resolvePath(file);
  if(path==='/dev/null') return;
  if(needsRoot(path)){
    printLine(`bash: ${file}: Permission denied`,'err');
    if(/^\s*sudo\b/.test(world.lastLine)||world.lastLine.includes('sudo ')) printLine('(sudo elevates the command, not the redirect. Try:  … | sudo tee '+file+')','sys');
    return;
  }
  const text=lines.length?lines.join('\n')+'\n':'';
  writeOrFail(path,file,append?((fsGet(path)||{}).c||'')+text:text,'bash');
}
/* a file write that honours missing parent directories */
function writeOrFail(path,shownName,text,who){
  const parent=fsGet(path.replace(/\/[^/]+$/,'')||'/'), node=fsGet(path);
  if(node&&node.t==='d'){ printLine(`${who}: ${shownName}: Is a directory`,'err'); return false; }
  if(!parent||parent.t!=='d'){ printLine(`${who}: ${shownName}: No such file or directory`,'err'); return false; }
  putFile(path,text); return true;
}

/* ------------------------------- did you mean ---------------------------- */
function editDistance(a,b){
  const m=[]; for(let i=0;i<=a.length;i++){ m[i]=[i]; for(let j=1;j<=b.length;j++) m[i][j]=i?0:j; }
  for(let i=1;i<=a.length;i++) for(let j=1;j<=b.length;j++){
    const c=a[i-1]===b[j-1]?0:1;
    m[i][j]=Math.min(m[i-1][j]+1,m[i][j-1]+1,m[i-1][j-1]+c);
    if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]) m[i][j]=Math.min(m[i][j],m[i-2][j-2]+1);
  }
  return m[a.length][b.length];
}
function closest(word,pool){
  let best=null, score=word.length<=3?1:2;
  for(const c of pool){ const s=editDistance(word,c); if(s&&s<=score&&(best===null||s<score)){ best=c; score=s; } }
  return best;
}
function didYouMean(word,pool,prefix){
  const c=closest(word,pool);
  if(c) printLine(`did you mean:  ${prefix||''}${c} ?`,'sys');
  return !!c;
}

/* ------------------------------ text filters ----------------------------- */
const toLines=c=>{ const L=String(c).split('\n'); if(L[L.length-1]==='') L.pop(); return L; };
/* Collect input from files (recording them as evidence sources) or from the pipe. */
function readInputs(files,who,style){
  if(!files.length||(files.length===1&&files[0]==='-')){
    if(world.stdin) return [{name:'(standard input)',lines:world.stdin}];
    printLine(`${who}: missing file operand`,'err'); return null;
  }
  const res=[];
  for(const f of files){
    const path=resolvePath(f), n=fsGet(path);
    if(!n){ printLine(style==='open'?`${who}: cannot open '${f}' for reading: No such file or directory`:`${who}: ${f}: No such file or directory`,'err'); continue; }
    if(n.t!=='d'&&!canRead(path,n)){ printLine(style==='open'?`${who}: cannot open '${f}' for reading: Permission denied`:`${who}: ${f}: Permission denied`,'err'); continue; }
    if(n.t==='d'){ printLine(style==='open'?`${who}: error reading '${f}': Is a directory`:`${who}: ${f}: Is a directory`,'err'); continue; }
    world.reads.add(path); res.push({name:f,path,lines:toLines(n.c)});
  }
  return res.length?res:null;
}
const emitLine=l=>world.capture?printLine(l):printHTML(hiIP(l));

function cmdCat(a){
  const num=a.includes('-n'); const src=readInputs(a.filter(x=>!x.startsWith('-')||x==='-'),'cat'); if(!src) return;
  let k=0; src.forEach(s=>s.lines.forEach(l=>emitLine(num?`${String(++k).padStart(6)}  ${l}`:l)));
}
function cmdHeadTail(a,which){
  let n=10; const files=[];
  for(let i=0;i<a.length;i++){ const t=a[i];
    if(t==='-n'){ n=Math.abs(+a[++i])||10; continue; }
    const m=/^-n?(\d+)$/.exec(t); if(m){ n=+m[1]; continue; }
    if(t==='-f'||t==='-F'){ printLine('(follow mode is not simulated; showing the current tail)','sys'); continue; }
    if(t.startsWith('-')&&t!=='-') continue; files.push(t); }
  const src=readInputs(files,which,'open'); if(!src) return;
  src.forEach(s=>{ if(src.length>1) printLine(`==> ${s.name} <==`); (which==='head'?s.lines.slice(0,n):s.lines.slice(-n)).forEach(emitLine); });
}
/* basic regular expression → JS: in BRE  + ? | ( ) { }  are literal unless escaped */
function toRegex(pat,{ext,fixed,ci,word}){
  let src;
  if(fixed) src=pat.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  else if(ext) src=pat;
  else src=pat.replace(/\\([|(){}+?])|([|(){}+?])/g,(m,esc,bare)=>esc?esc:'\\'+bare);
  if(word) src=`\\b(?:${src})\\b`;
  try{ return new RegExp(src,ci?'gi':'g'); }catch(e){ return new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),ci?'gi':'g'); }
}
function paintMatch(line,re){
  let html='', at=0, m; re.lastIndex=0;
  while((m=re.exec(line))!==null){
    if(m[0]===''){ re.lastIndex++; continue; }
    html+=hiIP(line.slice(at,m.index))+`<span class="hit">${escapeHTML(m[0])}</span>`; at=m.index+m[0].length;
  }
  return html+hiIP(line.slice(at));
}
function cmdGrep(a){
  let pats=[], files=[], f='';
  for(let i=0;i<a.length;i++){ const t=a[i];
    if(t==='-e'){ pats.push(a[++i]); continue; }
    if(t==='--') continue;
    if(/^-[A-Za-z]+$/.test(t)){ f+=t.slice(1); continue; }
    if(t.startsWith('--')){ if(t==='--ignore-case') f+='i'; continue; }
    if(!pats.length&&!f.includes('\0')) { pats.push(t); f+='\0'; } else files.push(t); }
  const has=c=>f.includes(c);
  if(!pats.length||pats[0]===undefined){ printLine('Usage: grep [OPTION]... PATTERNS [FILE]...','err'); return; }
  if(has('r')||has('R')) files=(files.length?files:['.']).flatMap(p=>{ const n=fsGet(resolvePath(p)); if(!n||n.t!=='d') return [p]; const base=resolvePath(p).replace(/\/$/,''); return Object.keys(D().fs).filter(k=>k.startsWith(base+'/')&&D().fs[k].t==='f').sort().map(k=>p.replace(/\/$/,'')+k.slice(base.length)); });
  if(!files.length&&!world.stdin){ printLine('Usage: grep [OPTION]... PATTERNS [FILE]...','err'); return; }
  const src=readInputs(files,'grep'); if(!src){ world.status=2; return; }
  const re=toRegex(pats.join('|'),{ext:has('E')||has('P')||pats.length>1,fixed:has('F'),ci:has('i'),word:has('w')});
  const multi=(src.length>1||has('r')||has('R'))&&!has('h'); let any=false;
  src.forEach(s=>{
    const hits=[]; s.lines.forEach((l,i)=>{ re.lastIndex=0; if(re.test(l)!==has('v')) hits.push([l,i+1]); });
    if(hits.length) any=true;
    if(has('q')) return;
    if(has('l')){ if(hits.length) printLine(s.name); return; }
    if(has('c')){ printLine((multi?s.name+':':'')+hits.length); return; }
    hits.forEach(([l,n])=>{
      const pre=(multi?s.name+':':'')+(has('n')?n+':':'');
      if(has('o')&&!has('v')){ (l.match(re)||[]).filter(Boolean).forEach(x=>emitLine(pre+x)); return; }
      if(world.capture) printLine(pre+l); else printHTML(escapeHTML(pre)+(has('v')?hiIP(l):paintMatch(l,re)));
    });
  });
  world.status=any?0:1;
}
function cmdWc(a){
  const fl=a.filter(x=>/^-/.test(x)).join('').replace(/m/g,'c'), odd=/[^-lwc]/.exec(fl); if(odd){ printLine(`wc: invalid option -- '${odd[0]}'`,'err'); setStatus(1); return; }
  const src=readInputs(a.filter(x=>!/^-/.test(x)),'wc'); if(!src) return;
  src.forEach(s=>{
    const txt=s.lines.join('\n'), v={l:s.lines.length,w:(txt.match(/\S+/g)||[]).length,c:txt.length+(s.lines.length?1:0)};
    const show=['l','w','c'].filter(k=>!fl.replace(/-/g,'')||fl.includes(k)).map(k=>v[k]);
    printLine((show.length>1?show.map(n=>String(n).padStart(4)).join(' '):String(show[0]))+(s.path?' '+s.name:''));
  });
}
const humanVal=s=>{ const m=/^\s*(-?[\d.]+)\s*([KMGT]?)/i.exec(s); return m?+m[1]*({'':1,K:1e3,M:1e6,G:1e9,T:1e12}[m[2].toUpperCase()]):0; };
function cmdSort(a){
  const fl=a.filter(x=>/^-/.test(x)).join(''); const ki=a.findIndex(x=>/^-k/.test(x));
  let key=0; const files=[]; a.forEach((x,i)=>{ if(/^-k\d/.test(x)) key=parseInt(x.slice(2),10); else if(x==='-k') key=parseInt(a[i+1],10)||0; else if(!/^-/.test(x)&&!(ki>=0&&a[ki]==='-k'&&i===ki+1)) files.push(x); });
  const src=readInputs(files,'sort'); if(!src) return;
  let L=src.flatMap(s=>s.lines); const fld=l=>key?(l.trim().split(/\s+/)[key-1]||''):l;
  L=L.map((l,i)=>[l,i]).sort((x,y)=>{ const p=fld(x[0]),q=fld(y[0]); const c=fl.includes('h')?humanVal(p)-humanVal(q):fl.includes('n')?(parseFloat(p)||0)-(parseFloat(q)||0):p<q?-1:p>q?1:0; return c||(x[0]<y[0]?-1:x[0]>y[0]?1:0); }).map(x=>x[0]);
  if(fl.includes('r')) L.reverse();
  if(fl.includes('u')) L=[...new Set(L)];
  L.forEach(emitLine);
}
function cmdUniq(a){
  const fl=a.filter(x=>/^-/.test(x)).join(''), src=readInputs(a.filter(x=>!/^-/.test(x)),'uniq'); if(!src) return;
  const runs=[]; src.flatMap(s=>s.lines).forEach(l=>{ const p=runs[runs.length-1]; if(p&&p[0]===l) p[1]++; else runs.push([l,1]); });
  runs.filter(r=>!fl.includes('d')||r[1]>1).forEach(r=>emitLine(fl.includes('c')?`${String(r[1]).padStart(7)} ${r[0]}`:r[0]));
}
function cmdCut(a){
  let d='\t', f=null, c=null; const files=[];
  for(let i=0;i<a.length;i++){ const t=a[i]; if(t==='-d') d=a[++i]; else if(/^-d./.test(t)) d=t.slice(2); else if(t==='-f') f=a[++i]; else if(/^-f./.test(t)) f=t.slice(2); else if(t==='-c') c=a[++i]; else if(/^-c./.test(t)) c=t.slice(2); else files.push(t); }
  if(!f&&!c){ printLine('cut: you must specify a list of bytes, characters, or fields','err'); return; }
  const src=readInputs(files,'cut'); if(!src) return;
  const want=n=>(f||c).split(',').some(r=>{ const m=/^(\d*)(-?)(\d*)$/.exec(r); if(!m) return false; const lo=+m[1]||1, hi=m[2]?(+m[3]||1e9):lo; return n>=lo&&n<=hi; });
  src.flatMap(s=>s.lines).forEach(l=>{ const parts=c?[...l]:l.split(d); emitLine(!c&&parts.length===1?l:parts.filter((_,i)=>want(i+1)).join(c?'':d)); });
}
function cmdTr(a){
  if(!world.stdin){ printLine('tr: missing operand','err'); return; }
  const del=a[0]==='-d', sq=a[0]==='-s', s1=del||sq?a[1]:a[0], s2=a[1]||'';
  const exp=s=>(s||'').replace(/\\n/g,'\n').replace(/(.)-(.)/g,(m,x,y)=>{ let r=''; for(let i=x.charCodeAt(0);i<=y.charCodeAt(0);i++) r+=String.fromCharCode(i); return r; });
  const A=[...exp(s1)], B=[...exp(s2)]; let txt=world.stdin.join('\n');
  if(del) txt=[...txt].filter(c=>!A.includes(c)).join(''); else if(sq) txt=[...txt].filter((c,i,t)=>!(A.includes(c)&&t[i-1]===c)).join(''); else txt=[...txt].map(c=>{ const i=A.indexOf(c); return i<0?c:(B[Math.min(i,B.length-1)]||''); }).join('');
  txt.split('\n').forEach(emitLine);
}
/* awk: [condition] [{ print expr, expr }] — enough for logs and /etc/passwd */
function cmdAwk(a){
  let sep=null; const rest=[];
  for(let i=0;i<a.length;i++){ if(a[i]==='-F') sep=a[++i]; else if(/^-F./.test(a[i])) sep=a[i].slice(2); else rest.push(a[i]); }
  const prog=rest.shift();
  if(prog===undefined){ printLine("usage: awk [-F fs] 'program' [file ...]",'err'); return; }
  const m=/^\s*(\/(?:[^/\\]|\\.)*\/|[^{]*?)\s*(?:\{([^}]*)\})?\s*$/.exec(prog);
  const nope=()=>printLine("awk: only  [condition] { print … }  programs are simulated here, e.g.  awk -F: '$3 == 0 {print $1}' /etc/passwd",'err');
  if(!m||(m[2]!==undefined&&!/^\s*print\b/.test(m[2]))) return nope();
  const val=(e,F,nr,line)=>{ e=e.trim(); if(/^".*"$/.test(e)) return e.slice(1,-1).replace(/\\t/g,'\t'); if(e==='NR') return String(nr); if(e==='NF') return String(F.length); if(e==='$0') return line; if(e==='$NF') return F[F.length-1]||''; const k=/^\$(\d+)$/.exec(e); if(k) return F[+k[1]-1]||''; if(/^-?[\d.]+$/.test(e)) return e; return null; };
  const cond=(c,F,nr,line)=>c.split('&&').every(x=>{ x=x.trim(); if(!x) return true;
    let q=/^(!?)\/(.*)\/$/.exec(x); if(q) return new RegExp(q[2]).test(line)!==!!q[1];
    q=/^(\S+?)\s*(!?~)\s*\/(.*)\/$/.exec(x); if(q) return new RegExp(q[3]).test(val(q[1],F,nr,line)||'')===(q[2]==='~');
    q=/^(\$?\w+)\s*(==|!=|>=|<=|>|<)\s*(.+)$/.exec(x); if(!q) throw 0;
    const l=val(q[1],F,nr,line), r=val(q[3],F,nr,line); if(l===null||r===null) throw 0;
    const num=l!==''&&!isNaN(l)&&!isNaN(r), A=num?+l:l, B=num?+r:r;
    return q[2]==='=='?A===B:q[2]==='!='?A!==B:q[2]==='>'?A>B:q[2]==='<'?A<B:q[2]==='>='?A>=B:A<=B; });
  const src=readInputs(rest,'awk'); if(!src) return;
  const L=src.flatMap(s=>s.lines), outL=[];
  const split=l=>sep===null||sep===' '?l.trim().split(/\s+/):l.split(sep);
  try{
    const body=(m[2]||'print').trim().replace(/^print\s*/,'');
    const parts=body?body.match(/("[^"]*"|[^,"])+/g).map(p=>p.match(/"[^"]*"|\S+/g)||[]):[];
    const render=(l,nr)=>{ const F=split(l); return parts.length?parts.map(p=>p.map(e=>{ const v=val(e,F,nr,l); if(v===null) throw 0; return v; }).join('')).join(' '):l; };
    if(m[1].trim()==='END') outL.push(render(L[L.length-1]||'',L.length));
    else L.forEach((l,i)=>{ if(cond(m[1],split(l),i+1,l)) outL.push(render(l,i+1)); });
  }catch(e){ return nope(); }
  outL.forEach(emitLine);
}
/* one sed script → list of functions over all lines, or { err }. Commands: s y/n address, d, p, a, i, c; several with ; or newlines */
function sedParse(src,o){
  const F=[]; let i=0; const bad=m=>({err:`sed: -e expression #1, char ${Math.min(i+1,src.length)}: ${m}`});
  const upto=d=>{ let s=''; for(;i<src.length;i++){ if(src[i]==='\\'&&i+1<src.length){ s+=src[i+1]===d?d:src[i]+src[i+1]; i++; continue; } if(src[i]===d){ i++; return s; } s+=src[i]; } return null; };
  const addr=()=>{ const m=/^(\d+|\$)/.exec(src.slice(i)); if(m){ i+=m[0].length; return m[0]==='$'?{end:true}:{n:+m[0]}; } if(src[i]==='/'){ i++; const r=upto('/'); return r===null?null:{re:toRegex(r,{ext:o.ext})}; } return undefined; };
  const is=(a,l,k,n)=>a.end?k===n-1:a.n?k+1===a.n:(a.re.lastIndex=0,a.re.test(l));
  while(i<src.length){
    if(/[\s;]/.test(src[i])){ i++; continue; } const a=addr(); if(a===null) return bad('unterminated address regex'); let b; if(a&&src[i]===','){ i++; b=addr(); if(!b) return bad('unexpected `,\''); } while(src[i]===' ') i++; let not=false; if(src[i]==='!'){ not=true; i++; }
    const c=src[i++]; if(!c) return bad('missing command');
    const pick=L=>{ let on=false; return L.map((l,k)=>{ let h; if(!a) h=true; else if(!b) h=is(a,l,k,L.length); else if(!on){ h=is(a,l,k,L.length); on=h&&!(b.n&&b.n<=k+1); } else { h=true; if(is(b,l,k,L.length)) on=false; } return h!==not; }); };
    if(c==='s'){ const d=src[i++], from=d&&upto(d), to=from!==null&&d?upto(d):null; if(to===null||from===undefined) return bad("unterminated `s' command"); const fl=/^[gpiI\d]*/.exec(src.slice(i))[0]; i+=fl.length; const re=toRegex(from,{ext:o.ext,ci:/i/i.test(fl)}), r1=new RegExp(re.source,(/g/.test(fl)?'g':'')+(re.flags.includes('i')?'i':'')), t=to.replace(/\$/g,'$$$$').replace(/\\(\d)/g,'$$$1').replace(/(\\?)&/g,(m,e)=>e?'&':'$&').replace(/\\n/g,'\n').replace(/\\([\/|#.*[\]])/g,'$1');
      F.push(L=>{ const P=pick(L); return L.flatMap((l,k)=>{ if(!P[k]) return [l]; const x=l.replace(r1,t); return x!==l&&/p/.test(fl)?(o.quiet?[{p:x}]:[x,x]):[x]; }); }); if(/p/.test(fl)&&o.quiet) o.print=true; }
    else if(c==='d') F.push(L=>{ const P=pick(L); return L.filter((_,k)=>!P[k]); });
    else if(c==='p'){ F.push(L=>{ const P=pick(L); return L.flatMap((l,k)=>P[k]?(o.quiet?[{p:l}]:[l,l]):[l]); }); if(o.quiet) o.print=true; }
    else if('aic'.includes(c)){ const e=src.indexOf('\n',i), T=src.slice(i,e<0?src.length:e).replace(/^\s*\\?/,''); i=e<0?src.length:e; if(!T) return bad(`expected \\ after \`a', \`c' or \`i'`); F.push(L=>{ const P=pick(L); return L.flatMap((l,k)=>!P[k]?[l]:c==='a'?[l,T]:c==='i'?[T,l]:[T]); }); }
    else { i--; return bad(`unknown command: \`${c}'`); }
    if(i<src.length&&!/[\s;]/.test(src[i])) return bad("unknown option to `s'");
  }
  return { fn:L=>{ F.forEach(f=>{ L=f(L); }); return o.quiet?L.filter(x=>x.p!==undefined).map(x=>x.p):L; } };
}
function cmdSed(a,elevated){
  let inplace=false; const o={quiet:false,ext:false}, rest=[], S=[]; for(let i=0;i<a.length;i++){ const t=a[i]; if(/^-i/.test(t)||t==='--in-place') inplace=true; else if(t==='-n') o.quiet=true; else if(t==='-E'||t==='-r') o.ext=true; else if(t==='-e') S.push(a[++i]||''); else rest.push(t); }
  const script=S.length?S.join('\n'):rest.shift(); if(!script){ printLine('Usage: sed [OPTION]... {script} [input-file]...','err'); return; }
  const P=sedParse(script,o); if(P.err){ printLine(P.err,'err'); return; } const fn=P.fn;
  if(inplace){
    if(!rest.length){ printLine('sed: no input files','err'); return; }
    rest.forEach(f=>{ const p=resolvePath(f), n=fsGet(p);
      if(!n||n.t!=='f'){ printLine(`sed: can't read ${f}: No such file or directory`,'err'); return; }
      if(needsRoot(p)&&!elevated){ printLine(`sed: couldn't open temporary file ${f.replace(/[^/]*$/,'')}sedQ1x9Zk: Permission denied`,'err'); return; }
      putFile(p,fn(toLines(n.c)).join('\n')+'\n'); });
    return;
  }
  const src=readInputs(rest,'sed'); if(src) fn(src.flatMap(s=>s.lines)).forEach(emitLine);
}
function cmdTee(a,elevated){
  const append=a.includes('-a'), files=a.filter(x=>!x.startsWith('-')), L=world.stdin||[];
  files.forEach(f=>{ const p=resolvePath(f); if(p==='/dev/null') return;
    if(needsRoot(p)&&!elevated){ printLine(`tee: ${f}: Permission denied`,'err'); return; }
    writeOrFail(p,f,(append?((fsGet(p)||{}).c||''):'')+(L.length?L.join('\n')+'\n':''),'tee'); });
  L.forEach(emitLine);
}

/* ---------------------------- disk / files / users ----------------------- */
const KB=1024, MB=KB*1024, GB=MB*1024;
const nodeSize=n=>n.sz!=null?n.sz:(n.c||'').length;
function human(b){ if(b<KB) return String(Math.round(b)); for(const [u,n] of [['G',GB],['M',MB],['K',KB]]) if(b>=n){ const v=b/n; return (v<10?(Math.ceil(v*10-1e-9)/10).toFixed(1):String(Math.ceil(v-1e-9)))+u; } }
function diskStat(d){
  d=d||D(); const big=Object.values(d.fs).reduce((s,n)=>s+(n.sz||0),0);
  const used=Math.min(d.disk.size-1.8*GB,d.disk.base+d.disk.held+big), avail=Math.max(0,d.disk.size-1.8*GB-used);
  return { size:d.disk.size, used, avail, pct:Math.ceil(used/(used+avail)*100) };
}
const diskFull=d=>diskStat(d).pct>=100;
function cmdDf(){
  const s=diskStat(), col=(v,n)=>String(v).padStart(n);
  printBlock(`Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1      ${col(human(s.size),5)} ${col(human(s.used),5)} ${col(s.avail?human(s.avail):'0',5)} ${col(s.pct+'%',4)} /\ntmpfs           1.9G     0  1.9G   0% /dev/shm`);
  world.events.df=true; check();
}
function cmdDu(a){
  const fl=a.filter(x=>/^-[a-z]/i.test(x)&&!x.startsWith('--')).join(''), targets=a.filter(x=>!x.startsWith('-')&&!/^\d+$/.test(x)); if(!targets.length) targets.push('.');
  const mdi=a.findIndex(x=>x==='-d'), md=a.map(x=>/^--max-depth=(\d+)$/.exec(x)).find(Boolean), depth=fl.includes('s')?0:md?+md[1]:mdi>=0?+a[mdi+1]:99;
  const show=b=>fl.includes('h')?(b<4*KB?'4.0K':human(b)):String(Math.max(4,Math.ceil(b/KB)));
  targets.forEach(t=>{ const root=resolvePath(t).replace(/(.)\/$/,'$1'), n=fsGet(root); if(!n){ printLine(`du: cannot access '${t}': No such file or directory`,'err'); return; }
    const sum=p=>Object.entries(D().fs).reduce((s,[k,v])=>s+(k===p||k.startsWith(p==='/'?'/':p+'/')?(v.t==='d'?4*KB:Math.max(nodeSize(v),4*KB)):0),0);
    Object.keys(D().fs).filter(k=>k===root||k.startsWith(root==='/'?'/':root+'/')).sort().reverse().forEach(k=>{
      const lvl=k===root?0:k.slice(root==='/'?1:root.length+1).split('/').length; if(lvl>depth) return;
      if(D().fs[k].t==='f'&&k!==root&&!fl.includes('a')) return;
      printLine(`${show(sum(k))}\t${t.replace(/(.)\/$/,'$1')}${k===root?'':(root==='/'?'':'')+k.slice(root==='/'?1:root.length)}`); }); });
  world.events.du=true;
}
function cmdFind(a,elevated){
  const xi=a.indexOf('-exec'), del=a.includes('-delete'), run=xi>=0?a.slice(xi+1,a.findIndex((x,k)=>k>xi&&/^[;+]$/.test(x))):null; if(xi>=0){ if(!run.length||!/^[;+]$/.test(a[xi+1+run.length]||'')){ printLine("find: missing argument to `-exec'",'err'); return; } a=a.slice(0,xi); }
  const hits=[], roots=[]; let i=0; while(i<a.length&&!a[i].startsWith('-')) roots.push(a[i++]); if(!roots.length) roots.push('.');
  let name=null,type=null,size=null; for(;i<a.length;i++){ if(a[i]==='-name'||a[i]==='-iname') name=globRe(a[++i]||''); else if(a[i]==='-type') type=a[++i]; else if(a[i]==='-size') size=/^([+-]?)(\d+)([kMG]?)/.exec(a[++i]||''); }
  roots.forEach(r=>{ const root=resolvePath(r).replace(/(.)\/$/,'$1'); if(!fsGet(root)){ printLine(`find: '${r}': No such file or directory`,'err'); return; }
    Object.keys(D().fs).filter(k=>k===root||k.startsWith(root==='/'?'/':root+'/')).sort().forEach(k=>{ const n=D().fs[k];
      if(type&&type!==n.t) return; if(name&&!name.test(k.split('/').pop())) return;
      if(size){ const lim=+size[2]*({k:KB,M:MB,G:GB,'':512}[size[3]]), s=nodeSize(n); if(n.t==='d'||(size[1]==='+'?s<=lim:size[1]==='-'?s>=lim:s!==lim)) return; }
      const nm=r==='/'?k:r.replace(/(.)\/$/,'$1')+k.slice(root.length); if(run||del) hits.push(nm); else printLine(nm); }); });
  if(del) hits.reverse().forEach(h=>cmdRm(['-r',h],elevated));
  if(run) hits.forEach(h=>execSimple([...(elevated&&run[0]!=='sudo'?['sudo']:[]),...run.map(x=>x.replaceAll('{}',h))]));
}
function cmdTruncate(a,elevated){
  const si=a.findIndex(x=>x==='-s'||x==='--size'), inl=a.map(x=>/^(?:-s|--size=)(\d+)/.exec(x)).find(Boolean), size=si>=0?a[si+1]:inl&&inl[1];
  const files=a.filter((x,i)=>!x.startsWith('-')&&!(si>=0&&i===si+1));
  if(size===undefined||size===null){ printLine("truncate: you must specify either '--size' or '--reference'",'err'); return; }
  if(!files.length){ printLine('truncate: missing file operand','err'); return; }
  files.forEach(f=>{ const p=resolvePath(f), n=fsGet(p); if(needsRoot(p)&&!elevated){ printLine(`truncate: cannot open '${f}' for writing: Permission denied`,'err'); return; }
    if(n&&n.t==='d'){ printLine(`truncate: cannot open '${f}' for writing: Is a directory`,'err'); return; } if(+size===0) putFile(p,''); else if(n){ n.sz=+size; } });
  check();
}
function cmdRm(a,elevated){
  const fl=a.filter(x=>x.startsWith('-')).join(''), targets=a.filter(x=>!x.startsWith('-')); if(!targets.length){ printLine('rm: missing operand','err'); return; }
  const d=D();
  targets.forEach(t=>{ const p=resolvePath(t).replace(/(.)\/$/,'$1'), n=d.fs[p]&&d.fs[p].t==='l'?d.fs[p]:fsGet(p);
    if(!n){ if(!fl.includes('f')) printLine(`rm: cannot remove '${t}': No such file or directory`,'err'); return; }
    if(n.t==='d'&&!/r/i.test(fl)){ printLine(`rm: cannot remove '${t}': Is a directory`,'err'); return; }
    if(p==='/'){ printLine("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe",'err'); return; }
    if(needsRoot(p)&&!elevated){ printLine(`rm: cannot remove '${t}': Permission denied`,'err'); return; }
    Object.keys(d.fs).filter(k=>k===p||k.startsWith(p+'/')).forEach(k=>{
      const x=d.fs[k]; if(x.sz&&x.heldBy&&d.services[x.heldBy]&&d.services[x.heldBy].running){ d.disk.held+=x.sz; d.services[x.heldBy].holds=(d.services[x.heldBy].holds||0)+x.sz; }
      delete d.fs[k]; }); });
  check();
}
function cmdJournal(a){
  const ui=a.findIndex(x=>x==='-u'||x==='--unit'), inl=a.map(x=>/^(?:-u|--unit=)(.+)/.exec(x)).find(Boolean), unit=(ui>=0?a[ui+1]:inl?inl[1]:'')||'';
  const ni=a.indexOf('-n'), n=ni>=0?+a[ni+1]||10:/-[a-z]*e/.test(a.join(' '))?20:200, u=unit.replace(/\.service$/,'').replace(/^sshd$/,'ssh');
  let L=(D().journal||[]).filter(e=>!u||e.u===u).map(e=>e.l);
  if(!u) L=toLines((fsGet('/var/log/syslog')||{c:''}).c).concat(L);
  L=L.slice(-n); if(!L.length) printLine('-- No entries --'); else L.forEach(l=>/fail|error|no space/i.test(l)&&!world.capture?printLine(l,'warn'):printLine(l));
  world.events['journal_'+(u||'all')]=true; check();
}
function logJournal(d,unit,msg,proc){ (d.journal=d.journal||[]).push({u:unit,l:`Oct 04 ${new Date().toTimeString().slice(0,8)} ${d.hostname} ${proc||'systemd[1]'}: ${msg}`}); }

const passwdRows=()=>toLines((fsGet('/etc/passwd')||{c:''}).c).map(l=>l.split(':'));
const savePasswd=R=>putFile('/etc/passwd',R.map(r=>r.join(':')).join('\n')+'\n');
function cmdUser(cmd,a,elevated){
  const name=a.filter(x=>!x.startsWith('-')).pop(), R=passwdRows(), row=R.find(r=>r[0]===name), d=D();
  if(!elevated){ printLine(cmd==='passwd'?'passwd: Permission denied.':`${cmd}: Permission denied.\n${cmd}: cannot lock /etc/passwd; try again later.`,'err'); return; }
  if(!name){ printLine(`Usage: ${cmd} [options] LOGIN`,'err'); return; }
  if(cmd==='useradd'){ if(row){ printLine(`useradd: user '${name}' already exists`,'err'); return; } const id=Math.max(1000,...R.map(r=>+r[2]).filter(n=>n<60000))+1; R.push([name,'x',id,id,'',`/home/${name}`,'/bin/sh']); return userAdd(name,id,a,R); }
  if(!row){ printLine(`${cmd}: user '${name}' does not exist`,'err'); return; }
  if(cmd==='userdel'){
    const fl=a.filter(x=>x.startsWith('-')).join('');
    if(name===d.user||(row[2]==='0'&&!/f/.test(fl))){ printLine(`userdel: user ${name} is currently used by process ${name===d.user?1803:1}`,'err'); if(row[2]==='0') printLine('(it shares uid 0 with root, so every root process looks like theirs; -f forces the removal)','sys'); return; }
    savePasswd(R.filter(r=>r!==row)); putFile('/etc/group',groupRows().filter(g=>g[0]!==name).map(g=>[g[0],g[1],g[2],(g[3]||'').split(',').filter(x=>x!==name).join(',')].join(':')).join('\n')+'\n'); return check();
  }
  d.locked=d.locked||{};
  if(cmd==='passwd'){
    if(a.includes('-l')||a.includes('--lock')){ d.locked[name]=true; printLine('passwd: password changed.'); return check(); }
    if(a.includes('-u')){ delete d.locked[name]; printLine('passwd: password changed.'); return check(); }
    if(a.includes('-S')){ printLine(`${name} ${d.locked[name]?'L':'P'} 2026-10-03 0 99999 7 -1`); return; }
    printLine('(setting passwords interactively is not simulated; try  passwd -l <user>  or  passwd -S <user>)','sys'); return;
  }
  if(cmd==='usermod'){
    if(!userGroups(name,a,'usermod')) return;
    if(a.includes('-L')||a.includes('--lock')) d.locked[name]=true;
    if(a.includes('-U')) delete d.locked[name];
    const si=a.indexOf('-s'); if(si>=0){ row[6]=a[si+1]; savePasswd(R); }
    return check();
  }
}

/* --------------------------- per-command dispatch ------------------------ */
Object.assign(EXTRA_CMDS,{
  cat:a=>cmdCat(a), less:a=>cmdCat(a), more:a=>cmdCat(a), head:a=>cmdHeadTail(a,'head'), tail:a=>cmdHeadTail(a,'tail'),
  grep:a=>cmdGrep(a), egrep:a=>cmdGrep(['-E',...a]), zgrep:a=>cmdGrep(a), wc:cmdWc, sort:cmdSort, uniq:cmdUniq, cut:cmdCut, tr:cmdTr, awk:cmdAwk, sed:cmdSed, tee:cmdTee,
  df:cmdDf, du:cmdDu, find:cmdFind, truncate:cmdTruncate, rm:cmdRm, journalctl:cmdJournal,
  useradd:(a,e)=>cmdUser('useradd',a,e), userdel:(a,e)=>cmdUser('userdel',a,e), usermod:(a,e)=>cmdUser('usermod',a,e), passwd:(a,e)=>cmdUser('passwd',a,e),
  which:a=>{ if(LINUX_CMDS.includes(a[0])) printLine('/usr/bin/'+a[0]); else world.status=1; },
  true:()=>{}, false:()=>{ world.status=1; }, sleep:a=>cmdSleep(a)
});
LINUX_CMDS.push(...Object.keys(EXTRA_CMDS).filter(c=>!LINUX_CMDS.includes(c)&&!['true','false','zgrep','egrep'].includes(c)));
PATH_CMDS.push('wc','sort','uniq','cut','awk','sed','tee','du','find','truncate','bash','sh','chmod');
