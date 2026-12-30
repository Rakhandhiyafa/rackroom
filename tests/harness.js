/* Headless loader: runs the real browser scripts in a Node vm with a tiny DOM shim.
   No dependencies. The script list is read from play.html (index.html in the original version), so tests always load
   exactly what the page loads. */
"use strict";
const fs = require('fs'), path = require('path'), vm = require('vm');

const strip = h => String(h).replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

class El {
  constructor(tag) { this.tagName = String(tag || 'div').toUpperCase(); this.children = []; this._t = ''; this._h = null; this.className = ''; this.dataset = {}; this.attrs = {}; this.on = {}; this._q = {}; this.value = ''; this.disabled = false; this.hidden = false; this.open = false; this.parentNode = null;
    this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } };
    const self = this;
    this.classList = {
      add(...c) { const s = new Set(self.className.split(/\s+/).filter(Boolean)); c.forEach(x => s.add(x)); self.className = [...s].join(' '); },
      remove(...c) { self.className = self.className.split(/\s+/).filter(x => x && !c.includes(x)).join(' '); },
      contains(c) { return self.className.split(/\s+/).includes(c); },
      toggle(c, f) { const on = f === undefined ? !this.contains(c) : !!f; on ? this.add(c) : this.remove(c); return on; }
    }; }
  get childNodes() { return this.children; }
  get firstChild() { return this.children[0] || null; }
  get lastElementChild() { return this.children[this.children.length - 1] || null; }
  get textContent() { return this.children.length ? this.children.map(c => c.textContent).join('') : this._h !== null ? strip(this._h) : this._t; }
  set textContent(v) { this.children = []; this._h = null; this._t = v == null ? '' : String(v); }
  get innerHTML() { return this._h || ''; }
  set innerHTML(v) { this.children = []; this._t = ''; this._h = String(v); }
  appendChild(c) { this.children.push(c); c.parentNode = this; return c; }
  append(...cs) { cs.forEach(c => this.appendChild(typeof c === 'string' ? Object.assign(new El('#text'), { _t: c }) : c)); }
  replaceChildren(...cs) { this.children = []; this._h = null; this._t = ''; this.append(...cs); }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(c => c !== this); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); }
  querySelector(s) { return this._q[s] = this._q[s] || new El('div'); }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0 }; }
  getContext() { return new Proxy({}, { get: (t, k) => k in t ? t[k] : (k === 'measureText' ? () => ({ width: 10 }) : /^create.*Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => (t[k] = v, true) }); }
  focus() {} blur() {} click() { if (this.onclick) this.onclick({ preventDefault() {} }); } scrollIntoView() {} showModal() { this.open = true; } close() { this.open = false; }
  animate() { return { finished: Promise.resolve(), cancel() {}, set onfinish(f) {} }; }
}

function load(root, store = {}, hash = '') {
  const page = fs.existsSync(path.join(root, 'play.html')) ? 'play.html' : 'index.html', html = fs.readFileSync(path.join(root, page), 'utf8');
  const files = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  const byId = {}, errors = [];
  const document = {
    documentElement: new El('html'), body: new El('body'), on: {}, hidden: false, activeElement: null,
    querySelector: s => byId[s] = byId[s] || new El('div'), getElementById: s => byId['#' + s] = byId['#' + s] || new El('div'),
    querySelectorAll: () => [], createElement: t => new El(t), createElementNS: (n, t) => new El(t),
    addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); }
  };
  const queue = [];
  const sandbox = {
    location: { hash, pathname: '/play.html', search: '' }, history: { replaceState() { sandbox.location.hash = ''; } },
    document, console: { log() {}, warn() {}, error: e => errors.push(e) }, navigator: { language: 'en-US', clipboard: { writeText: async () => {} } },
    localStorage: { getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    setTimeout: f => { queue.push(f); return queue.length; }, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    confirm: () => true, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1440, innerHeight: 900, getSelection: () => ({ toString: () => '' }), addEventListener() {}, Blob: class {}, URL: { createObjectURL: () => '', revokeObjectURL() {} }
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  const ev = code => vm.runInContext(code, ctx);
  ev("if(typeof CLOUD!=='undefined'){ CLOUD.url=''; CLOUD.key=''; }");   // the tests never depend on the site's own config; account.js sets its own
  const output = () => byId['#output'] = byId['#output'] || new El('div');
  const g = {
    ev, store, errors, output, el: s => document.querySelector(s), files,
    flush() { let n = 0; while (queue.length && n++ < 500) queue.shift()(); },
    lab(id) { ev(`loadMission(MISSIONS.findIndex(m=>m.id===${JSON.stringify(id)}))`); },
    run(cmd) { const n = output().children.length; ev(`runCommand(${JSON.stringify(cmd)})`); return output().children.slice(n + 1).map(c => c.textContent).join('\n'); },
    seq(cmds) { return cmds.map(c => g.run(c)); },
    done(id) { return ev(`!!MISSIONS[world.current].objectives.find(o=>o.id===${JSON.stringify(id)}).check()`); },
    all() { return ev('MISSIONS[world.current].objectives.every(o=>!!o.check())'); },
    /* edit the open nano buffer, save it, leave */
    nano(open, from, to) { g.run(open); const a = byId['#ed-area'] = byId['#ed-area'] || new El('textarea'); a.value = from === null ? to : a.value.replace(from, to); ev('editorWrite()'); ev('closeEditor()'); }
  };
  return g;
}
module.exports = { load };
