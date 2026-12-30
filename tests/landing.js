/* The landing page (index.html) must stay true to the game: its console, error messages, hints and
   roadmap are compared with what the engine really does.
   After changing a scene:  node tests/landing-record.js  regenerates js/landing-demo.js */
"use strict";
const fs = require('fs'), path = require('path'); const { fresh, reload, t, end } = require('./kit'); const SOL = require('./solutions');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FAILED = "grep \"Failed password\" /var/log/auth.log";
/* [lab, commands that only prepare, commands already on screen, commands the visitor runs] */
const SCENES = [
  ['netbringup', [], ['ping -c 2 10.10.20.1'], ['ip link set eth0 up', 'sudo ip addr add 10.10.20.10/24 dev eth0', 'sudo ip link set eth0 up', 'ping -c 2 10.10.20.1']],
  ['vlans', [], ['configure terminal', 'interface gi0/1', 'switchport mode trunk'], ['switchport trunk encapsulation dot1q', 'switchport mode trunk', 'do show interfaces trunk']],
  ['incident', [], [FAILED + ' | tail -n 3'], [FAILED + " | grep -oE '([0-9]+\\.){3}[0-9]+' | sort | uniq -c", 'sudo ufw deny from 203.0.113.66', 'sudo ufw status']],
  ['k8s', ['cd deploy', 'kubectl apply -f web.yaml', 'kubectl scale deployment web --replicas=3'], ['kubectl set image deployment/web web=registry.local/company-web:1.1'], ['kubectl get pods', 'kubectl rollout undo deployment/web', 'kubectl get pods']]
];
function record() {
  return SCENES.map(([lab, prep, shown, run]) => {
    const g = fresh(); g.ev('{ let s=7; Math.random=()=>(s=s*16807%2147483647)/2147483647; }'); g.lab(lab); prep.forEach(g.run);
    const svg = () => ({ box: g.el('#topo').attrs.viewBox, svg: g.el('#topoBase').innerHTML }); let last = svg(); const start = last;
    const steps = [...shown, ...run].map(c => {
      const p = g.ev('promptStr()'), n = g.output().children.length; g.run(c);
      const o = g.output().children.slice(n + 1).filter(x => x.className !== 'summary' && !/^[✓▲]/.test(x.textContent) && !/complete/.test(x.className)).map(x => [x.className.replace(/^line\s*/, ''), x.textContent]);
      const now = svg(), step = { p, c, o }; if (now.svg !== last.svg) step.topo = now; last = now; return step;
    });
    return { lab, shown: shown.length, topo: start, steps };
  });
}
const file = () => '/* Recorded from the game engine by tests/landing-record.js. Do not edit by hand. */\nconst DEMO = ' + JSON.stringify(record(), null, 1) + ';\n';
if (process.env.RECORD) { fs.writeFileSync(path.join(root, 'js/landing-demo.js'), file()); console.log('js/landing-demo.js written'); process.exit(0); }

const html = read('index.html'), text = html.replace(/<[^>]+>/g, '');
const ID = new Function(read('js/landing.js').match(/const ID_TEXT\s*=\s*\{[\s\S]*?\n\};/)[0] + 'return ID_TEXT;')();
const inner = key => { const m = new RegExp(`data-i="${key}"[^>]*>([\\s\\S]*?)</(?:b|span|p|li|h\\d|a|button|summary|div|figcaption|dt|dd)>`).exec(html); return m && m[1]; };
t('the console on the landing page prints what the game prints', () => read('js/landing-demo.js') === file());
t('every refusal quoted on the page is a real one', () => {
  const R = [['netbringup', ['ip link set eth0 up'], 'RTNETLINK answers: Operation not permitted'],
    ['deploy', ['sudo apt install nginx', 'curl http://localhost'], 'curl: (7) Failed to connect to localhost port 80 after 0 ms: Connection refused'],
    ['service', ['sudo sed -i s/worker.py/worker.sh/ /etc/systemd/system/queue-worker.service', 'sudo systemctl start queue-worker'], "queue-worker.service changed on disk. Run 'systemctl daemon-reload' to reload units."],
    ['sshkeys', ['connect web-01', "sudo sed -i 's/^PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config", 'sudo systemctl restart ssh', 'connect laptop', 'ssh-keygen -t ed25519', 'ssh-copy-id ops@10.10.20.10'], 'ops@10.10.20.10: Permission denied (publickey).']];
  const bad = R.filter(([lab, cmds, msg]) => { const g = fresh(); g.lab(lab); return !g.seq(cmds).pop().includes(msg) || !html.includes(esc(msg)); }); return bad.length === 0 || bad; });
t('the hint example is the real one', () => { const g = fresh(); g.lab('vlans'); SOL.vlans.slice(0, SOL.vlans.findIndex(c => /gi0\/1/.test(c))).forEach(g.run); g.run('end'); const o = g.seq(['hint', 'hint', 'hint']).join('\n').split('\n').map(s => s.trim()).filter(s => s && !/^hint \d|^type hint/.test(s)); const miss = o.filter(l => !html.includes(esc(l))); return o.length > 4 && miss.length === 0 || { miss, o }; });
t('the roadmap lists every lab, in order, with its real title in both languages', () => { const g = fresh(); const M = JSON.parse(g.ev('JSON.stringify(MISSIONS.map(m=>[m.id,m.title,LAB_ID[m.id].title]))')); const ids = [...html.matchAll(/data-lab="([^"]+)"><a href="play\.html#([^"]+)"/g)]; if (ids.length !== M.length) return ids.length; return M.every(([id, en, idn], i) => ids[i][1] === id && ids[i][2] === id && inner('n_' + id) === esc(en) && ID['n_' + id] === esc(idn)); });
/* "What you'll learn": solution steps that run before the commands shown (99 = the whole solution); the lab is the one the example links to */
const BEFORE = { linux: 0, ubuntu: 0, bash: 0, systemd: 4, router: 99, switch: 6, nginx: 4, openssl: 1, ssh: 0, firewall: 5, fail2ban: 3, git: 5, pytest: 1, docker: 2, k8s: 6, terraform: 2, prometheus: 0, grafana: 0, alertmanager: 99 };
const TECH = [...html.matchAll(/<article class="tech [^"]*" id="t-([^"]+)">([\s\S]*?)<\/article>/g)].map(m => ({ id: m[1], body: m[2], lab: (/play\.html#(\w+)/.exec(m[2]) || [])[1], pre: (/<pre>([\s\S]*?)<\/pre>/.exec(m[2]) || [])[1] || '' }));
t('every example under "What you\'ll learn" is what the game answers', () => {
  const plain = s => s.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'), same = s => s.replace(/=> [\d.]+ @\[\d+\]/, '=> n').replace(/\r/g, '').trimEnd();   // a measured value changes every run
  const bad = []; TECH.forEach(({ id, lab, pre }) => {
    const g = fresh(); g.lab(lab); SOL[lab].slice(0, BEFORE[id]).forEach(x => typeof x === 'string' ? g.run(x) : g.nano(x.nano, x.from, x.to)); let real = null, at = 0, n = 0;
    pre.split('\n').forEach(raw => { const l = plain(raw);
      if (raw.startsWith('<b>')) { const m = /^(\$|(?:R|SW)\d\S*#) (.+)$/.exec(l), p = g.ev('promptStr()').trim(); if (!m || (m[1] !== '$' && m[1] !== p) || (m[1] === '$') !== /\$$/.test(p)) return bad.push(id + ': prompt ' + l + ' / ' + p); n++; real = g.run(m[2]).split('\n').map(same); at = 0; return; }
      if (l === '…') return; const i = real.indexOf(same(l), at); if (i < 0) bad.push(id + ': ' + l); else at = i + 1; });
    if (!n) bad.push(id + ': no command'); });
  return TECH.length === Object.keys(BEFORE).length && !bad.length || { n: TECH.length, bad }; });
t('every logo has a name, its own movement, and an example that names a real lab', () => { const css = read('css/landing-motion.css'), g = fresh(), labs = JSON.parse(g.ev('JSON.stringify(MISSIONS.map(m=>m.id))')); const logos = [...html.matchAll(/<li><a href="#t-([^"]+)"><svg class="lg lg-([\w]+)[^>]*>([\s\S]*?)<\/svg><span>([^<]+)<\/span>/g)];
  const bad = logos.filter(([, id, cls, shape, name]) => id !== cls || !/<path[^>]+d="/.test(shape) || !css.includes('.play.lg-' + id) || !TECH.some(x => x.id === id && labs.includes(x.lab) && x.body.includes(`<h3>${name}</h3>`) && x.body.includes(`data-i="n_${x.lab}"`))).map(m => m[1]); return logos.length === TECH.length && !bad.length || { logos: logos.length, bad }; });
t('every text exists in both languages', () => { const keys = [...new Set([...html.matchAll(/data-i="([^"]+)"/g)].map(m => m[1]))], miss = keys.filter(k => !ID[k]), extra = Object.keys(ID).filter(k => !keys.includes(k) && !/^js_/.test(k)); return !miss.length && !extra.length || { miss, extra }; });
t('every track button starts at the first lab of its track', () => { const go = [...html.matchAll(/class="btn go" href="play\.html#([^"]+)"/g)].map(m => m[1]), first = [...html.matchAll(/class="cabinet">\s*<li data-lab="([^"]+)"/g)].map(m => m[1]); return go.length === 4 && go.join() === first.join() || { go, first }; });
t('the deploy workflow publishes everything the two pages load', () => { const cp = /cp -r (.+) _site\//.exec(read('.github/workflows/deploy-pages.yml')); if (!cp) return 'no copy step'; const sent = cp[1].split(' '); const used = [...(html + read('play.html')).matchAll(/(?:src|href)="([^"#:]+)(?:#[^"]*)?"/g)].map(m => m[1]), bad = [...new Set(used)].filter(f => { const p = f.split('/'); return !sent.includes(p[0]) || !p.every((x, i) => fs.readdirSync(path.join(root, ...p.slice(0, i))).includes(x)); }); return used.length > 20 && !bad.length || bad; });
t('the numbers on the page are the numbers of the game', () => { const g = fresh(); return g.ev('MISSIONS.length') === 34 && /\b34 labs\b/.test(text) && g.ev('INCIDENTS.length') === 11 && /\b11 incidents\b/.test(text); });
t('all local links and files exist', () => { const bad = [...html.matchAll(/(?:src|href)="([^"#]+)(#[^"]*)?"/g)].map(m => m[1]).filter(f => !/^(https?:|data:)/.test(f) && !fs.existsSync(path.join(root, f))); const anchors = [...html.matchAll(/href="#([^"]+)"/g)].map(m => m[1]).filter(a => !html.includes(`id="${a}"`)); return !bad.length && !anchors.length || { bad, anchors }; });
t('links open the right lab, sandbox, and leave other progress alone', () => { const g = fresh(); g.lab('harden'); g.run('sudo ufw allow 22'); const a = reload(g, '#monitoring'), b = reload(g, '#sandbox'), c = reload(g, '#nope'), d = reload(a), e = reload(a, '#harden'); return a.ev('M().id') === 'monitoring' && b.ev('world.mode') === 'sandbox' && c.ev('M().id') === 'harden' && d.ev('M().id') === 'monitoring' && e.done('allow22') && ![a, b, c, d, e].some(x => x.errors.length); });
t('a language chosen on the landing page is a valid save for the game', () => { const { load } = require('./harness'); const g = load(root, { 'rackroom.save.v1': '{"v":2,"lang":"id"}' }); g.ev('boot()'); return g.ev('LANG') === 'id' && g.ev('M().id') === 'orientation' && g.ev('world.xp') === 0 && !g.errors.length; });
/* js/embed.js: the engine behind the terminal on the landing page */
const embed = () => { const { load } = require('./harness'); const g = load(root, { 'rackroom.save.v1': '{"v":2,"xp":25,"completed":["orientation"],"awards":{"orientation:pwd":25},"lang":"en"}' }); g.ev('embedMode()'); g.call = (f, ...a) => JSON.parse(g.ev(`JSON.stringify(${f}(${a.map(x => JSON.stringify(x)).join(',')}))`)); return g; };
t('every scene on the page can be solved with its suggested commands, and is not solved before', () => {
  const PREP = new Function(read('js/landing-console.js').match(/const PREP=\{.*\};/)[0] + 'return PREP;')(); const g = embed();
  return SCENES.map(([lab, prep, shown, run]) => { if (JSON.stringify(PREP[lab] || []) !== JSON.stringify(prep)) return lab + ' prep differs'; const a = g.call('embedLoad', lab, [...prep, ...shown], 'en'); return !a.solved && run.map(c => g.call('embedRun', c)).pop().solved ? '' : lab; }).filter(Boolean).join() || true; });
t('the embedded engine answers free typing, reports clear, and never opens the editor', () => { const g = embed(); g.call('embedLoad', 'netbringup', [], 'id'); const txt = r => r.lines.map(l => l.t || l.r.map(x => x[0]).join('')).join('\n'); const ls = txt(g.call('embedRun', 'ls')), bad = txt(g.call('embedRun', 'nosuchcmd')), clr = g.call('embedRun', 'clear'), ed = txt(g.call('embedRun', 'nano x')); return /README/.test(ls) && /command not found/.test(bad) && clr.cleared && clr.lines.length === 0 && /cat/.test(ed) && !g.ev('world.editor.open') || { ls, bad, clr, ed }; });
t('the embedded engine leaves the save and the stored labs alone', () => { const g = embed(), before = JSON.stringify(g.store); g.call('embedLoad', 'incident', [], 'id'); SOL.incident.forEach(c => typeof c === 'string' && g.call('embedRun', c)); g.ev('persist();save()'); return JSON.stringify(g.store) === before && !g.errors.length; });
t('names typed by a visitor stay text in the network map', () => { const g = embed(); g.call('embedLoad', 'vlans', [], 'en'); ['configure terminal', 'hostname <img/src=x>'].forEach(c => g.call('embedRun', c)); return !/<img/.test(g.call('embedRun', 'end').svg); });
t('console line classes do not collide with the boxes around them', () => { const css = read('css/landing.css') + read('css/landing-motion.css'), bad = ['out', 'ok', 'err', 'warn', 'info', 'sys', 'cmd'].filter(c => new RegExp('(^|[{},])\\s*\\.' + c + '\\s*[{,]', 'm').test(css.replace(/\/\*[\s\S]*?\*\//g, ''))); return !bad.length || bad; });
end();
