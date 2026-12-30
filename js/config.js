/* ============================================================================
   rackroom — accounts (optional). Leave url and key empty and the site has no
   accounts and sends nothing anywhere. How to fill this in: docs/ACCOUNTS.md

   key is the PUBLISHABLE key (sb_publishable_…). It is meant to be public; the
   rules in supabase/schema.sql protect the data. Never put a secret key here.
============================================================================ */
"use strict";
const CLOUD={
  url:'https://ydgfxmdxgtbiywksirbf.supabase.co',
  key:'sb_publishable_AtsAJbsuFKGsfivQC0JHsQ_bc9DZL76',            // the publishable key; public on purpose
  providers:['github'],       // the ones switched on in Supabase → Authentication → Sign In / Providers
  region:'Singapore (ap-southeast-1)',                           // where the database is, shown on the privacy page, such as 'Singapore'
  contact:'rakhandhiya.7@gmail.com'                           // the address people can write to, shown on the privacy page
};
