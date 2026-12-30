/* rackroom — language switch of the small pages (privacy, admin). It shares the choice with the game. */
"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], PAGE_SAVE='rackroom.save.v1';
let lang='en';
function pageLang(ID,after){
  const EN={}; $$('[data-i]').forEach(e=>{ EN[e.dataset.i]=e.innerHTML; }); const read=()=>{ try{ return JSON.parse(localStorage.getItem(PAGE_SAVE))||{}; }catch(e){ return {}; } };
  const show=l=>{ lang=l==='id'?'id':'en'; document.documentElement.lang=lang; $$('[data-i]').forEach(e=>{ e.innerHTML=(lang==='id'?ID:EN)[e.dataset.i]; }); $$('#lang button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===lang))); after(); };
  $$('#lang button').forEach(b=>{ b.onclick=()=>{ const s=read(); if(!s.v&&!s.completed) s.v=2; s.lang=b.dataset.lang; try{ localStorage.setItem(PAGE_SAVE,JSON.stringify(s)); }catch(e){} show(b.dataset.lang); }; });
  show(read().lang||((navigator.language||'').toLowerCase().startsWith('id')?'id':'en'));
}
