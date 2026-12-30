/* Accounts: sign-in, sync between devices, lab counting, and what happens without a config or a connection. The server is a small stand-in. */
"use strict";
const fs = require('fs'), path = require('path'), { webcrypto, createHash } = require('crypto'); const { fresh, t, end } = require('./kit');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), sql = read('supabase/schema.sql');
const J = x => JSON.parse(JSON.stringify(x)), later = () => new Promise(r => setTimeout(r, 15));
/* answers like Supabase: PKCE codes work once, refresh tokens work once, functions need the right role */
function server() {
  const S = { codes: {}, saves: {}, admins: [], pings: [], forgot: [], tokens: {}, refresh: {}, users: { ana: { id: 'ana', email: 'ana@x.test', user_metadata: { full_name: 'Ana <b>' } }, beni: { id: 'beni', email: 'beni@x.test', user_metadata: {} } }, down: false, calls: [], n: 0, life: 3600 };
  const session = u => { const a = 'at' + ++S.n, r = 'rt' + S.n; S.tokens[a] = u; S.refresh[r] = u; return { access_token: a, refresh_token: r, expires_in: S.life, user: S.users[u] }; };
  S.fetch = async (url, o) => {
    const u = new URL(url), b = JSON.parse(o.body), me = S.tokens[(o.headers.Authorization || '').slice(7)]; S.calls.push(u.pathname + u.search); if (S.down) throw Error('net'); const say = (status, x) => ({ ok: status < 300, status, text: async () => x === undefined ? '' : JSON.stringify(x) });
    if (o.headers.apikey !== 'sb_publishable_x') return say(401, {}); if (o.headers.Authorization && !me) return say(401, {});
    if (u.search === '?grant_type=pkce') { const c = S.codes[b.auth_code]; delete S.codes[b.auth_code]; return c && createHash('sha256').update(b.code_verifier).digest('base64url') === c.challenge ? say(200, session(c.user)) : say(400, {}); }
    if (u.search === '?grant_type=refresh_token') { const w = S.refresh[b.refresh_token]; delete S.refresh[b.refresh_token]; return w ? say(200, session(w)) : say(400, {}); }
    if (u.pathname === '/auth/v1/logout') { return say(204); }
    const fn = u.pathname.replace('/rest/v1/rpc/', ''); if (fn === 'rr_ping') { S.pings.push([me || null, b.p_visit, b.p_lab, b.p_done]); return say(204); } if (fn === 'rr_forget') { S.forgot.push(b.p_visit); return say(204); }
    if (!me) return say(401, {}); if (fn === 'rr_me') return say(200, { save: S.saves[me] || null, admin: S.admins.includes(me) }); if (fn === 'rr_save') { S.saves[me] = b.p_save; return say(204); } if (fn === 'rr_delete_me') { delete S.saves[me]; delete S.users[me]; return say(204); } return say(404, {});
  };
  return S;
}
function device(S, store = {}, o = {}) {
  const g = fresh(store), w = g.ev('globalThis'); w.gone = [];
  Object.assign(w, { fetch: S.fetch, crypto: webcrypto, btoa, TextEncoder, URLSearchParams, Uint8Array }); Object.assign(w.location, { protocol: o.protocol || 'https:', origin: 'https://game.test', search: o.search || '', assign: u => w.gone.push(u) });
  g.ev(o.off ? "CLOUD.url='';CLOUD.key=''" : "CLOUD.url='https://db.test/';CLOUD.key='sb_publishable_x'"); if (o.before) g.ev(o.before); g.ev('boot()'); g.w = w; g.settle = async () => { for (let i = 0; i < 6; i++) await later(); return g; }; return g;
}
/* the whole trip: button, provider, and back with a code */
async function signIn(S, user, store = {}) { const a = device(S, store); await a.settle(); a.ev("Cloud.signIn('github')"); await a.settle(); const q = new URL(a.w.gone[0]).searchParams; S.codes['c' + user] = { user, challenge: q.get('code_challenge') }; const b = device(S, a.store, { search: '?code=c' + user }); await b.settle(); b.trip = a.w.gone[0]; return b; }
const finish = (g, ...ids) => ids.forEach(id => g.ev(`world.completed.add('${id}');MISSIONS.find(m=>m.id==='${id}').objectives.forEach(o=>{world.awards['${id}:'+o.id]=25});syncXP();save()`)), has = g => g.ev('[...world.completed].sort().join()');
const sync = async g => { g.ev('syncAccount()'); await g.settle(); };

(async () => {
  const R = {};
  { const S = server(), g = device(S, {}, { off: true }); await g.settle(); finish(g, 'orientation'); await g.settle(); g.flush(); R.off = [S.calls.length, g.ev("!$('#accBtn').textContent"), g.errors.length]; }
  { const S = server(), g = await signIn(S, 'ana'); R.trip = g.trip; R.name = g.ev('Cloud.user().name'); R.state = g.ev('ACC.state'); R.saved = !!S.saves.ana; R.verifier = 'rackroom.pkce' in g.store; }
  { const S = server(), guest = device(S); await guest.settle(); finish(guest, 'orientation'); S.saves.ana = { v: 2, epoch: 0, completed: ['router'], awards: {}, exams: { NetEng: { time: 100, at: 5 } }, log: {}, pager: { score: 900 }, xp: 0 }; const g = await signIn(S, 'ana', guest.store); R.merge = [has(g), S.saves.ana.completed.join(), g.ev('world.pagerBest.score'), g.ev('world.exams.NetEng.time')];
    const two = await signIn(S, 'ana'); R.second = has(two); finish(two, 'acl'); two.flush(); await two.settle(); await sync(g); R.follow = has(g); const n = S.calls.filter(c => /rr_save/.test(c)).length; await sync(g); R.quiet = S.calls.filter(c => /rr_save/.test(c)).length - n;
    /* wiping on one device reaches the other and does not come back */
    g.ev('wipeProgress();save();accountReset()'); await g.settle(); R.wiped = [has(g), S.saves.ana.completed.length]; await sync(two); R.wiped.push(has(two)); finish(two, 'vlans'); await sync(two); await sync(g); R.after = has(g); }
  { const S = server(), g = await signIn(S, 'ana'); finish(g, 'orientation'); await sync(g); g.ev('leaveAccount()'); await g.settle(); R.left = [g.ev('Cloud.user()'), has(g)]; const b = await signIn(S, 'beni', g.store); R.other = [b.ev('ACC.state'), S.saves.beni === undefined, b.ev("$('#accDlg').open")]; b.ev("$('#accUse').onclick()"); await b.settle(); R.replaced = [has(b), S.saves.beni.completed.length, S.saves.ana.completed.join(), b.ev('ACC.state')]; }
  { const S = server(), g = await signIn(S, 'ana'); S.down = true; finish(g, 'orientation'); await sync(g); R.offline = [g.ev('ACC.state'), has(g)]; g.ev('leaveAccount()'); await g.settle(); R.noleave = g.ev('!!Cloud.user()'); S.down = false; await sync(g); R.back = [g.ev('ACC.state'), S.saves.ana.completed.join()]; }
  { const S = server(); S.life = 30; const g = await signIn(S, 'ana'); const n = S.calls.filter(c => /refresh/.test(c)).length; await sync(g); R.refresh = [n > 0, g.ev('ACC.state')]; S.refresh = {}; await sync(g); R.expired = [g.ev('ACC.state'), g.ev('Cloud.user()')]; }
  { const S = server(), g = device(S); await g.settle(); g.ev("Cloud.signIn('github')"); await g.settle(); const bad = device(S, g.store, { search: '?code=stolen' }); await bad.settle(); R.badcode = [bad.ev('ACC.state'), bad.ev('Cloud.user()')]; const no = device(S, {}, { search: '?code=x' }); await no.settle(); R.nocode = S.calls.filter(c => /pkce/.test(c)).length; const f = device(S, {}, { protocol: 'file:' }); await f.settle(); R.file = f.ev('Cloud.canSignIn()'); }
  { const S = server(), g = device(S); await g.settle(); g.lab('router'); finish(g, 'router'); await g.settle(); R.pings = S.pings.map(p => [p[0], p[2], p[3]]); R.oneId = new Set(S.pings.map(p => p[1])).size; const v = S.pings[0][1], n = S.pings.length; g.ev("$('#accCount').onchange({target:{checked:false}})"); g.lab('acl'); g.ev('save()'); await g.settle(); R.stop = [S.pings.length - n, S.forgot.join() === v, 'rackroom.visit' in g.store];
    const p = device(S, {}, { before: 'navigator.globalPrivacyControl=true' }); await p.settle(); p.ev('save()'); await p.settle(); R.gpc = S.pings.length - n; }
  { const S = server(), g = await signIn(S, 'ana'); finish(g, 'orientation'); await sync(g); g.ev("$('#accDelete').onclick();$('#askOk').onclick()"); await g.settle(); R.del = [S.saves.ana === undefined, g.ev('Cloud.user()'), has(g), Object.keys(g.store).filter(k => /session|owner|visit/.test(k)).length]; }
  { const S = server(); S.saves.ana = { completed: ['nope', 5, 'router'], awards: { 'router:x': 1e9, __proto__: 1 }, exams: 'x', log: [], pager: { score: 9e9 }, epoch: 'x' }; const g = await signIn(S, 'ana'); R.junk = [has(g), g.ev('world.xp'), g.ev('world.pagerBest'), g.ev('ACC.state')]; }
  const is = (n, a, b) => t(n, () => JSON.stringify(a) === JSON.stringify(b) || { got: J(a), want: b });

  is('without a config nothing is sent and no button shows', R.off, [0, true, 0]);
  t('signing in goes to the provider with a PKCE challenge, never the secret', () => { const u = new URL(R.trip), q = u.searchParams; return u.origin + u.pathname === 'https://db.test/auth/v1/authorize' && q.get('provider') === 'github' && q.get('redirect_to') === 'https://game.test/play.html' && q.get('code_challenge_method') === 's256' && /^[\w-]{43}$/.test(q.get('code_challenge')) || R.trip; });
  is('back from the provider: signed in, saved, the one-time secret removed', [R.name, R.state, R.saved, R.verifier], ['Ana <b>', 'ok', true, false]);
  is('guest progress and account progress are merged on both sides', R.merge, ['orientation,router', 'orientation,router', 900, 100]);
  is('a second device gets it, and later work travels both ways', [R.second, R.follow], ['orientation,router', 'acl,orientation,router']); is('nothing changed, nothing sent', R.quiet, 0);
  is('wiping reaches the account and the other device', R.wiped, ['', 0, '']); is('progress after a wipe is kept', R.after, 'vlans');
  is('signing out keeps the progress in the browser', R.left, [null, 'orientation']); is("someone else's progress is not mixed in", R.other, ['other', true, true]); is('replacing it leaves the first account alone', R.replaced, ['', 0, 'orientation', 'ok']);
  is('offline: play goes on and signing out waits', [...R.offline, R.noleave], ['offline', 'orientation', true]); is('back online it is sent', R.back, ['ok', 'orientation']);
  is('an old session is renewed', R.refresh, [true, 'ok']); is('a session that cannot be renewed ends clearly', R.expired, ['expired', null]);
  is('a wrong code signs nobody in', R.badcode, ['failed', null]); is('a code nobody asked for is never sent', R.nocode, 1); is('no sign-in from a folder', R.file, false);
  is('labs are counted once when opened and once when finished', [R.pings.filter(p => p[1] === 'router'), R.oneId], [[[null, 'router', false], [null, 'router', true]], 1]); is('switching counting off stops it and deletes what was counted', R.stop, [0, true, false]); is('Global Privacy Control is respected', R.gpc, 0);
  is('deleting the account keeps only the progress in this browser', R.del, [true, null, 'orientation', 0]); is('nonsense from the server is dropped', R.junk, ['router', 100, null, 'ok']);
  t('every table is closed and every function names its search path', () => { const T = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map(m => m[1]), F = [...sql.matchAll(/create or replace function public\.(\w+)[\s\S]*?\$\$/g)]; const rev = sql.match(/revoke all on public\.[^;]+/)[0]; return T.length === 4 && T.every(x => new RegExp(`alter table public\\.${x} +enable row level security`).test(sql) && rev.includes('public.' + x)) && F.length === 6 && F.every(m => /security definer set search_path = ''/.test(m[0]) && sql.match(/revoke all on function[^;]+/)[0].includes(m[1])) && !/grant [^;]* on (table )?public\.rr_/.test(sql); });
  t('the scripts call only functions the database file creates', () => [...(read('js/account.js') + read('js/admin.js')).matchAll(/rpc\('(\w+)'/g)].every(m => sql.includes('function public.' + m[1] + '(')));
  t('no secret key in the config, and accounts are off until it is filled in', () => { const c = read('js/config.js'); return !/sb_secret_[A-Za-z0-9]|service_role|eyJ/.test(c) && (/url:'',/.test(c) ? /key:'',/.test(c) : /url:'https:\/\/[a-z0-9]+\.supabase\.co',/.test(c) && /key:'sb_publishable_[\w-]+',/.test(c)); });
  t('privacy and admin pages: every text exists in both languages, files exist', () => { const bad = []; for (const p of ['privacy', 'admin']) { const h = read(p + '.html'), js = read(`js/${p}.js`); for (const m of h.matchAll(/data-i="(\w+)"/g)) if (!new RegExp(`[{,\\s]${m[1]}:'`).test(js)) bad.push(p + ':' + m[1]); for (const m of h.matchAll(/(?:src|href)="((?:css|js|img)\/[^"]+|\w+\.html)"/g)) if (!fs.existsSync(path.join(root, m[1]))) bad.push(m[1]); } return !bad.length || bad; });
  end();
})();
