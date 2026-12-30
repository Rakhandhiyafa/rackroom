"use strict";
const path = require('path'); const { load } = require('./harness');
const root = process.argv[2] || path.join(__dirname, '..');
let pass = 0, fail = 0;
exports.fresh = store => load(root, store);
/* a page load that finds this storage: runs the real boot() */
exports.reload = (g, hash) => { const n = load(root, { ...g.store }, hash); n.ev('boot()'); return n; };
exports.t = (name, fn) => { let ok = false, why = ''; const t0 = Date.now(); try { const r = fn(); ok = r === true; if (!ok) why = ' → ' + JSON.stringify(r); } catch (e) { why = ' → ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | '); } ok ? pass++ : fail++; if (Date.now() - t0 > 1500) why += `  [slow: ${Date.now() - t0}ms]`; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + why); };
exports.play = (g, steps) => steps.forEach(s => typeof s === 'string' ? g.run(s) : g.nano(s.nano, s.from, s.to));
exports.end = () => { console.log(`\n${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0; };
