/* ============================================================================
   rackroom — talks to Supabase: signing in, the session, and calling the
   functions of supabase/schema.sql. Plain fetch, no library. Used by the game
   (account.js) and the admin page (admin.js).
   Signing in is OAuth with PKCE: the code that comes back in the address only
   works together with a secret that never left this browser.
============================================================================ */
"use strict";
const Cloud=(()=>{
  const SES='rackroom.session.v1', VER='rackroom.pkce', GOTO='rackroom.goto', NAMES={github:'GitHub',google:'Google',gitlab:'GitLab',azure:'Microsoft',discord:'Discord'};
  const get=k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } }, put=(k,v)=>{ try{ if(v===null) localStorage.removeItem(k); else localStorage.setItem(k,v); }catch(e){} };
  const base=()=>CLOUD.url.replace(/\/+$/,''), on=()=>/^https?:\/\/[^/]+/.test(CLOUD.url)&&!!CLOUD.key;
  const canSignIn=()=>on()&&/^https?:$/.test(location.protocol)&&!!(window.crypto&&crypto.subtle);
  const session=()=>{ try{ const s=JSON.parse(get(SES)); return s&&s.access_token&&s.user&&s.user.id?s:null; }catch(e){ return null; } };
  const fail=(code,status)=>Object.assign(new Error(code),{code,status:status||0});
  async function post(path,body,token,keepalive){
    let r; try{ r=await fetch(base()+path,{method:'POST',keepalive:!!keepalive,headers:{apikey:CLOUD.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}); }catch(e){ throw fail('offline'); }
    const text=await r.text(); let j=null; try{ j=text?JSON.parse(text):null; }catch(e){} if(!r.ok) throw fail(r.status>=500||r.status===429?'busy':'refused',r.status); return j;
  }
  function keep(j){
    if(!j||!j.access_token||!j.refresh_token||!j.user||!j.user.id) throw fail('refused'); const m=j.user.user_metadata||{}, str=v=>typeof v==='string'?v.slice(0,120):'';
    const s={access_token:j.access_token,refresh_token:j.refresh_token,until:Date.now()+(+j.expires_in||3600)*1000,user:{id:j.user.id,email:str(j.user.email),name:str(m.full_name)||str(m.name)||str(m.user_name)||str(j.user.email).split('@')[0]}};
    put(SES,JSON.stringify(s)); return s;
  }
  /* a token that is good for another minute; a renewal works once, so two calls or two tabs must not do it at the same time */
  let renewing=null;
  const fresh=s=>s&&s.until-Date.now()>60000;
  async function token(){
    if(!session()) return null; if(fresh(session())) return session().access_token;
    const renew=async()=>{ const s=session(); if(!s) return null; if(fresh(s)) return s.access_token;
      try{ return keep(await post('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh_token})).access_token; }catch(e){ if(e.code==='refused'){ put(SES,null); throw fail('expired'); } throw e; } };
    return renewing=renewing||Promise.resolve(navigator.locks?navigator.locks.request('rackroom-session',renew):renew()).finally(()=>{ renewing=null; });
  }
  const b64=u=>btoa(String.fromCharCode(...u)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return {
    on, canSignIn, get, put, user:()=>on()&&session()?session().user:null, label:p=>NAMES[p]||p,
    /* to: a page to come back to instead of this one, such as play.html#acl. The part after # waits in this tab, because the trip drops it */
    async signIn(provider,to){
      const [page,part]=(to||'').split('#'); try{ if(part) sessionStorage.setItem(GOTO,part); else sessionStorage.removeItem(GOTO); }catch(e){}
      const v=[...crypto.getRandomValues(new Uint8Array(48))].map(n=>n.toString(16).padStart(2,'0')).join(''); put(VER,v);
      const hash=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))));
      location.assign(`${base()}/auth/v1/authorize?provider=${encodeURIComponent(provider)}&redirect_to=${encodeURIComponent(page?new URL(page,location.href).href:location.origin+location.pathname)}&code_challenge=${hash}&code_challenge_method=s256`);
    },
    /* the lab someone was on the way to when they signed in */
    goto(){ if(!/[?&](code|error)=/.test(location.search||'')) return ''; try{ const g=sessionStorage.getItem(GOTO); sessionStorage.removeItem(GOTO); return g||''; }catch(e){ return ''; } },
    /* back from the provider: 'in', 'failed', or '' when this page load is not a return */
    async finish(){
      const q=new URLSearchParams(location.search||''), code=q.get('code'), v=get(VER); if(!on()||!v||!(code||q.get('error'))) return '';
      put(VER,null); ['code','error','error_code','error_description','sb_flow_id','state'].forEach(k=>q.delete(k)); const rest=q.toString(); history.replaceState(null,'',location.pathname+(rest?'?'+rest:'')+location.hash);
      if(!code) return 'failed'; try{ keep(await post('/auth/v1/token?grant_type=pkce',{auth_code:code,code_verifier:v})); return 'in'; }catch(e){ return 'failed'; }
    },
    /* calls a database function as the signed-in player, or as nobody */
    async rpc(name,args,opt={}){ if(!on()) throw fail('off'); const s=session(), k=opt.now?(fresh(s)?s.access_token:null):await token(); return post('/rest/v1/rpc/'+name,args||{},k,opt.now); },
    async signOut(){ const s=session(); put(SES,null); if(s) await post('/auth/v1/logout?scope=local',{},s.access_token).catch(()=>{}); }
  };
})();
