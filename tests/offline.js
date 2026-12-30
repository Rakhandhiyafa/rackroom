/* Offline use and installation: sw.js must store everything both pages load, and nothing that is missing. */
"use strict";
const fs = require('fs'), path = require('path'), vm = require('vm'); const { t, end } = require('./kit');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), pages = read('index.html') + read('play.html');
const FILES = eval(read('sw.js').match(/const FILES=(\[[\s\S]*?\]);/)[1]);
/* the worker in a small fake browser: net is what the server answers, null means no connection */
function worker(net) {
  const on = {}, stores = {}, key = r => { const u = new URL(typeof r === 'string' ? r : r.url, 'https://x.test/app/'); return u.origin === 'https://x.test' ? u.origin + u.pathname : u.href; };
  const cache = n => { const m = stores[n] = stores[n] || new Map(); return { put: async (r, res) => { m.set(key(r), res); }, match: async r => m.get(key(r)), addAll: async L => { for (const r of L) { const x = await g.fetch(r); if (!x.ok) throw Error('404 ' + r.url); m.set(key(r), x); } } }; };
  const g = { URL, Promise, Error, console, setTimeout: (f, ms) => setTimeout(f, ms / 100), Response: { error: () => ({ ok: false, failed: true }) }, Request: class { constructor(u) { this.url = new URL(u, 'https://x.test/app/').href; this.method = 'GET'; } }, caches: { open: async n => cache(n), keys: async () => Object.keys(stores), delete: async n => delete stores[n] } };
  g.fetch = async r => { const a = await g.net(key(r)); if (a === null) throw Error('offline'); const x = { ok: a !== 404, status: a === 404 ? 404 : 200, body: a, text: async () => String(a), clone() { return x; } }; return x; };
  g.net = net; g.self = { location: { origin: 'https://x.test' }, addEventListener: (k, f) => { on[k] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  vm.runInNewContext(read('sw.js'), g); const wait = async (k, e = {}) => { const W = []; let out; on[k]({ ...e, waitUntil: p => W.push(p), respondWith: p => { out = p; } }); const r = await out; await Promise.all(W); return r; };
  return { g, stores, start: () => wait('install').then(() => wait('activate')), get: (u, mode) => wait('fetch', { request: { url: new URL(u, 'https://x.test/app/').href, method: 'GET', mode } }) };
}
t('sw.js stores every local file the two pages load, and only files that exist', () => { const used = [...new Set([...pages.matchAll(/(?:src|href)="((?:css|js|img)\/[^"#]+)"/g)].map(m => m[1]))], miss = used.filter(f => !FILES.includes(f)), gone = FILES.filter(f => f !== './' && !fs.existsSync(path.join(root, f))); return !miss.length && !gone.length || { miss, gone }; });
t('the worker asks for the same fonts as the pages', () => { const u = read('sw.js').match(/const FONTS='([^']+)'/)[1]; return pages.split(`href="${u}"`).length === 3; });
t('the manifest points at real icons of the stated size', () => { const m = JSON.parse(read('manifest.webmanifest')); return m.icons.every(i => { const b = fs.readFileSync(path.join(root, i.src)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}` === i.sizes; }) && fs.existsSync(path.join(root, m.start_url)) && pages.split('rel="manifest"').length === 3; });
t('the link preview image is a JPEG and both pages get their tags', () => { const b = fs.readFileSync(path.join(root, 'img/share.jpg')), y = read('.github/workflows/deploy-pages.yml'); return b[0] === 0xff && b[1] === 0xd8 && /for page in index play/.test(y) && pages.split('\n<meta property="og:type"').length === 3; });
(async () => {
  const FONT = 'https://fonts.gstatic.com/s/a.woff2', up = u => u.startsWith('https://fonts.googleapis') ? `/* cyrillic */ @font-face{src:url(https://fonts.gstatic.com/s/c.woff2)}\n/* latin */ @font-face{src:url(${FONT})}` : 'v1 ' + u, R = {};
  const w = worker(up); w.stores['rackroom-old'] = new Map(); w.stores['other-app'] = new Map(); await w.start(); R.caches = Object.keys(w.stores).sort().join();
  w.g.net = u => 'v2 ' + u; R.fresh = (await w.get('play.html', 'navigate')).body;
  w.g.net = () => null; R.page = (await w.get('play.html?x=1', 'navigate')).body; R.script = (await w.get('js/app.js')).body; R.font = !!(await w.get(FONT)).body; R.none = (await w.get('nothing.png')).failed;
  w.g.net = () => new Promise(() => {}); R.slow = (await w.get('js/ui.js')).body;
  t('installing removes only our own old copies', () => R.caches === 'other-app,rackroom-v1' || R.caches);
  t('online, a new version wins and is stored', () => /^v2/.test(R.fresh) && /^v2/.test(R.page) || R);
  t('offline, pages, scripts and fonts come from the stored copy', () => /^v1/.test(R.script) && R.font && R.none === true || R);
  t('a server that never answers does not block the game', () => /^v1/.test(R.slow) || R);
  end();
})();
