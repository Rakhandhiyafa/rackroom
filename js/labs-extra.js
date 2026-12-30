/* ============================================================================
   rackroom — extra labs and the tools they need
   git, kubectl and terraform models, plus five labs: diskfull, eradicate,
   gitci, k8s, terraform. Player-facing copy for hints lives in js/i18n.js.
============================================================================ */
"use strict";

const insertAfter=(id,lab)=>MISSIONS.splice(MISSIONS.findIndex(m=>m.id===id)+1,0,lab);
const mission=id=>MISSIONS.find(m=>m.id===id);

/* ----------------------------------- git --------------------------------- */
const gitRepo=()=>(D().repos||[]).find(r=>D().cwd===r.root||D().cwd.startsWith(r.root+'/'));
const gitHead=r=>r.branches[r.branch][r.branches[r.branch].length-1];
function gitTree(r){ const T={}; for(const [k,n] of Object.entries(D().fs)) if(n.t==='f'&&k.startsWith(r.root+'/')) T[k.slice(r.root.length+1)]=n.c; return T; }
const gitChanged=(A,B)=>[...new Set([...Object.keys(A),...Object.keys(B)])].filter(k=>A[k]!==B[k]).sort();
const gitVerb=(A,B,k)=>!(k in A)?'new file':!(k in B)?'deleted':'modified';
function gitCheckoutTree(r,T){
  const cur=gitTree(r); for(const k in cur) if(!(k in T)) delete D().fs[r.root+'/'+k];
  for(const k in T){ const p=r.root+'/'+k, n=D().fs[p]; if(n) n.c=T[k]; else D().fs[p]={t:'f',c:T[k]}; }
}
function lineDiff(a,b){
  const n=a.length,m=b.length,L=Array.from({length:n+1},()=>new Array(m+1).fill(0));
  for(let i=n-1;i>=0;i--) for(let j=m-1;j>=0;j--) L[i][j]=a[i]===b[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
  const R=[]; let i=0,j=0; while(i<n||j<m){ if(i<n&&j<m&&a[i]===b[j]){ R.push([' ',a[i++]]); j++; } else if(i<n&&(j>=m||L[i+1][j]>=L[i][j+1])) R.push(['-',a[i++]]); else R.push(['+',b[j++]]); }
  return R;
}
function gitShowDiff(A,B,only){
  gitChanged(A,B).filter(k=>!only.length||only.includes(k)).forEach(k=>{
    const R=lineDiff(k in A?toLines(A[k]):[],k in B?toLines(B[k]):[]), idx=R.map((r,i)=>r[0]!==' '?i:-1).filter(i=>i>=0);
    const lo=Math.max(0,idx[0]-3), hi=Math.min(R.length,idx[idx.length-1]+4), H=R.slice(lo,hi);
    printLine(`diff --git a/${k} b/${k}`); printLine(k in A?`--- a/${k}`:'--- /dev/null'); printLine(k in B?`+++ b/${k}`:'+++ /dev/null');
    printLine(`@@ -${k in A?lo+1:0},${H.filter(r=>r[0]!=='+').length} +${k in B?lo+1:0},${H.filter(r=>r[0]!=='-').length} @@`,'info');
    H.forEach(([s,l])=>printLine(s+l,s==='+'?'ok':s==='-'?'del':'out'));
  });
}
const GIT_SUBS=['status','log','diff','branch','checkout','switch','add','commit','push','pull','fetch','remote','restore','show','stash','merge'];
function cmdGit(a){
  const sub=a[0], r=gitRepo(), rest=a.slice(1), fl=rest.filter(x=>x.startsWith('-')), args=rest.filter(x=>!x.startsWith('-'));
  if(!sub||sub==='--help'){ printLine('usage: git <command> [<args>]\n   '+GIT_SUBS.slice(0,12).join('  ')); return; }
  if(sub==='--version'){ printLine('git version 2.43.0'); return; }
  if(!GIT_SUBS.includes(sub)){ printLine(`git: '${sub}' is not a git command. See 'git --help'.`,'err'); didYouMean(sub,GIT_SUBS,'git '); return; }
  if(!r){ printLine('fatal: not a git repository (or any of the parent directories): .git','err'); return; }
  const head=gitHead(r), wt=gitTree(r), rel=f=>resolvePath(f).slice(r.root.length+1);
  const staged=gitChanged(head.tree,r.index), dirty=gitChanged(r.index,wt), unst=dirty.filter(k=>k in r.index), untr=dirty.filter(k=>!(k in r.index));
  const refs=h=>{ const L=[]; if(h===head.h) L.push('HEAD -> '+r.branch); for(const b in r.branches) if(b!==r.branch&&r.branches[b].slice(-1)[0].h===h) L.push(b); for(const b in r.remote) if(r.remote[b]===h) L.push('origin/'+b); return L.length?` (${L.join(', ')})`:''; };
  switch(sub){
    case 'status': {
      printLine('On branch '+r.branch);
      if(r.remote[r.branch]) printLine(r.remote[r.branch]===head.h?`Your branch is up to date with 'origin/${r.branch}'.`:`Your branch is ahead of 'origin/${r.branch}'.`);
      if(staged.length){ printLine('\nChanges to be committed:'); staged.forEach(k=>printLine(`\t${pad(gitVerb(head.tree,r.index,k)+':',12)}${k}`,'ok')); }
      if(unst.length){ printLine('\nChanges not staged for commit:'); unst.forEach(k=>printLine(`\t${pad(gitVerb(r.index,wt,k)+':',12)}${k}`,'del')); }
      if(untr.length){ printLine('\nUntracked files:'); untr.forEach(k=>printLine('\t'+k,'del')); }
      if(!staged.length) printLine(unst.length||untr.length?'\nno changes added to commit (use "git add")':'nothing to commit, working tree clean');
      return;
    }
    case 'log': { const L=[...r.branches[r.branch]].reverse(), n=fl.map(x=>/^-n?(\d+)$/.exec(x)).find(Boolean);
      L.slice(0,n?+n[1]:99).forEach(c=>{ if(fl.includes('--oneline')) printLine(`${c.h}${refs(c.h)} ${c.msg}`); else printBlock(`commit ${c.h}${refs(c.h)}\nAuthor: ${c.who}\n\n    ${c.msg}\n`); }); return; }
    case 'show': { const L=r.branches[r.branch], i=args[0]?L.findIndex(c=>c.h.startsWith(args[0])):L.length-1; if(i<0){ printLine(`fatal: ambiguous argument '${args[0]}': unknown revision`,'err'); return; }
      printBlock(`commit ${L[i].h}\nAuthor: ${L[i].who}\n\n    ${L[i].msg}\n`); gitShowDiff(i?L[i-1].tree:{},L[i].tree,[]); return; }
    case 'diff': fl.includes('--staged')||fl.includes('--cached')?gitShowDiff(head.tree,r.index,args.map(rel)):gitShowDiff(r.index,Object.fromEntries(Object.entries(wt).filter(([k])=>k in r.index)),args.map(rel)); return;
    case 'remote': printLine('origin'+(fl.includes('-v')?'\tgit@git.local:shop/shop-api.git (fetch)\norigin\tgit@git.local:shop/shop-api.git (push)':'')); return;
    case 'fetch': case 'pull': printLine('Already up to date.'); return;
    case 'stash': case 'merge': printLine(`(git ${sub} is not simulated in this lab)`,'sys'); return;
    case 'branch':
      if(!args.length){ Object.keys(r.branches).sort().forEach(b=>printLine((b===r.branch?'* ':'  ')+b,b===r.branch?'ok':'out')); return; }
      if(r.branches[args[0]]){ printLine(`fatal: a branch named '${args[0]}' already exists`,'err'); return; }
      r.branches[args[0]]=[...r.branches[r.branch]]; return check();
    case 'restore': case 'checkout': case 'switch': {
      const make=fl.some(x=>['-b','-c'].includes(x)), name=args[0];
      if(sub==='restore'||rest.includes('--')||(sub==='checkout'&&name&&!make&&!r.branches[name]&&name in r.index)){
        if(!args.length){ printLine('fatal: you must specify path(s) to restore','err'); return; }
        args.forEach(f=>{ const k=rel(f); if(fl.includes('--staged')){ if(k in head.tree) r.index[k]=head.tree[k]; else delete r.index[k]; } else if(k in r.index) putFile(r.root+'/'+k,r.index[k]); else printLine(`error: pathspec '${f}' did not match any file(s) known to git`,'err'); }); return;
      }
      if(!name){ printLine('fatal: missing branch name','err'); return; }
      if(make){ if(r.branches[name]){ printLine(`fatal: a branch named '${name}' already exists`,'err'); return; } r.branches[name]=[...r.branches[r.branch]]; r.branch=name; printLine(`Switched to a new branch '${name}'`); return check(); }
      if(!r.branches[name]){ printLine(sub==='switch'?`fatal: invalid reference: ${name}`:`error: pathspec '${name}' did not match any file(s) known to git`,'err'); return; }
      if(name===r.branch){ printLine(`Already on '${name}'`); return; }
      if((staged.length||unst.length)&&gitHead({...r,branch:name}).h!==head.h){ printLine('error: Your local changes to the following files would be overwritten by checkout:\n\t'+[...new Set([...staged,...unst])].join('\n\t')+'\nPlease commit your changes or stash them before you switch branches.\nAborting','err'); return; }
      r.branch=name; if(gitHead(r).h!==head.h){ const keep=Object.fromEntries(untr.map(k=>[k,wt[k]])); r.index={...gitHead(r).tree}; gitCheckoutTree(r,{...r.index,...keep}); }
      printLine(`Switched to branch '${name}'`); return check();
    }
    case 'add': {
      if(!rest.length){ printLine('Nothing specified, nothing added.'); return; }
      const all=fl.includes('-A')||args.includes('.');
      if(all){ r.index={...wt}; return; }
      args.forEach(f=>{ const k=rel(f); if(k in wt) r.index[k]=wt[k]; else if(k in r.index) delete r.index[k]; else printLine(`fatal: pathspec '${f}' did not match any files`,'err'); }); return;
    }
    case 'commit': {
      const mi=rest.findIndex(x=>/^-a?m$/.test(x)); if(rest.some(x=>x==='-a'||x==='-am')) unst.forEach(k=>{ if(k in wt) r.index[k]=wt[k]; else delete r.index[k]; });
      const ch=gitChanged(head.tree,r.index);
      if(!ch.length){ printLine(`On branch ${r.branch}`); printLine(unst.length||untr.length?'no changes added to commit (use "git add" and/or "git commit -a")':'nothing to commit, working tree clean'); world.status=1; return; }
      if(mi<0||!rest[mi+1]){ printLine('error: this lab has no commit editor; pass the message with  git commit -m "message"','err'); return; }
      const c={h:hex(7),msg:rest[mi+1],who:'ops <ops@rackroom.local>',tree:{...r.index}}; r.branches[r.branch].push(c);
      printLine(`[${r.branch} ${c.h}] ${c.msg}`); printLine(` ${ch.length} file${ch.length>1?'s':''} changed`); return check();
    }
    case 'push': {
      const br=args[1]||r.branch; if(!r.branches[br]){ printLine(`error: src refspec ${br} does not match any`,'err'); return; }
      const up=fl.some(x=>['-u','--set-upstream'].includes(x)), h=r.branches[br].slice(-1)[0];
      if(!args.length&&!r.remote[br]){ printLine(`fatal: The current branch ${br} has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream origin ${br}\n`,'err'); return; }
      if(r.remote[br]===h.h){ printLine('Everything up-to-date'); return; }
      if(br==='main'){ printLine('remote: error: GH006: Protected branch update failed for refs/heads/main.\nremote: error: Changes must be made through a pull request.\n ! [remote rejected] main -> main (protected branch hook declined)\nerror: failed to push some refs to \'git.local:shop/shop-api.git\'','err'); return; }
      const isNew=!r.remote[br], good=CI_CHECKS[r.ci](h.tree); r.remote[br]=h.h; r.runs=(r.runs||482)+1;
      printLine('To git.local:shop/shop-api.git'); printLine(isNew?` * [new branch]      ${br} -> ${br}`:`   ${head.h}  ${br} -> ${br}`);
      if(up) printLine(`branch '${br}' set up to track 'origin/${br}'.`);
      printLine(`remote: pipeline #${r.runs}  lint: passed   test: ${good?'passed':'FAILED'}   build: ${good?'passed':'skipped'}`,good?'ok':'warn');
      world.events[good?'pipe_green':'pipe_red']=true; return check();
    }
  }
}
EXTRA_CMDS.git=cmdGit; SUB_CMDS.git=GIT_SUBS;

const TAX_OK=tree=>{ const m=/^TAX_RATE\s*=\s*([\d.]+)/m.exec(tree['pricing.py']||''); return !!m&&Math.abs(+m[1]-0.11)<1e-9; };
const CI_CHECKS={tax:TAX_OK};
const taxRate=c=>{ const m=/^TAX_RATE\s*=\s*([\d.]+)/m.exec(c||''); return m?+m[1]:NaN; };
function runShopCi(){
  const src=(fsGet('/home/ops/shop-api/pricing.py')||{}).c, rate=taxRate(src), got=Math.round(100000*(1+rate)), ok=got===111000;
  printBlock('running test suite...\n============================= test session starts =============================\nplatform linux -- Python 3.12.3, pytest-8.2.0\ncollected 2 items\n');
  if(ok) printBlock('test_pricing.py ..                                                       [100%]\n\n============================== 2 passed in 0.05s ==============================');
  else { printBlock('test_pricing.py F.                                                       [100%]\n\n=================================== FAILURES ===================================\n________________________________ test_total_adds_tax ________________________________\n\n    def test_total_adds_tax():\n>       assert total(100_000) == 111_000'); printBlock(`E       assert ${isNaN(rate)?'NaN':got} == 111000`,'del'); printBlock('\ntest_pricing.py:5: AssertionError\n=========================== short test summary info ============================'); printBlock('FAILED test_pricing.py::test_total_adds_tax\n========================= 1 failed, 1 passed in 0.07s ==========================','del'); world.status=1; }
  world.events[ok?'ci_green':'ci_red']=true; check();
}
SCRIPTS['/home/ops/shop-api/run-ci.sh']=runShopCi;
EXTRA_CMDS.pytest=()=>{ const p=D().cwd+'/run-ci.sh'; if(SCRIPTS[p]) SCRIPTS[p](); else if(fsGet(p)) runScript(p,'pytest'); else { printLine('collected 0 items\n\n============================ no tests ran in 0.01s ============================'); world.status=5; } };
function seedGit(d){
  const R='/home/ops/shop-api', good={
    'README.md':'# shop-api\n\nCheckout service. CI runs ./run-ci.sh on every push.\nmain is protected: open a branch, push it, let the pipeline go green.\n',
    'pricing.py':'"""Checkout totals. Prices are in rupiah."""\n\nTAX_RATE = 0.11\n\n\ndef total(subtotal):\n    return round(subtotal * (1 + TAX_RATE))\n',
    'test_pricing.py':'from pricing import total\n\n\ndef test_total_adds_tax():\n    assert total(100_000) == 111_000\n\n\ndef test_zero_is_free():\n    assert total(0) == 0\n',
    'run-ci.sh':'#!/usr/bin/env bash\nset -euo pipefail\npytest -q\n' };
  const bad={...good,'pricing.py':good['pricing.py'].replace('0.11','0.011')};
  d.fs[R]={t:'d'}; for(const k in bad) d.fs[R+'/'+k]={t:'f',c:bad[k],x:k==='run-ci.sh'};
  (d.repos=d.repos||[]).push({ root:R, branch:'main', index:{...bad}, remote:{__proto__:null,main:'c41d9ae'}, ci:'tax',
    branches:{ __proto__:null, main:[{h:'8f02b17',msg:'Add checkout totals',who:'rina <rina@shop.local>',tree:good},{h:'c41d9ae',msg:'Tidy up constants in pricing',who:'dimas <dimas@shop.local>',tree:bad}] } });
}

/* --------------------------------- kubectl ------------------------------- */
const K8S_IMAGES=['registry.local/company-web:1.0'];
const K_ALIAS={__proto__:null,po:'pods',pod:'pods',pods:'pods',deploy:'deployments',deployment:'deployments',deployments:'deployments',svc:'services',service:'services',services:'services',no:'nodes',node:'nodes',nodes:'nodes',rs:'replicasets',replicaset:'replicasets',replicasets:'replicasets',all:'all'};
const rsHash=img=>{ let h=2166136261; for(const c of img) h=Math.imul(h^c.charCodeAt(0),16777619)>>>0; const A='bcdfghjklmnpqrstvwxz2456789'; let s=''; for(let i=0;i<9;i++){ s+=A[h%27]; h=Math.imul(h,48271)>>>0; } return s; };
const podId=()=>{ const A='bcdfghjklmnpqrstvwxz2456789'; let s=''; for(let i=0;i<5;i++) s+=A[Math.floor(Math.random()*27)]; return s; };
/* bring the pod list in line with the spec; a bad image keeps the old pods serving */
function k8sReconcile(dep){
  const good=K8S_IMAGES.includes(dep.image); if(good) dep.live=dep.image;
  dep.pods=dep.pods.filter(p=>p.image===dep.live&&p.ok);
  if(dep.live){ while(dep.pods.length>dep.replicas) dep.pods.pop(); while(dep.pods.length<dep.replicas) dep.pods.push({name:`${dep.name}-${rsHash(dep.live)}-${podId()}`,image:dep.live,ok:true}); }
  if(!good) for(let i=0;i<(dep.live?1:dep.replicas);i++) dep.pods.push({name:`${dep.name}-${rsHash(dep.image)}-${podId()}`,image:dep.image,ok:false});
}
const k8sStalled=dep=>dep.pods.some(p=>!p.ok);
const k8sHealthy=dep=>!!dep&&!k8sStalled(dep)&&dep.pods.length===dep.replicas;
function k8sSetImage(dep,img){ if(img===dep.image) return false; dep.history.push(dep.image); dep.image=img; dep.rev++; k8sReconcile(dep); return true; }
function k8sChips(dev){ return Object.values(dev.k8s.deployments).map(x=>`<span class="chip ${k8sStalled(x)?'bad':'on'}">${escapeHTML(x.name)} ${x.pods.filter(p=>p.ok).length}/${escapeHTML(String(x.replicas))}</span>`).join('')||'<span class="chip">k8s idle</span>'; }
const K_SUBS=['get','apply','describe','logs','scale','set','rollout','delete','version'];
function cmdKubectl(a){
  const K=D().k8s, sub=a[0]; if(!K){ printLine('The connection to the server localhost:8080 was refused - did you specify the right host or port?','err'); return; }
  const args=a.slice(1).filter((x,i,t)=>!x.startsWith('-')&&!['-f','-n','-o'].includes(t[i-1]));
  const table=(H,R)=>{ const w=H.map((h,i)=>Math.max(h.length,...R.map(r=>String(r[i]).length))+3); [H,...R].forEach((r,i)=>{ const txt=r.map((c,j)=>pad(c,w[j])).join('').trimEnd(); printLine(txt,i&&/BackOff|ErrImage/.test(txt)?'warn':'out'); }); };
  const target=(k=0)=>{ let [ty,nm]=(args[k]||'').split('/'); if(!nm) nm=args[k+1]; return [K_ALIAS[ty],nm,ty]; };
  const need=(nm)=>{ const x=K.deployments[nm]; if(!x) printLine(`Error from server (NotFound): deployments.apps "${nm||''}" not found`,'err'); return x; };
  const deps=Object.values(K.deployments), pods=deps.flatMap(x=>x.pods);
  if(!sub){ printLine('kubectl controls the Kubernetes cluster manager.\n\n  '+K_SUBS.join('  ')); return; }
  if(sub==='version'){ printLine('Client Version: v1.30.4\nServer Version: v1.30.4'); return; }
  if(sub==='get'){
    const [ty,nm,rawTy]=target(); if(!ty){ printLine(rawTy?`error: the server doesn't have a resource type "${rawTy}"`:'error: You must specify the type of resource to get.','err'); if(rawTy) didYouMean(rawTy,Object.keys(K_ALIAS),'kubectl get '); return; }
    const pick=L=>nm?L.filter(x=>x.name===nm):L, all=ty==='all', head=n=>all?n+'/':'';
    if(ty==='nodes'){ table(['NAME','STATUS','ROLES','AGE','VERSION'],[['node-1','Ready','control-plane','41d','v1.30.4'],['node-2','Ready','<none>','41d','v1.30.4'],['node-3','Ready','<none>','41d','v1.30.4']]); world.events.k_nodes=true; return check(); }
    if(!deps.length){ printLine('No resources found in default namespace.','sys'); return; }
    if(ty==='pods'||all){ table(['NAME','READY','STATUS','RESTARTS','AGE'],pick(pods).map(p=>[head('pod')+p.name,p.ok?'1/1':'0/1',p.ok?'Running':'ImagePullBackOff','0',p.ok?'2m':'40s'])); if(pods.some(p=>!p.ok)) world.events.k_sawbad=true; }
    if(all) printLine('');
    if(ty==='services'||all) table(['NAME','TYPE','CLUSTER-IP','EXTERNAL-IP','PORT(S)','AGE'],K.services.map(s=>[head('service')+s,'ClusterIP','10.96.14.20','<none>','80/TCP','2m']));
    if(all) printLine('');
    if(ty==='deployments'||all) table(['NAME','READY','UP-TO-DATE','AVAILABLE','AGE'],pick(deps).map(x=>[head('deployment.apps')+x.name,`${x.pods.filter(p=>p.ok).length}/${x.replicas}`,k8sStalled(x)?'1':x.replicas,x.pods.filter(p=>p.ok).length,'2m']));
    if(ty==='replicasets') table(['NAME','DESIRED','CURRENT','READY','AGE'],deps.flatMap(x=>[...new Set([...x.history,x.image])].map(im=>{ const P=x.pods.filter(p=>p.image===im); return [`${x.name}-${rsHash(im)}`,P.length,P.length,P.filter(p=>p.ok).length,'2m']; })));
    return check();
  }
  if(sub==='apply'||sub==='create'){
    const fi=a.indexOf('-f'), f=fi>=0?a[fi+1]:null; if(!f){ printLine('error: must specify one of -f and -k','err'); return; }
    const n=fsGet(resolvePath(f)); if(!n||n.t!=='f'){ printLine(`error: the path "${f}" does not exist`,'err'); return; }
    n.c.split(/^---\s*$/m).forEach(doc=>{
      const kind=(/^kind:\s*(\S+)/m.exec(doc)||[])[1], name=(/^\s+name:\s*(\S+)/m.exec(doc)||[])[1]; if(!kind||!name) return;
      if(kind==='Service'){ const ex=K.services.includes(name); if(!ex) K.services.push(name); printLine(`service/${name} ${ex?'unchanged':'created'}`); return; }
      if(kind!=='Deployment') return;
      const rep=+(/^\s+replicas:\s*(\d+)/m.exec(doc)||[0,1])[1], img=(/^\s+(?:-\s+)?image:\s*(\S+)/m.exec(doc)||[])[1]; let x=K.deployments[name];
      if(!x){ x=K.deployments[name]={name,replicas:rep,image:img,live:null,history:[],rev:1,pods:[]}; k8sReconcile(x); printLine(`deployment.apps/${name} created`); return; }
      const ch=x.replicas!==rep||x.image!==img; x.replicas=rep; if(!k8sSetImage(x,img)) k8sReconcile(x); printLine(`deployment.apps/${name} ${ch?'configured':'unchanged'}`);
    });
    renderRack(); return check();
  }
  if(sub==='scale'){
    const [ty,nm]=target(), m=a.map((x,i)=>/^--replicas(?:=(\d+))?$/.exec(x)&&(/(\d+)$/.exec(x)||[0,a[i+1]])[1]).find(x=>x!==null&&x!==undefined&&x!==false);
    if(m===undefined){ printLine('error: required flag(s) "replicas" not set','err'); return; } if(ty!=='deployments'){ printLine('error: resource(s) were provided, but no name was specified','err'); return; }
    const x=need(nm); if(!x) return; x.replicas=+m; k8sReconcile(x); printLine(`deployment.apps/${nm} scaled`); renderRack(); return check();
  }
  if(sub==='set'){
    if(args[0]!=='image'){ printLine('error: only  kubectl set image deployment/<name> <container>=<image>  is simulated','err'); return; }
    const [,nm]=target(1), spec=args.find(x=>x.includes('=')); const x=need(nm); if(!x) return;
    if(!spec){ printLine('error: at least one image update is required','err'); return; }
    const [c,img]=spec.split('='); if(c!==x.name&&c!=='*'){ printLine(`error: unable to find container named "${c}"`,'err'); return; }
    k8sSetImage(x,img); printLine(`deployment.apps/${nm} image updated`); renderRack(); return check();
  }
  if(sub==='rollout'){
    const act=args[0], [,nm]=target(1); if(!['status','undo','history','restart'].includes(act)){ printLine('error: expected one of: status, undo, history, restart','err'); return; }
    const x=need(nm); if(!x) return;
    if(act==='status'){ if(k8sStalled(x)){ printLine(`Waiting for deployment "${nm}" rollout to finish: 1 out of ${x.replicas} new replicas have been updated...`); printLine(`error: deployment "${nm}" exceeded its progress deadline`,'err'); } else { printLine(`deployment "${nm}" successfully rolled out`,'ok'); if(world.events.k_sawbad) world.events.k_ok=true; } return check(); }
    if(act==='history'){ printLine(`deployment.apps/${nm}\nREVISION  IMAGE`); [...x.history,x.image].forEach((im,i,L)=>printLine(pad(x.rev-L.length+1+i,10)+im)); return; }
    if(act==='restart'){ x.pods=x.pods.filter(p=>!p.ok); k8sReconcile(x); printLine(`deployment.apps/${nm} restarted`); return; }
    if(!x.history.length){ printLine('error: no rollout history found for deployment "'+nm+'"','err'); return; }
    const prev=x.history.pop(); x.image=prev; x.rev++; k8sReconcile(x); printLine(`deployment.apps/${nm} rolled back`); renderRack(); return check();
  }
  if(sub==='describe'||sub==='logs'){
    const [ty,nm]=sub==='logs'?['pods',(args[0]||'').replace(/^pods?\//,'')]:target();
    const isDep=ty==='deployments'||(sub==='logs'&&/^deploy/.test(nm)); const p=isDep?null:pods.find(q=>q.name===nm)||(ty==='pods'&&!nm&&sub==='describe'?pods.find(q=>!q.ok)||pods[0]:null);
    if(sub==='logs'){ const q=isDep?pods.find(z=>z.ok):p; if(!q){ printLine(`error: pod "${nm}" not found in namespace "default"`,'err'); return; } if(!q.ok){ printLine(`Error from server (BadRequest): container "web" in pod "${q.name}" is waiting to start: trying and failing to pull image`,'err'); return; } printBlock('[1] [INFO] Starting gunicorn 22.0.0\n[1] [INFO] Listening at: http://0.0.0.0:80 (1)\n[7] [INFO] Booting worker with pid: 7'); return; }
    if(isDep){ const x=need(nm); if(!x) return; printBlock(`Name:           ${x.name}\nReplicas:       ${x.replicas} desired | ${x.pods.filter(z=>z.ok).length} available | ${x.pods.filter(z=>!z.ok).length} unavailable\nStrategyType:   RollingUpdate\nPod Template:\n  Containers:\n   web:\n    Image:      ${x.image}`); return; }
    if(!p){ printLine(`Error from server (NotFound): pods "${nm||''}" not found`,'err'); return; }
    printBlock(`Name:         ${p.name}\nNamespace:    default\nNode:         node-2/10.10.20.22\nStatus:       ${p.ok?'Running':'Pending'}\nContainers:\n  web:\n    Image:    ${p.image}\n    State:    ${p.ok?'Running':'Waiting\n      Reason: ImagePullBackOff'}\nEvents:\n  Type     Reason     Message\n  ----     ------     -------\n  Normal   Scheduled  Successfully assigned default/${p.name} to node-2`);
    if(p.ok) printLine('  Normal   Started    Started container web'); else { printLine(`  Warning  Failed     Failed to pull image "${p.image}": not found`,'warn'); printLine('  Warning  Failed     Error: ImagePullBackOff','warn'); world.events.k_sawbad=true; }
    return check();
  }
  if(sub==='delete'){ const [ty,nm]=target();
    if(ty==='pods'){ const x=deps.find(z=>z.pods.some(p=>p.name===nm)); if(!x){ printLine(`Error from server (NotFound): pods "${nm||''}" not found`,'err'); return; } x.pods=x.pods.filter(p=>p.name!==nm); k8sReconcile(x); printLine(`pod "${nm}" deleted`); return; }
    if(ty==='deployments'){ if(!need(nm)) return; delete K.deployments[nm]; printLine(`deployment.apps "${nm}" deleted`); renderRack(); return check(); }
    printLine('error: only pods and deployments can be deleted in this lab','err'); return; }
  printLine(`error: unknown command "${sub}" for "kubectl"`,'err'); didYouMean(sub,K_SUBS,'kubectl ');
}
EXTRA_CMDS.kubectl=cmdKubectl; EXTRA_CMDS.k=cmdKubectl; SUB_CMDS.kubectl=K_SUBS;
const WEB_YAML=`apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 2
  selector:
    matchLabels: { app: web }
  template:
    metadata:
      labels: { app: web }
    spec:
      containers:
        - name: web
          image: registry.local/company-web:1.0
          ports:
            - containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector: { app: web }
  ports:
    - port: 80
`;
function seedK8s(d){ d.k8s={deployments:Object.create(null),services:[]}; d.fs['/home/ops/deploy']={t:'d'}; d.fs['/home/ops/deploy/web.yaml']={t:'f',c:WEB_YAML}; }

/* -------------------------------- terraform ------------------------------ */
const TF_SUBS=['init','fmt','validate','plan','apply','destroy','state','show','output','version'];
function tfWanted(a){
  const v=a.map((x,i)=>/^-var=?(.*)$/.exec(x)&&(/^-var=(.+)/.exec(x)||[0,a[i+1]||''])[1]).find(Boolean), m=v&&/^web_count=(\d+)$/.exec(v.replace(/["']/g,''));
  if(m) return +m[1];
  const n=fsGet(D().cwd+'/variables.tf'), d=n&&/variable\s+"web_count"\s*\{[^}]*default\s*=\s*(\d+)/.exec(n.c); return d?+d[1]:null;
}
function tfPlan(want,destroy){
  const have=D().tf.state.length, to=destroy?0:want, add=Math.max(0,to-have), del=Math.max(0,have-to);
  for(let i=0;i<have;i++) printLine(`rackroom_server.web[${i}]: Refreshing state... [id=${D().tf.state[i]}]`,'sys');
  if(!add&&!del){ printLine('\nNo changes. Your infrastructure matches the configuration.','ok'); return null; }
  printLine('\nTerraform will perform the following actions:');
  for(let i=have;i<to;i++) printBlock(`\n  # rackroom_server.web[${i}] will be created\n  + resource "rackroom_server" "web" {\n      + id   = (known after apply)\n      + name = "web-${i+1}"\n      + size = "s1.small"\n    }`,'ok');
  for(let i=have-1;i>=to;i--) printBlock(`\n  # rackroom_server.web[${i}] will be destroyed\n  - resource "rackroom_server" "web" {\n      - id   = "${D().tf.state[i]}" -> null\n      - name = "web-${i+1}" -> null\n    }`,'del');
  printLine(`\nPlan: ${add} to add, 0 to change, ${del} to destroy.`); return to;
}
function cmdTerraform(a){
  const d=D(), sub=a[0], here=fsGet(d.cwd+'/main.tf');
  if(!sub||sub==='-help'){ printLine('Usage: terraform [global options] <subcommand> [args]\n\n  '+TF_SUBS.join('  ')); return; }
  if(sub==='version'||sub==='-version'){ printLine('Terraform v1.9.5\non linux_amd64'); return; }
  if(!TF_SUBS.includes(sub)){ printLine(`Terraform has no command named "${sub}".`,'err'); didYouMean(sub,TF_SUBS,'terraform '); return; }
  if(!here){ printLine(sub==='init'?'Terraform initialized in an empty directory!\n\nThe directory has no Terraform configuration files.':'Error: No configuration files',sub==='init'?'warn':'err'); return; }
  const tf=d.tf=d.tf||{init:false,state:[]};
  if(sub==='init'){ tf.init=true; printBlock('Initializing the backend...\nInitializing provider plugins...\n- Finding rackroom/rackroom versions matching "~> 1.4"...\n- Installing rackroom/rackroom v1.4.2...\n- Installed rackroom/rackroom v1.4.2 (signed by a HashiCorp partner)\n'); printLine('Terraform has been successfully initialized!','ok'); return check(); }
  if(sub==='fmt') return;
  if(!tf.init){ printLine('Error: Could not load plugin\n\nRequired plugins are not installed. Run "terraform init".','err'); return; }
  const want=tfWanted(a);
  if(want===null&&['validate','plan','apply'].includes(sub)){ printLine('Error: Reference to undeclared input variable\n\n  on main.tf line 11, in resource "rackroom_server" "web":\n  11:   count = var.web_count','err'); return; }
  if(sub==='validate'){ printLine('Success! The configuration is valid.','ok'); return; }
  if(sub==='state'||sub==='show'){ if(!tf.state.length){ printLine('No state file was found!','warn'); return; } tf.state.forEach((id,i)=>printLine(sub==='show'?`# rackroom_server.web[${i}]:\nresource "rackroom_server" "web" {\n    id   = "${id}"\n    name = "web-${i+1}"\n    size = "s1.small"\n}`:`rackroom_server.web[${i}]`)); return; }
  if(sub==='output'){ printLine(`server_names = [\n${tf.state.map((_,i)=>`  "web-${i+1}",`).join('\n')}\n]`); return; }
  const to=tfPlan(want,sub==='destroy');
  if(sub==='plan'){ if(to===null){ if(tf.state.length===3) world.events.tf_clean=true; } else world.events.tf_plan=true; return check(); }
  if(to===null){ printLine('\nApply complete! Resources: 0 added, 0 changed, 0 destroyed.','ok'); return check(); }
  const go=()=>{
    const have=tf.state.length;
    while(tf.state.length<to){ const id='srv-'+hex(8), i=tf.state.length; tf.state.push(id); printLine(`rackroom_server.web[${i}]: Creation complete after 2s [id=${id}]`); }
    while(tf.state.length>to){ const id=tf.state.pop(); printLine(`rackroom_server.web[${tf.state.length}]: Destruction complete after 1s [id=${id}]`); }
    printLine(`\n${sub==='destroy'?'Destroy':'Apply'} complete! Resources: ${Math.max(0,to-have)} added, 0 changed, ${Math.max(0,have-to)} destroyed.`,'ok');
    if(tf.state.length>=2) world.events.tf_two=true; renderRack(); check();
  };
  if(a.includes('-auto-approve')||a.includes('--auto-approve')) return go();
  printBlock(sub==='destroy'?"\nDo you really want to destroy all resources?\n  There is no undo. Only 'yes' will be accepted to confirm.\n":"\nDo you want to perform these actions?\n  Terraform will perform the actions described above.\n  Only 'yes' will be accepted to approve.\n");
  world.ask={ prompt:'  Enter a value: ', cb:v=>{ if(v==='yes') go(); else printLine(`\n${sub==='destroy'?'Destroy':'Apply'} cancelled.`,'err'); } }; refreshPrompt();
}
EXTRA_CMDS.terraform=cmdTerraform; SUB_CMDS.terraform=TF_SUBS;
function seedTf(d){
  d.tf={init:false,state:[]}; d.fs['/home/ops/infra']={t:'d'};
  d.fs['/home/ops/infra/main.tf']={t:'f',c:`terraform {
  required_providers {
    rackroom = {
      source  = "rackroom/rackroom"
      version = "~> 1.4"
    }
  }
}

resource "rackroom_server" "web" {
  count = var.web_count
  name  = "web-\${count.index + 1}"
  size  = "s1.small"
}
`};
  d.fs['/home/ops/infra/variables.tf']={t:'f',c:`variable "web_count" {
  description = "How many web servers to run"
  type        = number
  default = 2
}
`};
}
LINUX_CMDS.push('git','kubectl','terraform','pytest');
PATH_CMDS.push('git');

/* ----------------------------------- labs -------------------------------- */
function seedFullDisk(d){
  d.services.nginx={installed:true,running:false,enabled:true};
  d.services.reporting={installed:true,running:true,enabled:true,desc:'Nightly reporting worker'};
  Object.assign(d.fs,{ '/var/log/nginx':{t:'d'}, '/var/log/nginx/access.log':{t:'f',c:''}, '/etc/logrotate.d':{t:'d'},
    '/etc/logrotate.d/nginx':{t:'f',c:'/var/log/nginx/*.log {\n  daily\n  rotate 14\n  compress\n  missingok\n}\n'},
    '/var/log/reporting':{t:'d'}, '/var/log/reporting/debug.log':{t:'f',c:'DEBUG reporting.worker row=1 payload={...}\nDEBUG reporting.worker row=2 payload={...}\nDEBUG reporting.worker row=3 payload={...}\n',sz:33*1024**3,heldBy:'reporting'} });
  d.journal=[ {u:'reporting',l:`Oct 04 02:58:40 ${d.hostname} reporting[1290]: DEBUG logging enabled, writing /var/log/reporting/debug.log`},
    {u:'nginx',l:`Oct 04 03:01:12 ${d.hostname} nginx[1877]: nginx: [emerg] open() "/var/log/nginx/access.log" failed (28: No space left on device)`},
    {u:'nginx',l:`Oct 04 03:01:12 ${d.hostname} systemd[1]: nginx.service: Failed with result 'exit-code'.`} ];
}
insertAfter('deploy',{
  id:'diskfull', role:'SysAdmin', roleCls:'role-sys', title:'Disk full at 3 a.m.',
  brief:[ "The website on <code>web-01</code> went down overnight and nginx refuses to start. <code>journalctl -u nginx</code> says why: <i>No space left on device</i>.",
    "Find what filled the disk, free the space without breaking the service that writes there, and bring the site back.",
    "Then stop it happening again: give the log a rotation policy in <code>/etc/logrotate.d/</code>." ],
  setup(){ const d=linuxOnline(); seedFullDisk(d); world.devices={'web-01':d}; world.activeId='web-01'; },
  objectives:[
    {id:'df', text:'Confirm the disk is full', hint:'df -h', check:()=>!!world.events.df },
    {id:'find', text:'Find the log file that is eating the disk', hint:'sudo du -ah /var/log | sort -rh | head -n 5', check:()=>!!world.events.sawhog||diskStat().pct<90 },
    {id:'free', text:'Free the space (disk under 90%)', hint:'sudo truncate -s 0 /var/log/reporting/debug.log', check:()=>diskStat().pct<90 },
    {id:'nginx', text:'Bring nginx back up', hint:'sudo systemctl restart nginx', check:()=>D().services.nginx.running },
    {id:'verify', text:'Confirm the site responds', hint:'curl http://localhost', check:()=>!!world.events.curl_ok },
    {id:'rotate', text:'Add a logrotate policy for /var/log/reporting', hint:'sudo nano /etc/logrotate.d/reporting\n/var/log/reporting/*.log {\n  size 100M\n  rotate 5\n  compress\n}',
      check:()=>Object.entries(D().fs).some(([k,n])=>k.startsWith('/etc/logrotate.d/')&&n.t==='f'&&/\/var\/log\/reporting\/\S*\s*\{[^}]*\brotate\s+\d+/.test(n.c)) },
  ]
});
insertAfter('forensics',{
  id:'eradicate', role:'Security', roleCls:'role-sec', title:'Eradicate the breach', threat:FORENSIC_IP,
  brief:[ "Blocking one IP is containment, not cleanup. The attacker left a way back into <code>web-01</code>, and still knows a working password.",
    "Remove the backdoor cron job <code>/etc/cron.d/apache-backup</code> and the rogue uid-0 account <code>support</code>. Lock the stolen account <code>webadmin</code>.",
    "Finally, turn off SSH password logins so brute force stops being an option, and prove that <code>root</code> is the only uid-0 account left." ],
  setup(){ mission('forensics').setup(); D().firewall.rules.unshift({to:'Anywhere',action:'DENY',from:FORENSIC_IP}); },
  objectives:[
    {id:'cron', text:'Remove the backdoor cron job', hint:'sudo rm /etc/cron.d/apache-backup', check:()=>!fsGet('/etc/cron.d/apache-backup') },
    {id:'rogue', text:'Delete the rogue uid-0 account "support"', hint:'sudo userdel -f support', check:()=>!passwdRows().some(r=>r[2]==='0'&&r[0]!=='root') },
    {id:'lock', text:'Lock the stolen account "webadmin"', hint:'sudo passwd -l webadmin      (or: sudo usermod -L webadmin)', check:()=>{ const r=passwdRows().find(x=>x[0]==='webadmin'); return !r||!!D().locked.webadmin||/nologin|false/.test(r[6]); } },
    {id:'nopass', text:'Disable SSH password logins and apply it', hint:'sudo nano /etc/ssh/sshd_config\n(set  PasswordAuthentication no  then save and exit)\nsudo systemctl restart ssh', check:()=>D().services.ssh.config.PasswordAuthentication==='no'&&!!world.events.sshd_restarted },
    {id:'verify', text:'Prove root is the only uid-0 account left', hint:"awk -F: '$3 == 0' /etc/passwd", check:()=>!!world.events.fx_clean },
  ]
});
insertAfter('docker',{
  id:'gitci', role:'DevOps', roleCls:'role-dev', title:'Fix a red pipeline',
  brief:[ "The pipeline for <code>~/shop-api</code> has been red since the last commit on <code>main</code>, so nobody can release. Customers are also being charged the wrong tax.",
    "Reproduce the failure locally, fix it on a branch called <code>fix/tax-rate</code>, and push until the pipeline is green. The correct tax rate is 11%.",
    "<code>main</code> is protected, so you cannot push to it directly. <code>git log</code> and <code>git show</code> tell you what changed." ],
  setup(){ const d=linuxOnline(); seedGit(d); world.devices={'web-01':d}; world.activeId='web-01'; },
  objectives:[
    {id:'repro', text:'Reproduce the failing test locally', hint:'cd shop-api\n./run-ci.sh', check:()=>!!world.events.ci_red },
    {id:'branch', text:'Create the branch fix/tax-rate', hint:'git checkout -b fix/tax-rate', check:()=>!!D().repos[0].branches['fix/tax-rate'] },
    {id:'fix', text:'Fix the bug and get the tests green', hint:'nano pricing.py\n(set  TAX_RATE = 0.11  then save and exit)\n./run-ci.sh', check:()=>!!world.events.ci_green },
    {id:'commit', text:'Commit the fix on your branch', hint:'git add pricing.py\ngit commit -m "Fix tax rate"', check:()=>{ const b=D().repos[0].branches['fix/tax-rate']; return !!b&&TAX_OK(b[b.length-1].tree); } },
    {id:'push', text:'Push the branch and see the pipeline pass', hint:'git push -u origin fix/tax-rate', check:()=>!!world.events.pipe_green },
  ]
});
insertAfter('gitci',{
  id:'k8s', role:'DevOps', roleCls:'role-dev', title:'Roll out, break, roll back',
  brief:[ "<code>company-web</code> is moving to Kubernetes. The manifest is ready in <code>~/deploy/web.yaml</code>.",
    "Deploy it, scale it to 3 replicas, then ship version <code>1.1</code>. That release goes wrong: find out why from the pods, then roll back.",
    "Notice that the site stays up the whole time. A rolling update keeps the old pods until the new ones are ready." ],
  setup(){ const d=linuxOnline(); seedK8s(d); world.devices={'web-01':d}; world.activeId='web-01'; },
  objectives:[
    {id:'nodes', text:'Check that the cluster nodes are Ready', hint:'kubectl get nodes', check:()=>!!world.events.k_nodes },
    {id:'apply', text:'Deploy the manifest', hint:'cd deploy\nkubectl apply -f web.yaml', check:()=>!!D().k8s.deployments.web },
    {id:'scale', text:'Scale the web deployment to 3 replicas', hint:'kubectl scale deployment web --replicas=3', check:()=>(D().k8s.deployments.web||{}).replicas===3 },
    {id:'bad', text:'Ship 1.1 and find out why it stalls', hint:'kubectl set image deployment/web web=registry.local/company-web:1.1\nkubectl get pods', check:()=>!!world.events.k_sawbad },
    {id:'undo', text:'Roll back to the working version', hint:'kubectl rollout undo deployment/web', check:()=>!!world.events.k_sawbad&&k8sHealthy(D().k8s.deployments.web) },
    {id:'verify', text:'Confirm the rollout is healthy again', hint:'kubectl rollout status deployment/web', check:()=>!!world.events.k_ok&&k8sHealthy(D().k8s.deployments.web) },
  ]
});
insertAfter('k8s',{
  id:'terraform', role:'DevOps', roleCls:'role-dev', title:'Infrastructure as code',
  brief:[ "The web tier is described in <code>~/infra</code> as Terraform code. Nothing has been created yet.",
    "Initialise the project, read the plan, and create the two servers. Then traffic grows: change <code>web_count</code> to <code>3</code> in <code>variables.tf</code> and apply again.",
    "Finish with a plan that reports no changes. That is how you know the real servers match the code." ],
  setup(){ const d=linuxOnline(); seedTf(d); world.devices={'web-01':d}; world.activeId='web-01'; },
  objectives:[
    {id:'init', text:'Initialise the project', hint:'cd infra\nterraform init', check:()=>D().tf.init },
    {id:'plan', text:'Review the plan before changing anything', hint:'terraform plan', check:()=>!!world.events.tf_plan },
    {id:'apply', text:'Create the two servers', hint:'terraform apply\nyes', check:()=>!!world.events.tf_two },
    {id:'scale', text:'Grow to 3 servers by changing the code', hint:'nano variables.tf\n(set  default = 3  then save and exit)\nterraform apply\nyes', check:()=>D().tf.state.length===3 },
    {id:'clean', text:'Prove code and servers match', hint:'terraform plan', check:()=>!!world.events.tf_clean&&D().tf.state.length===3 },
  ]
});
