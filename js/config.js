/* ============================================================================
   rackroom — accounts (optional). Leave url and key empty and the site has no
   accounts and sends nothing anywhere. How to fill this in: docs/ACCOUNTS.md

   key is the PUBLISHABLE key (sb_publishable_…). It is meant to be public; the
   rules in supabase/schema.sql protect the data. Never put a secret key here.
============================================================================ */
"use strict";
const CLOUD={
  url:'',                              // https://abcdefgh.supabase.co
  key:'',                              // sb_publishable_…
  providers:['github','google'],       // the ones switched on in Supabase → Authentication → Sign In / Providers
  region:'',                           // where the database is, shown on the privacy page, such as 'Singapore'
  contact:''                           // the address people can write to, shown on the privacy page
};
