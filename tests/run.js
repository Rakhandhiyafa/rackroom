/* Runs every suite in parallel, in separate processes. Usage: node tests/run.js */
"use strict";
const { spawn } = require('child_process'), path = require('path');
const suites = ['regression', 'labs', 'shell', 'bash', 'modes', 'series', 'exams', 'persist', 'monitor', 'offline', 'landing', 'account']; const t0 = Date.now();
Promise.all(suites.map(s => new Promise(done => { let o = ''; const p = spawn(process.execPath, [path.join(__dirname, s + '.js')], { timeout: 90000, killSignal: 'SIGKILL' }); p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('close', code => done({ s, o, code })); }))).then(R => {
  R.forEach(r => console.log(`=== ${r.s} ===\n${r.o}`)); const sum = k => R.reduce((a, r) => a + +((new RegExp('(\\d+) ' + k + '\\b(?!.*\\d+ ' + k + ')', 's').exec(r.o.split('\n').filter(l => /passed, /.test(l)).pop() || '') || [0, 0])[1]), 0);
  console.log(`TOTAL ${sum('passed')} passed, ${sum('failed')} failed in ${((Date.now() - t0) / 1000).toFixed(1)}s`); const broke = R.filter(r => r.code).map(r => r.s); if (broke.length) console.log('NOT OK: ' + broke.join(', ') + ' (a failed test, or the suite itself crashed; see its output above)'); process.exitCode = broke.length ? 1 : 0; });
