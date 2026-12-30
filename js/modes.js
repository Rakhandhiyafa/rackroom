/* ============================================================================
   rackroom — modes beyond the labs: Pager duty, Sandbox, Certificate
============================================================================ */
"use strict";
/* -------------------------------- pager duty ----------------------------- */
const SLA=240, SHIFT=3;
const only=(d,id)=>{ world.devices={[id||'web-01']:d}; world.activeId=id||'web-01'; return d; };
const webUp=()=>{ const d=only(linuxOnline()); d.services.nginx={installed:true,running:true,enabled:true}; return d; };
const W=()=>world.devices['web-01'];
const INCIDENTS=[
  {key:'nginxdown', setup(){ const d=webUp(); d.services.nginx.running=false; logJournal(d,'nginx','Stopped nginx.service - A high performance web server.'); }, ok:()=>W().services.nginx.running},
  {key:'ethdown', setup(){ webUp().interfaces.eth0.up=false; }, ok:()=>W().interfaces.eth0.up&&!!W().interfaces.eth0.ip},
  {key:'noroute', setup(){ webUp().routes=[]; }, ok:()=>W().interfaces.eth0.up&&W().routes.some(r=>r.default&&r.via===GATEWAY)},
  {key:'disk', setup(){ seedFullDisk(only(linuxOnline())); }, ok:()=>W().services.nginx.running&&diskStat(W()).pct<90},
  {key:'brute', threat:ATTACKER, setup(){ mission('incident').setup(); }, ok:()=>attackerBlockedOn(W(),ATTACKER)},
  {key:'fw80', setup(){ webUp().firewall={enabled:true,rules:[{to:'22/tcp',action:'ALLOW',from:'Anywhere',port:22,proto:'tcp'}]}; }, ok:()=>W().firewall.enabled&&W().services.nginx.running&&W().firewall.rules.some(r=>r.port===80&&r.action==='ALLOW')},
  {key:'badhop', setup(){ mission('staticroute').setup(); const {r1,r2}=world.devices; r1.staticRoutes=[{net:'192.168.2.0',mask:'255.255.255.0',via:'10.0.12.3'}]; r2.staticRoutes=[{net:'192.168.1.0',mask:'255.255.255.0',via:'10.0.12.1'}]; }, ok:()=>ciscoReaches(world.devices.r1,'192.168.2.1')},
  {key:'vlan', setup(){ mission('vlans').setup(); const s=D(); s.vlans[10]={id:10,name:'SALES'}; s.vlans[20]={id:20,name:'ENG'}; ['Fa0/1','Fa0/2'].forEach(k=>Object.assign(s.interfaces[k].switchport,{mode:'access',access:10})); Object.assign(s.interfaces['Gi0/1'].switchport,{mode:'trunk',encap:'dot1q'}); }, ok:()=>{ const s=world.devices.sw1.interfaces['Fa0/2'].switchport; return s.mode==='access'&&s.access===20; }},
  {key:'ifshut', setup(){ mission('staticroute').setup(); const {r1,r2}=world.devices; r1.interfaces['Gi0/1'].shutdown=true; r1.staticRoutes=[{net:'192.168.2.0',mask:'255.255.255.0',via:'10.0.12.2'}]; r2.staticRoutes=[{net:'192.168.1.0',mask:'255.255.255.0',via:'10.0.12.1'}]; }, ok:()=>!world.devices.r1.interfaces['Gi0/1'].shutdown&&!!world.devices.r1.interfaces['Gi0/1'].ip},
  {key:'container', setup(){ const d=only(linuxOnline()); d.docker.images=[{repo:'company-web',tag:'1.0',id:hex(12),created:'2 days ago',size:'142MB'}]; d.docker.containers=[{id:hex(12),name:'web',image:'company-web:1.0',ports:'0.0.0.0:8080->80/tcp',running:false,status:'Exited (137)',created:'2 days ago'}]; }, ok:()=>W().docker.containers.some(c=>c.running&&/:8080->/.test(c.ports))},
  {key:'badimage', setup(){ const d=only(linuxOnline()); seedK8s(d); const x=d.k8s.deployments.web={name:'web',replicas:3,image:K8S_IMAGES[0],live:null,history:[],rev:1,pods:[]}; d.k8s.services=['web']; k8sReconcile(x); k8sSetImage(x,'registry.local/company-web:1.2-rc'); }, ok:()=>k8sHealthy(W().k8s.deployments.web)}
];
const pagerText=k=>PAGER_TXT[LANG][k]||PAGER_TXT.en[k];
const pagerPoints=(sec,hints)=>Math.max(50,Math.max(100,Math.round(1000*(1-sec/(SLA*1.25))))-100*hints);
let pagerTimer=null;
function leaveModes(){ clearInterval(pagerTimer); pagerTimer=null; world.pager=null; }
function openPagerIntro(){
  $('#pgBest').textContent=world.pagerBest?t('pg_best',{score:world.pagerBest.score}):t('pg_none');
  $('#pgStart').onclick=()=>{ $('#pagerDlg').close(); startShift(); };
  $('#pagerDlg').showModal(); $('#pgStart').focus();
}
function startShift(keys){
  parkLab(); leaveModes();
  const pool=INCIDENTS.map(i=>i.key); if(!keys){ keys=[]; while(keys.length<SHIFT) keys.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]); }
  world.pager={queue:keys,idx:0,score:0,log:[],over:false}; startPage();
}
function startPage(){
  const p=world.pager, inc=INCIDENTS.find(i=>i.key===p.queue[p.idx]);
  world.mode='pager'; p.hints=0; p.breached=false; p.solved=false;
  enterMission({ id:'pager-'+inc.key, role:'On call', roleCls:'role-sec', threat:inc.threat, setup:inc.setup,
    objectives:[{id:'fix',get text(){ return t('pg_goal'); },hint:'',check:inc.ok}],
    text(){ const x=pagerText(inc.key); return { title:x[0], brief:[x[1]], obj:()=>t('pg_goal'), nudge:()=>'', learned:[] }; } });
  printLine(t('pg_banner',{n:p.idx+1,title:pagerText(inc.key)[0]}),'warn');
  printLine(pagerText(inc.key)[1].replace(/<[^>]+>/g,''));
  printLine(t(D().kind==='cisco'?'greet_ios':'greet_linux',{host:D().hostname}),'sys');
  renderAll(); showPane('center'); clearInterval(pagerTimer); pagerTimer=setInterval(tickPager,1000); tickPager();
}
const pagerSecs=()=>(Date.now()-world.startedAt)/1000;
function tickPager(){
  const p=world.pager; if(!p||p.solved) return;
  const left=SLA-pagerSecs(), c=$('#pagerClock');
  c.textContent=(left<0?'+':'')+clockText(Math.abs(left)); c.classList.toggle('low',left<60&&left>=0); c.classList.toggle('late',left<0);
  $('#pagerScore').textContent=p.score; $('#pagerInc').textContent=t('pg_inc',{n:p.idx+1});
  if(left<0&&!p.breached){ p.breached=true; printLine(t('pg_breach'),'warn'); }
}
function pagerHint(){
  const p=world.pager, x=pagerText(p.queue[p.idx]).slice(3);
  if(p.solved) return;
  if(p.hints>=x.length){ printLine(t('pg_nohint'),'sys'); return; }
  printLine(t('pg_hint')+x[p.hints++],'warn');
}
function pagerResolved(){
  const p=world.pager, key=p.queue[p.idx], sec=pagerSecs(), pts=pagerPoints(sec,p.hints), x=pagerText(key);
  p.solved=true; p.score+=pts; p.log.push({key,sec,pts}); clearInterval(pagerTimer); $('#pagerScore').textContent=p.score;
  const last=p.idx>=p.queue.length-1; p.over=last;
  printLine(`  ${t('pg_fixed')}: ${x[0]}`,'complete');
  const c=el('section','summary'), dl=el('dl','stats'); dl.append(statCell(t('pg_time'),clockText(sec)),statCell(t('pg_pts'),'+'+pts),statCell(t('pg_score'),p.score)); c.appendChild(dl);
  c.append(put('h3','',t('pg_cause')),put('p','',x[2]));
  const row=el('div','row');
  if(last){
    const best=!world.pagerBest||p.score>world.pagerBest.score; if(best){ world.pagerBest={score:p.score}; save(); }
    const avg=p.log.reduce((a,b)=>a+b.sec,0)/p.log.length;
    c.appendChild(put('h3','',t('pg_report')+(best?` · ${t('pg_newbest')}`:'')));
    const d2=el('dl','stats'); d2.append(statCell(t('pg_score'),p.score),statCell(t('pg_mttr'),clockText(avg)),statCell(t('pg_slamet'),`${p.log.filter(l=>l.sec<=SLA).length}/${p.log.length}`)); c.appendChild(d2);
    row.append(btn(t('pg_again'),'btn primary',()=>startShift()),btn(t('pg_back'),'btn',()=>openLab(world.current)));
  } else row.append(btn(t('pg_next'),'btn primary',()=>{ p.idx++; startPage(); }));
  c.appendChild(row); appendCard(c); flashRack();
}

/* ---------------------------------- sandbox ------------------------------ */
const SANDBOX={ id:'sandbox', role:'Free play', roleCls:'role-dev', objectives:[],
  setup(){
    mission('docker').setup(); const web=world.devices['web-01']; seedGit(web); seedK8s(web); seedTf(web);
    mission('staticroute').setup(); const {r1,r2}=world.devices; mission('vlans').setup(); const {sw1}=world.devices;
    world.devices={'web-01':web,r1,r2,sw1}; world.activeId='web-01';
  },
  text(){ return { title:t('sb_title'), brief:[t('sb_b1'),t('sb_b2')], obj:()=>'', nudge:()=>'', learned:[] }; } };
function openSandbox(){ if(world.mode==='sandbox') return showPane('center'); parkLab(); if(sessions.sandbox&&resumeSnap('sandbox')) showPane('center'); else startSandbox(); }
/* a clean rack, whatever was there before */
function startSandbox(){
  if(world.mode!=='sandbox') parkLab(); leaveModes(); dropSnap('sandbox'); world.mode='sandbox'; enterMission(SANDBOX);
  printLine(t('sb_banner'),'info'); printLine(t('greet_linux',{host:'web-01'}),'sys'); printLine(t('greet_multi'),'sys');
  renderAll(); showPane('center'); save();
}

/* -------------------------------- certificate ---------------------------- */
const certTracks=()=>TRACKS.map(x=>x[0]).filter(certified);
function openCertificate(){
  const open=certTracks().length>0; $('#certLock').textContent=t(TRACKS.some(([r])=>trackLevel(r)===3)?'cert_exam':'cert_lock',{role:(TRACKS.find(([r])=>trackLevel(r)===3)||[''])[0]}); $('#certLock').hidden=open; $('#certBody').hidden=!open;
  if(open){
    const name=$('#certName'); if(!name.value&&Cloud.user()) name.value=Cloud.user().name; name.oninput=()=>drawCertificate(name.value);
    $('#certDl').onclick=()=>{ drawCertificate(name.value,true); $('#certCanvas').toBlob(b=>{ const a=el('a'); a.href=URL.createObjectURL(b); a.download='rackroom-certificate.png'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000); drawCertificate(name.value); }); };
    const done=MISSIONS.filter(m=>world.completed.has(m.id)).length;
    $('#certCopy').onclick=()=>copyText(t('cert_post',{tracks:certTracks().join(', '),a:done,b:MISSIONS.length,xp:world.xp,rank:world.rank}),t('cert_copied'));
  }
  $('#certDlg').showModal(); if(open) weaveCertificate($('#certName').value);
}
/* what the certificate says, from the save; certificate.js draws it */
function certificateData(name){
  const got=certTracks(), at=Math.max(...got.map(r=>world.exams[r].at||0))||Date.now();
  return { name, blank:t('cert_name'), title:t('cert_h'), line:t(got.length>1?'cert_many':'cert_one'), by:'Built by Rkhnn',
    tracks:TRACKS.map(([role])=>({ role, certified:certified(role), labs:trackOf(role).map(m=>world.completed.has(m.id)), notes:certified(role)?[t('cert_n',{n:trackOf(role).length}),t('cert_exam_t',{time:clockText(world.exams[role].time)})]:[] })),
    unit:t('cert_unit'), facts:[world.xp+' XP',world.rank], date:new Date(at).toLocaleDateString(LANG==='id'?'id-ID':'en-GB',{day:'numeric',month:'long',year:'numeric'}) };
}
let weaving=0;
const drawCertificate=(name,full)=>{ cancelAnimationFrame(weaving); paintCertificate($('#certCanvas'),certificateData(name),1,full); };
/* opening the dialog fills the ring once; typing a name or saving the picture always gets the finished one */
function weaveCertificate(name){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return drawCertificate(name);
  const d=certificateData(name), t0=performance.now(), step=now=>{ const u=Math.min(1,Math.max(0,(now-t0)/1500)); paintCertificate($('#certCanvas'),d,1-Math.pow(1-u,3)); if(u<1) weaving=requestAnimationFrame(step); }; cancelAnimationFrame(weaving); weaving=requestAnimationFrame(step);
}
