/* ============================================================================
   rackroom — draws the certificate. Used by the game (modes.js) and by the
   sample on the landing page (landing-motion.js); it only knows what it is given:
   { name, blank, title, line, tracks:[{role,labs:[done…],certified,notes:[…]}], facts:[…], unit, date, by }
   It looks like the front of a rack unit: words on the left, a metal plate on the right. The ring on
   the plate has one segment per lab, in the colour of its track, filled when that lab is done. A track
   that passed its final exam also gets the band around the outside.
============================================================================ */
"use strict";
const CERT_COL={SysAdmin:'#8bd3ff',NetEng:'#b7a6ff',Security:'#ff93a0',DevOps:'#6ee7b7'};
/* p runs from 0 to 1 while the ring fills; 1 is the finished certificate.
   On the page it is drawn at the size it is shown, because browsers shrink a large canvas badly; full is the 2400 x 1260 picture to save. */
function paintCertificate(canvas,d,p=1,full=false){
  const W=1200, H=630, shown=canvas.clientWidth*(window.devicePixelRatio||1)/W, S=full||!shown?2:Math.min(2,Math.max(.25,shown)), TAU=Math.PI*2, sans='"Space Grotesk", system-ui, sans-serif', mono='"JetBrains Mono", ui-monospace, monospace', off='#1c2a3b';
  if(canvas.width!==Math.round(W*S)){ canvas.width=Math.round(W*S); canvas.height=Math.round(H*S); }
  const g=canvas.getContext('2d'); g.setTransform(S,0,0,S,0,0); g.lineJoin='round'; g.lineCap='butt'; g.textAlign='left';
  const text=(s,x,y,font,color)=>{ g.font=font; g.fillStyle=color; g.fillText(s,x,y); };
  const fade=(x0,y0,x1,y1,...stops)=>{ const q=g.createLinearGradient(x0,y0,x1,y1); stops.forEach((c,k)=>q.addColorStop(k/(stops.length-1),c)); return q; };
  g.fillStyle=fade(0,0,W*.6,H,'#101a27','#080d14'); g.fillRect(0,0,W,H);

  /* plate, with the ventilation lines of a rack unit around the ring */
  const E=28, X=722, cx=(X+W-E)/2, cy=282, R=156;
  g.fillStyle=fade(X,E,W-E,H-E,'#1a293b','#101b29','#0c1520'); g.fillRect(X,E,W-E-X,H-2*E);
  g.lineWidth=1; for(let y=E+26;y<H-E-14;y+=13){ g.strokeStyle='rgba(4,7,11,.55)'; g.beginPath(); g.moveTo(X+30,y); g.lineTo(W-E-30,y); g.stroke(); g.strokeStyle='rgba(125,160,195,.07)'; g.beginPath(); g.moveTo(X+30,y+1); g.lineTo(W-E-30,y+1); g.stroke(); }
  g.save(); g.shadowColor='rgba(0,0,0,.55)'; g.shadowBlur=30*S; g.shadowOffsetY=12*S; g.fillStyle=fade(cx,cy-R,cx,cy+R,'#0f1926','#0a111a'); g.beginPath(); g.arc(cx,cy,R+34,0,TAU); g.fill(); g.restore();
  g.strokeStyle='#2b3f55'; g.lineWidth=1.2; g.beginPath(); g.arc(cx,cy,R+34,0,TAU); g.stroke();
  g.strokeStyle='#2b3f55'; g.lineWidth=1; g.strokeRect(E,E,W-2*E,H-2*E); g.beginPath(); g.moveTo(X,E); g.lineTo(X,H-E); g.stroke();
  [[X+16,E+16],[W-E-16,E+16],[X+16,H-E-16],[W-E-16,H-E-16]].forEach(([x,y],k)=>{ g.fillStyle=fade(x,y-6,x,y+6,'#47607a','#22344a'); g.beginPath(); g.arc(x,y,6,0,TAU); g.fill(); g.strokeStyle='#0a111a'; g.lineWidth=1.8; const q=.5+k*.8; g.beginPath(); g.moveTo(x-Math.cos(q)*3.8,y-Math.sin(q)*3.8); g.lineTo(x+Math.cos(q)*3.8,y+Math.sin(q)*3.8); g.stroke(); });

  /* a network map in the background, and one patch cable per track from the ceiling to the plate and on to the ring */
  const N=[[60,250],[150,330],[60,430],[205,215],[270,390],[165,520],[330,300],[395,470],[300,570],[470,360],[520,250],[560,560],[690,392],[660,300],[700,520],[430,590]], J=[[0,1],[1,2],[1,3],[1,4],[4,5],[4,6],[6,3],[4,7],[7,8],[7,9],[9,10],[9,6],[7,11],[11,12],[12,9],[12,13],[13,10],[11,14],[8,15],[15,11],[5,8]];
  g.save(); g.beginPath(); g.rect(E+1,E+1,X-E-2,H-2*E-2); g.clip(); g.strokeStyle='rgba(88,120,152,.12)'; g.lineWidth=1.4; J.forEach(([u,v])=>{ g.beginPath(); g.moveTo(...N[u]); g.lineTo(...N[v]); g.stroke(); });
  N.forEach(([x,y],k)=>{ g.fillStyle='#0d1621'; g.strokeStyle='rgba(88,120,152,.24)'; g.beginPath(); if(k%3) g.arc(x,y,5,0,TAU); else g.roundRect(x-11,y-7,22,14,3); g.fill(); g.stroke(); });
  d.tracks.forEach((t,k)=>{ const y=108+k*22, x=596-k*30, r=44, c=t.certified?CERT_COL[t.role]:'#2b3f55', run=()=>{ g.beginPath(); g.moveTo(x,E); g.lineTo(x,y-r); g.arcTo(x,y,x+r,y,r); g.lineTo(X,y); g.stroke(); };
    g.strokeStyle='rgba(3,6,10,.6)'; g.lineWidth=12; g.save(); g.translate(0,4); run(); g.restore(); g.strokeStyle=c; g.globalAlpha=t.certified?.62:1; g.lineWidth=8; run(); g.globalAlpha=t.certified?.9:.25; g.lineWidth=2; g.strokeStyle=t.certified?c:'#5d7a97'; g.save(); g.translate(1.6,-1.8); run(); g.restore(); g.globalAlpha=1; }); g.restore();
  d.tracks.forEach((t,k)=>{ const y=108+k*22, c=t.certified?CERT_COL[t.role]:'#33465c', end=cx-Math.sqrt((R+34)**2-(cy-y)**2); g.strokeStyle='#0a111a'; g.lineWidth=5; g.beginPath(); g.moveTo(X+20,y); g.lineTo(end,y); g.stroke(); g.strokeStyle=c; g.lineWidth=2; g.beginPath(); g.moveTo(X+20,y); g.lineTo(end,y); g.stroke();
    g.fillStyle=fade(0,y-8,0,y+8,'#5d7a97','#2a3f57'); g.beginPath(); g.roundRect(X-9,y-8,30,16,3); g.fill(); g.fillStyle=c; g.beginPath(); g.arc(X+13,y,2.8,0,TAU); g.fill(); });

  /* ring */
  const all=d.tracks.reduce((n,t)=>n+t.labs.length,0), done=d.tracks.reduce((n,t)=>n+t.labs.filter(Boolean).length,0), gap=.08, step=(TAU-gap*d.tracks.length)/all; let a=-Math.PI/2+gap/2, i=0;
  const metal=c=>{ const q=g.createRadialGradient(cx,cy,R-13,cx,cy,R+13), [r,v,b]=[1,3,5].map(k=>parseInt(c.slice(k,k+2),16)); q.addColorStop(0,`rgb(${[r,v,b].map(n=>Math.round(n*.62)).join()})`); q.addColorStop(.55,c); q.addColorStop(1,`rgb(${[r,v,b].map(n=>Math.round(n+(255-n)*.3)).join()})`); return q; };
  d.tracks.forEach(t=>{ const from=a, lit=metal(CERT_COL[t.role]); t.labs.forEach(ok=>{ const on=ok&&i/all<=p*1.02; g.lineWidth=26; g.strokeStyle=on?lit:off; g.beginPath(); g.arc(cx,cy,R,a+.016,a+step-.016); g.stroke(); a+=step; i++; });
    g.lineWidth=t.certified?3.5:1; g.strokeStyle=t.certified&&i/all<=p*1.02?CERT_COL[t.role]:'#2b3f55'; g.beginPath(); g.arc(cx,cy,R+22,from+.016,a-.016); g.stroke(); a+=gap; });
  const unit=(y,led)=>{ g.beginPath(); g.roundRect(cx-36,y,72,28,5); g.fillStyle=fade(0,y,0,y+28,'#36506c','#22354a'); g.fill(); g.strokeStyle='#6d8cab'; g.lineWidth=2; g.stroke(); g.fillStyle=led; g.beginPath(); g.arc(cx-21,y+14,5.2,0,TAU); g.fill(); g.strokeStyle='#6d8cab'; g.lineWidth=2.4; g.beginPath(); g.moveTo(cx-2,y+14); g.lineTo(cx+22,y+14); g.stroke(); };
  unit(cy-72,'#3ddc84'); unit(cy-38,'#ffb13d');
  g.textAlign='center'; text(done+'/'+all,cx,cy+48,`700 44px ${sans}`,'#eef4fa'); text(d.unit,cx,cy+77,`400 18px ${sans}`,'#a3b3c5'); g.textAlign='left';

  /* words */
  const L=76, room=606; text('rack',L,104,`700 32px ${mono}`,'#eef4fa'); text('room',L+g.measureText('rack').width,104,`700 32px ${mono}`,'#3ddc84');
  /* a long name goes on two lines before it gets small */
  const nm=(d.name||'').trim()||d.blank, fit=(parts,max)=>{ let z=max; const wide=()=>{ g.font=`700 ${z}px ${sans}`; return Math.max(...parts.map(s=>g.measureText(s).width)); }; while(wide()>room&&z>18) z-=2; return z; };
  let parts=[nm], size=fit(parts,80); if(size<46&&nm.includes(' ')){ const w=nm.split(/\s+/), cuts=w.slice(1).map((_,k)=>[w.slice(0,k+1).join(' '),w.slice(k+1).join(' ')]); parts=cuts.sort((a,b)=>Math.max(a[0].length,a[1].length)-Math.max(b[0].length,b[1].length))[0]; size=fit(parts,42); }
  g.fillStyle='#eef4fa'; parts.forEach((s,k)=>g.fillText(s,L-(size>50?3:1),270-(parts.length-1-k)*(size+3)));
  text(d.title,L,parts.length>1?172:186,`500 24px ${sans}`,'#c9d6e3');
  g.font=`400 21px ${sans}`; const rows=['']; d.line.split(' ').forEach(w=>{ const n=(rows[rows.length-1]+' '+w).trim(); if(g.measureText(n).width>room&&rows[rows.length-1]) rows.push(w); else rows[rows.length-1]=n; }); rows.forEach((s,k)=>text(s,L,312+k*30,`400 21px ${sans}`,'#c9d6e3'));
  const got=d.tracks.filter(t=>t.certified), tick=(x,y,c)=>{ g.strokeStyle=c; g.lineWidth=2.6; g.lineCap='round'; g.beginPath(); g.moveTo(x,y); g.lineTo(x+5,y+5.5); g.lineTo(x+14,y-6); g.stroke(); g.lineCap='butt'; };
  got.forEach((t,k)=>{ const x=L+k*153, c=CERT_COL[t.role]; g.font=`600 22px ${sans}`; tick(x+1,402,c); text(t.role,x+24,410,`600 22px ${sans}`,'#eef4fa'); t.notes.forEach((n,j)=>text(n,x+24,436+j*23,`400 15px ${mono}`,'#a3b3c5')); });
  g.strokeStyle='#2b3f55'; g.lineWidth=1; g.beginPath(); g.moveTo(L,498); g.lineTo(X-46,498); g.stroke();
  let x=L; d.facts.forEach(n=>{ text(n,x,542,`500 19px ${mono}`,'#eef4fa'); x+=g.measureText(n).width+30; }); text(d.date,x,542,`400 19px ${sans}`,'#a3b3c5');
  g.textAlign='center'; text(d.by,cx,542,`500 18px ${sans}`,'#c9d6e3'); g.textAlign='left';
}
