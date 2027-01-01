-- Phone notifications. The app saves which devices want them, and the program in `sender` sends them.
create table woofflip_private.push_devices (
  id bigint generated always as identity primary key,
  user_id uuid not null references woofflip_private.profiles on delete cascade,
  -- The sender makes requests to this address, so only the known push services are accepted.
  endpoint text not null unique check (
    char_length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}$'),
  lang text not null check (lang ~ '^[a-z]{2}$'),
  -- A new device gets one message right away, so its owner sees that notifications work.
  greeted_at timestamptz,
  created_at timestamptz not null default now()
);
create index push_devices_user_idx on woofflip_private.push_devices (user_id, created_at desc);

-- The public key of the running sender. The app hides the switch while there is none.
create table woofflip_private.push_key (
  only_row boolean primary key default true check (only_row),
  key text not null check (key ~ '^[A-Za-z0-9_-]{80,100}$')
);

alter table woofflip_private.push_devices enable row level security;
alter table woofflip_private.push_key enable row level security;
revoke all on woofflip_private.push_devices, woofflip_private.push_key from anon, authenticated;

alter table woofflip_private.profiles add column last_push_at timestamptz;

-- For the app -------------------------------------------------------------

create function woofflip_private.get_push_key() returns text
language sql stable security definer set search_path = '' as $$
  select key from woofflip_private.push_key
$$;

create function woofflip_private.save_push(p_endpoint text, p_p256dh text, p_auth text, p_lang text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := woofflip_private.require_member();
begin
  -- A device belongs to whoever turned notifications on last.
  insert into woofflip_private.push_devices (user_id, endpoint, p256dh, auth, lang)
  values (uid, p_endpoint, p_p256dh, p_auth, p_lang)
  on conflict (endpoint) do update set user_id = uid, p256dh = excluded.p256dh, auth = excluded.auth,
    lang = excluded.lang, greeted_at = null, created_at = now();
  delete from woofflip_private.push_devices where user_id = uid and id not in (
    select id from woofflip_private.push_devices where user_id = uid order by created_at desc, id desc limit 10
  );
end $$;

create function woofflip_private.remove_push(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from woofflip_private.push_devices where endpoint = p_endpoint and user_id = auth.uid()
$$;

create function woofflip.get_push_key() returns text
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.get_push_key();
$$;

create function woofflip.save_push(p_endpoint text, p_p256dh text, p_auth text, p_lang text) returns void
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.save_push(p_endpoint, p_p256dh, p_auth, p_lang);
$$;

create function woofflip.remove_push(p_endpoint text) returns void
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.remove_push(p_endpoint);
$$;

-- For the sender ----------------------------------------------------------

create function woofflip_private.set_push_key(p_key text) returns void
language sql security definer set search_path = '' as $$
  insert into woofflip_private.push_key (key) values (p_key) on conflict (only_row) do update set key = excluded.key
$$;

create function woofflip_private.claim_greetings() returns table (endpoint text, p256dh text, auth text, lang text)
language sql security definer set search_path = '' as $$
  update woofflip_private.push_devices d set greeted_at = now() where d.greeted_at is null
  returning d.endpoint, d.p256dh, d.auth, d.lang
$$;

-- Who should hear about new memes now. Asking uses up their notification for the day, so nobody gets two.
-- Memes the owner has already read about in the app do not count.
create function woofflip_private.claim_pushes() returns table (
  owner uuid, previous timestamptz, photo uuid, name text, kind woofflip_private.pet_kind, nick text, memes int, devices jsonb
)
language sql security definer set search_path = '' as $$
  with due as (
    select distinct on (p.owner) p.owner, p.id, p.name, p.kind, a.nick, o.last_push_at,
      (count(*) over (partition by p.owner))::int as memes
    from woofflip_private.notices n
    join woofflip_private.photos p on p.id = n.photo_id and p.owner = n.user_id
    -- A meme and the notice about it are written together, so they carry the same time.
    join woofflip_private.memes m on m.photo_id = p.id and m.created_at = n.created_at
    join woofflip_private.profiles a on a.id = m.author
    join woofflip_private.profiles o on o.id = p.owner
    where n.kind = 'remix' and n.read_at is null and n.created_at > now() - interval '2 days'
      and n.created_at > coalesce(o.last_push_at, '-infinity')
      and n.created_at > (select min(d.created_at) from woofflip_private.push_devices d where d.user_id = o.id)
      and (o.last_push_at is null or o.last_push_at < now() - interval '24 hours')
      and o.banned_at is null and woofflip_private.meme_visible(m, p)
      and exists (select 1 from private.app_members where app = 'woofflip' and user_id = o.id)
      and not exists (select 1 from woofflip_private.blocks where blocker = o.id and blocked = m.author)
    order by p.owner, m.created_at desc
  ), marked as (
    update woofflip_private.profiles o set last_push_at = now() from due where o.id = due.owner returning o.id
  )
  select due.owner, due.last_push_at, due.id, due.name, due.kind, due.nick, due.memes, (
    select jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth, 'lang', d.lang))
    from woofflip_private.push_devices d where d.user_id = due.owner
  )
  from due join marked on marked.id = due.owner
$$;

-- Gives the day back when no device could be reached, so the sender can try again.
create function woofflip_private.return_push(p_owner uuid, p_previous timestamptz) returns void
language sql security definer set search_path = '' as $$
  update woofflip_private.profiles set last_push_at = p_previous where id = p_owner
$$;

create function woofflip_private.drop_push(p_endpoints text[]) returns void
language sql security definer set search_path = '' as $$
  delete from woofflip_private.push_devices where endpoint = any (p_endpoints)
$$;

create function woofflip.set_push_key(p_key text) returns void
language sql set search_path = '' as $$
  select woofflip_private.set_push_key(p_key);
$$;

create function woofflip.claim_greetings() returns table (endpoint text, p256dh text, auth text, lang text)
language sql set search_path = '' as $$
  select * from woofflip_private.claim_greetings();
$$;

create function woofflip.claim_pushes() returns table (
  owner uuid, previous timestamptz, photo uuid, name text, kind woofflip_private.pet_kind, nick text, memes int, devices jsonb
)
language sql set search_path = '' as $$
  select * from woofflip_private.claim_pushes();
$$;

create function woofflip.return_push(p_owner uuid, p_previous timestamptz) returns void
language sql set search_path = '' as $$
  select woofflip_private.return_push(p_owner, p_previous);
$$;

create function woofflip.drop_push(p_endpoints text[]) returns void
language sql set search_path = '' as $$
  select woofflip_private.drop_push(p_endpoints);
$$;

-- The sender uses the API like everyone else, with a token that names this role. It can only call the functions
-- above, so it needs no password and no way to the database itself. Roles belong to the whole server, so it may
-- already exist.
do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'woofflip_sender') then
    create role woofflip_sender nologin;
  end if;
end $$;
grant woofflip_sender to authenticator;
grant usage on schema woofflip, woofflip_private to woofflip_sender;

revoke execute on function
  woofflip.get_push_key, woofflip.save_push, woofflip.remove_push,
  woofflip.set_push_key, woofflip.claim_greetings, woofflip.claim_pushes, woofflip.return_push, woofflip.drop_push,
  woofflip_private.get_push_key, woofflip_private.save_push, woofflip_private.remove_push,
  woofflip_private.set_push_key, woofflip_private.claim_greetings, woofflip_private.claim_pushes,
  woofflip_private.return_push, woofflip_private.drop_push
from public, anon, authenticated;
grant execute on function
  woofflip.get_push_key, woofflip.save_push, woofflip.remove_push,
  woofflip_private.get_push_key, woofflip_private.save_push, woofflip_private.remove_push
to authenticated;
grant execute on function
  woofflip.set_push_key, woofflip.claim_greetings, woofflip.claim_pushes, woofflip.return_push, woofflip.drop_push,
  woofflip_private.set_push_key, woofflip_private.claim_greetings, woofflip_private.claim_pushes,
  woofflip_private.return_push, woofflip_private.drop_push
to woofflip_sender;
