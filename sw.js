/* ============================================================================
   rackroom — service worker: the site keeps working without a connection
   Online, everything comes from the network and refreshes the stored copy, so a
   new version is never held back. The stored copy is used when the network
   fails or takes too long. tests/offline.js checks FILES against the pages.
============================================================================ */
"use strict";
const CACHE='rackroom-v1', WAIT=5000;
const FILES=[
  './','index.html','play.html','privacy.html','css/pages.css','js/page-lang.js','js/privacy.js','js/profile.js','manifest.webmanifest',
  'css/landing-motion.css','css/landing.css','css/motion.css','css/style.css','css/tokens.css','img/certificate.webp',
  'img/icon-192.png','img/icon-512.png','img/lab.webp','img/pager.webp','js/app.js','js/backup.js',
  'js/account.js','js/cloud.js','js/config.js','js/embed.js','js/exams.js','js/i18n-series.js','js/i18n.js','js/labs-extra.js','js/labs-series.js',
  'js/certificate.js','js/landing-console.js','js/landing-demo.js','js/landing-motion.js','js/landing.js','js/modes.js','js/monitor.js',
  'js/motion.js','js/net.js','js/offline.js','js/ops.js','js/persist.js','js/promql.js',
  'js/shell.js','js/tools.js','js/topology.js','js/ui.js'
];
const FONTS='https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Space+Grotesk:wght@400;500;600;700&display=swap';

/* the font files that Latin text needs, named in Google's style sheet; without them the page uses system fonts */
async function keepFonts(c){
  const r=await fetch(FONTS); if(!r.ok) return; await c.put(FONTS,r.clone());
  const css=await r.text(), urls=[...css.matchAll(/\/\* latin \*\/[\s\S]*?url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m=>m[1]);
  await Promise.all([...new Set(urls)].map(async u=>{ const f=await fetch(u); if(f.ok) await c.put(u,f); }));
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(CACHE); await c.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))); await keepFonts(c).catch(()=>{}); await self.skipWaiting();
})()));
/* other sites can share this address (name.github.io/…), so only our own old copies are removed */
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith('rackroom-')&&k!==CACHE) await caches.delete(k); await self.clients.claim();
})()));

const stored=async r=>(await caches.open(CACHE)).match(r,{ignoreSearch:new URL(r.url).origin===self.location.origin,ignoreVary:true});
const keep=async(r,res)=>{ if(/[?&]code=/.test(r.url)) return; if(res.ok&&res.status===200) await (await caches.open(CACHE)).put(r,res); };
self.addEventListener('fetch',e=>{
  const r=e.request, u=new URL(r.url); if(r.method!=='GET') return;
  if(u.origin==='https://fonts.gstatic.com'){ e.respondWith(stored(r).then(hit=>hit||fetch(r).then(res=>{ e.waitUntil(keep(r,res.clone())); return res; }))); return; }   // font files never change
  if(u.origin!==self.location.origin&&u.origin!=='https://fonts.googleapis.com') return;
  const net=fetch(r).then(res=>{ e.waitUntil(keep(r,res.clone())); return res; });
  const late=new Promise(ok=>setTimeout(ok,WAIT)).then(()=>stored(r)).then(hit=>hit||net);
  e.respondWith(Promise.race([net,late]).catch(async()=>await stored(r)||(r.mode==='navigate'&&await stored(new Request('play.html')))||Response.error()));
});
