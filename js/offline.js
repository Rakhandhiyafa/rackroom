/* rackroom — starts the service worker (sw.js) on the published site. Local copies and the
   hidden engine frame on the landing page do without it. */
"use strict";
if(typeof navigator!=='undefined'&&navigator.serviceWorker&&location.protocol==='https:'&&window.parent===window) window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
