/* Every lab: solvable by its solution, nothing pre-solved, pays the right XP, fully translated. */
"use strict";
const { fresh, t, play, end } = require('./kit'); const SOL = require('./solutions');
const ids = JSON.parse(fresh().ev('JSON.stringify(MISSIONS.map(m=>m.id))'));
t('every lab has a solution script', () => ids.every(i => SOL[i]) && Object.keys(SOL).length === ids.length || ids.filter(i => !SOL[i]));
for (const id of ids) {
  t(`${id}: starts with no objective met`, () => { const g = fresh(); g.lab(id); const n = g.ev('M().objectives.filter(o=>o.check()).map(o=>o.id).join()'); return n === '' || n; });
  t(`${id}: solution completes it, one summary, correct XP`, () => { const g = fresh(); g.lab(id); play(g, SOL[id]);
    if (!g.all()) return g.ev('M().objectives.filter(o=>!o.check()).map(o=>o.id).join()');
    const want = g.ev('M().objectives.length*25+100'), xp = g.ev('world.xp'), cards = g.output().children.filter(c => c.className === 'summary').length;
    return (xp === want && cards === 1 && !g.errors.length) || { xp, want, cards, errors: g.errors.map(String) }; });
  t(`${id}: the printed hints alone are enough to finish`, () => { const g = fresh(); g.lab(id);
    const used = new Set(); const n = g.ev('M().objectives.length'); for (let i = 0; i < n; i++) { if (g.ev(`!!M().objectives[${i}].check()`)) continue; const h = g.ev(`M().objectives[${i}].hint`);
      const L = h.split('\n').map(l => l.replace(/\s{3,}\(.*$/, '')); let k = 0;
      while (k < L.length) { const l = L[k]; if (/^(sudo )?nano /.test(l)) { const same = SOL[id].filter(s => s.nano && s.nano.split(' ').pop().split('/').pop() === l.split(' ').pop().split('/').pop()), st = same.find(s => !used.has(s)) || same[0]; used.add(st); g.nano(l, st.from, st.to); k++; while (k < L.length && !/^(sudo |\.\/|terraform |docker |promtool )/.test(L[k])) k++; continue; } if (!/^\(/.test(l.trim())) g.run(l); k++; } }
    return g.all() || g.ev('M().objectives.filter(o=>!o.check()).map(o=>o.id).join()'); });
}
t('copy: every lab and objective has hints and takeaways in both languages', () => { const g = fresh(); const miss = g.ev(`(()=>{ const x=[]; MISSIONS.forEach(m=>{ const e=LAB_EN[m.id], i=LAB_ID[m.id]; if(!e||!i||!e.learned.length||i.learned.length!==e.learned.length||i.brief.length!==m.brief.length) x.push(m.id); m.objectives.forEach(o=>{ if(!e.nudge[o.id]) x.push('en '+m.id+':'+o.id); if(!i.obj[o.id]||i.obj[o.id].length!==2) x.push('id '+m.id+':'+o.id); }); }); for(const k in UI.en) if(!UI.id[k]) x.push('ui '+k); for(const k in UI.id) if(!UI.en[k]) x.push('ui '+k); INCIDENTS.forEach(n=>{ if(!PAGER_TXT.en[n.key]||PAGER_TXT.id[n.key].length!==PAGER_TXT.en[n.key].length) x.push('pager '+n.key); }); return x.join(); })()`); return miss === '' || miss; });
t('playing every lab in one session reaches the top rank and max XP', () => { const g = fresh(); for (const id of ids) { g.lab(id); play(g, SOL[id]); } const r = g.ev("JSON.stringify([world.xp,MISSIONS.reduce((a,m)=>a+100+25*m.objectives.length,0),world.rank,world.completed.size])"); console.log('      ' + r); const [a, b, k, n] = JSON.parse(r); return a === b && k === 'NOC Legend' && n === ids.length; });
end();
