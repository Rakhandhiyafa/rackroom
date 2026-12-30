-- ============================================================================
-- rackroom: accounts and visits
-- Paste this file into Supabase → SQL Editor → Run. It is safe to run again.
--
-- The browser never touches a table. Row level security is on with no policy,
-- and every right on the tables is taken away, so the six functions below are
-- the only way in. Each works on the caller's own row, except rr_admin(), which
-- answers only people listed in rr_admins.
-- ============================================================================

create table if not exists public.rr_progress (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  save       jsonb not null,
  labs_done  int not null default 0,
  xp         int not null default 0,
  updated_at timestamptz not null default now()
);

-- one row per browser: a random number made by the game, no address, no device details
create table if not exists public.rr_visits (
  id         uuid primary key,
  user_id    uuid references auth.users (id) on delete cascade,
  lang       text,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);
create index if not exists rr_visits_user  on public.rr_visits (user_id);
create index if not exists rr_visits_first on public.rr_visits (first_seen);
create index if not exists rr_visits_last  on public.rr_visits (last_seen);

create table if not exists public.rr_visit_labs (
  visit     uuid not null references public.rr_visits (id) on delete cascade,
  lab       text not null,
  opened_at timestamptz not null default now(),
  done_at   timestamptz,
  primary key (visit, lab)
);

create table if not exists public.rr_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.rr_progress   enable row level security;
alter table public.rr_visits     enable row level security;
alter table public.rr_visit_labs enable row level security;
alter table public.rr_admins     enable row level security;
revoke all on public.rr_progress, public.rr_visits, public.rr_visit_labs, public.rr_admins from public, anon, authenticated;

-- the caller's saved progress
create or replace function public.rr_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'save',  (select p.save from public.rr_progress p where p.user_id = auth.uid()),
    'admin', exists (select 1 from public.rr_admins a where a.user_id = auth.uid()));
$$;

create or replace function public.rr_save(p_save jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); n int; x int;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_save is null or jsonb_typeof(p_save) <> 'object' or length(p_save::text) > 60000 then raise exception 'bad save' using errcode = '22023'; end if;
  n := case when jsonb_typeof(p_save -> 'completed') = 'array' then least(jsonb_array_length(p_save -> 'completed'), 500) else 0 end;
  x := case when jsonb_typeof(p_save -> 'xp') = 'number' then least(greatest((p_save ->> 'xp')::numeric, 0), 1000000)::int else 0 end;
  insert into public.rr_progress as p (user_id, save, labs_done, xp) values (me, p_save, n, x)
  on conflict (user_id) do update set save = excluded.save, labs_done = excluded.labs_done, xp = excluded.xp, updated_at = now();
end $$;

-- a browser opened or finished a lab; also works without an account
create or replace function public.rr_ping(p_visit uuid, p_lab text, p_done boolean default false, p_lang text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); owner uuid; known boolean;
begin
  if p_visit is null or p_lab is null or p_lab !~ '^[a-z0-9-]{2,30}$' then raise exception 'bad visit' using errcode = '22023'; end if;
  select true, v.user_id into known, owner from public.rr_visits v where v.id = p_visit;
  if known is null then
    -- a flood of invented visitors stops here instead of filling the database
    if (select count(*) from public.rr_visits v where v.first_seen > now() - interval '1 hour') >= 3000 then return; end if;
    delete from public.rr_visits v where v.user_id is null and v.last_seen < now() - interval '12 months';   -- as the privacy page promises
  elsif owner is not null and owner is distinct from me then return;             -- this browser number belongs to someone else's account
  end if;
  insert into public.rr_visits as v (id, user_id, lang) values (p_visit, me, case when p_lang in ('en', 'id') then p_lang end)
  on conflict (id) do update set last_seen = now(), user_id = coalesce(v.user_id, excluded.user_id), lang = coalesce(excluded.lang, v.lang);
  if (select count(*) from public.rr_visit_labs l where l.visit = p_visit) >= 80 and not exists (select 1 from public.rr_visit_labs l where l.visit = p_visit and l.lab = p_lab) then return; end if;
  insert into public.rr_visit_labs as l (visit, lab, done_at) values (p_visit, p_lab, case when p_done then now() end)
  on conflict (visit, lab) do update set done_at = coalesce(l.done_at, excluded.done_at);
end $$;

-- forget one browser; the game does not offer this, it is here for a request by email
create or replace function public.rr_forget(p_visit uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.rr_visits v where v.id = p_visit and (v.user_id is null or v.user_id = auth.uid());
$$;

-- deletes the caller's account; progress and visits go with it
create or replace function public.rr_delete_me() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  delete from auth.users u where u.id = auth.uid();
end $$;

-- everything the admin page shows
create or replace function public.rr_admin() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.rr_admins a where a.user_id = auth.uid()) then raise exception 'admins only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'totals', jsonb_build_object(
      'users',   (select count(*) from auth.users),
      'guests',  (select count(*) from public.rr_visits v where v.user_id is null),
      'week',    (select count(*) from public.rr_visits v where v.last_seen > now() - interval '7 days'),
      'done',    (select count(*) from public.rr_visit_labs l where l.done_at is not null)),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'n', d.n) order by d.day), '[]'::jsonb) from (
      select s.day::date as day, (select count(*) from public.rr_visits v where v.first_seen >= s.day and v.first_seen < s.day + interval '1 day') as n
      from generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') as s(day)) d),
    'labs', (select coalesce(jsonb_agg(jsonb_build_object('lab', q.lab, 'opened', q.opened, 'done', q.done)), '[]'::jsonb) from (
      select l.lab, count(*) as opened, count(l.done_at) as done from public.rr_visit_labs l group by l.lab) q),
    'users', (select coalesce(jsonb_agg(to_jsonb(q) order by q.seen desc), '[]'::jsonb) from (
      select coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', u.raw_user_meta_data ->> 'user_name') as name, u.email, u.raw_app_meta_data ->> 'provider' as provider, u.created_at as joined,
             greatest(u.created_at, u.last_sign_in_at, p.updated_at, (select max(v.last_seen) from public.rr_visits v where v.user_id = u.id)) as seen,
             coalesce(p.labs_done, 0) as labs, coalesce(p.xp, 0) as xp,
             (select l.lab from public.rr_visit_labs l join public.rr_visits v on v.id = l.visit where v.user_id = u.id order by greatest(l.opened_at, l.done_at) desc limit 1) as last_lab
      from auth.users u left join public.rr_progress p on p.user_id = u.id
      order by seen desc limit 2000) q));
end $$;

revoke all on function public.rr_me(), public.rr_save(jsonb), public.rr_ping(uuid, text, boolean, text), public.rr_forget(uuid), public.rr_delete_me(), public.rr_admin() from public, anon, authenticated;
grant execute on function public.rr_ping(uuid, text, boolean, text), public.rr_forget(uuid) to anon, authenticated;
grant execute on function public.rr_me(), public.rr_save(jsonb), public.rr_delete_me(), public.rr_admin() to authenticated;

-- After you have signed in to the game once, make yourself admin (put your own address in):
--   insert into public.rr_admins select id from auth.users where email = 'you@example.com';
