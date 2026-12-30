/* One assertion per bug found in the first review.
   Usage: node tests/regression.js [path-to-site]   (defaults to this repo) */
"use strict";
const path = require('path'); const { load } = require('./harness');
const root = process.argv[2] || path.join(__dirname, '..');
let pass = 0, fail = 0;
function t(name, fn) { let ok = false, why = ''; try { const r = fn(); ok = r === true; if (!ok) why = ' → ' + JSON.stringify(r); } catch (e) { why = ' → ' + e.message; } ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + why); }

t('BUG 1  index.html only references files that exist', () => { load(root); return true; });
t('BUG 2  VLAN lab: "interface" is accepted straight from config-vlan', () => { const g = load(root); g.lab('vlans');
  g.seq(['conf t', 'vlan 10', 'name SALES', 'vlan 20', 'name ENG', 'int fa0/1', 'sw mo acc', 'sw acc vl 10', 'int fa0/2', 'sw mo acc', 'sw acc vl 20', 'int gi0/1', 'switchport trunk encapsulation dot1q', 'switchport mode trunk', 'end', 'wr']); return g.all() || 'lab not completable'; });
t('BUG 3  restarting a lab does not farm XP', () => { const g = load(root); for (let i = 0; i < 100; i++) { g.lab('orientation'); g.seq(['pwd', 'ls', 'whoami']); } g.run('ip a'); const xp = g.ev('world.xp'); return xp === 200 || { xp, expected: 200 }; });
t('BUG 4a empty grep is not evidence (nginx log)', () => { const g = load(root); g.lab('forensics'); g.run('grep zzzz /var/log/nginx/access.log'); return !g.done('web') || 'objective ticked'; });
t('BUG 4b empty grep is not evidence (auth log)', () => { const g = load(root); g.lab('incident'); g.run('grep zzzz /var/log/auth.log'); return !g.done('log') || 'objective ticked'; });
t('BUG 4c listing an empty ruleset is not a review', () => { const g = load(root); g.lab('iptables'); g.run('sudo iptables -L -n'); return !g.done('verify') || 'objective ticked'; });
t('BUG 4d verify needs a listing made after the block', () => { const g = load(root); g.lab('incident'); g.run('sudo iptables -L -n'); g.run('sudo iptables -A INPUT -s 203.0.113.66 -j DROP'); return !g.done('verify') || 'objective ticked'; });
t('BUG 5  opened hints do not carry over to the next lab', () => { const g = load(root); g.lab('orientation'); g.run('hint'); g.lab('deploy'); return g.ev('JSON.stringify(world.hintLvl)') === '{}'; });
t('BUG 6a pipes filter output', () => { const g = load(root); g.lab('incident'); const o = g.run('cat /var/log/auth.log | grep Accepted | wc -l').trim(); return o === '1' || o.slice(0, 60); });
t('BUG 6b && runs the second command', () => { const g = load(root); g.lab('deploy'); g.run('sudo apt update && sudo apt install nginx'); return g.done('install') || 'second command ignored'; });
t('BUG 6c > writes a file', () => { const g = load(root); g.lab('orientation'); g.run('echo hi > note.txt'); return g.run('cat note.txt').trim() === 'hi' || 'no file'; });
console.log(`\n${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
