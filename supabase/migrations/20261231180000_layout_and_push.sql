-- Texts and stickers placed by hand ---------------------------------------

create function private.numbers_between(o jsonb, key text, low numeric, high numeric) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(o -> key) = 'number' then (o ->> key)::numeric between low and high else false end
$$;

create function private.spot_ok(s jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(s) = 'object' and s - array['x', 'y', 'size'] = '{}'
    and private.numbers_between(s, 'x', 0, 100) and private.numbers_between(s, 'y', 0, 100)
    and private.numbers_between(s, 'size', 0.5, 2)
$$;

-- Any short name is fine, so a new sticker needs no migration. The app skips names it does not know.
create function private.sticker_ok(s jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(s) = 'object' and s - array['name', 'x', 'y', 'size', 'turn'] = '{}'
    and jsonb_typeof(s -> 'name') = 'string' and s ->> 'name' ~ '^[a-z]{2,20}$'
    and private.numbers_between(s, 'x', 0, 100) and private.numbers_between(s, 'y', 0, 100)
    and private.numbers_between(s, 'size', 0.3, 3) and private.numbers_between(s, 'turn', -180, 180)
$$;

create function private.sticker_count(layout jsonb) returns int
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(layout -> 'stickers') = 'array' then jsonb_array_length(layout -> 'stickers') else 0 end
$$;

create function private.layout_ok(layout jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(layout) <> 'object' or layout - array['top', 'bottom', 'stickers'] <> '{}' then return false; end if;
  if layout ? 'top' and private.spot_ok(layout -> 'top') is not true then return false; end if;
  if layout ? 'bottom' and private.spot_ok(layout -> 'bottom') is not true then return false; end if;
  if not layout ? 'stickers' then return true; end if;
  if jsonb_typeof(layout -> 'stickers') <> 'array' or private.sticker_count(layout) > 8 then return false; end if;
  return not exists (
    select 1 from jsonb_array_elements(layout -> 'stickers') s where private.sticker_ok(s) is not true
  );
end $$;

alter table public.memes
  add column layout jsonb not null default '{}' check (private.layout_ok(layout)),
  drop constraint memes_check,
  add constraint memes_content_check check (btrim(top_text || bottom_text) <> '' or private.sticker_count(layout) > 0);

create or replace function private.meme_card(m public.memes, p public.photos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.photo_card(p) || jsonb_build_object(
    'type', 'meme', 'id', m.id, 'path', coalesce(m.image_path, p.path), 'status', m.status,
    'author', (select nick from public.profiles where id = m.author),
    'mine', m.author is not distinct from auth.uid(),
    'likes', (select count(*) from public.votes v where v.meme_id = m.id and v.liked),
    'meme', jsonb_build_object('top', m.top_text, 'bottom', m.bottom_text, 'style', m.style, 'layout', m.layout,
      'flat', m.image_path is not null)
  )
$$;

drop function public.add_meme(uuid, text, text, public.meme_style);
create function public.add_meme(
  p_photo uuid, p_top text, p_bottom text, p_style public.meme_style, p_layout jsonb default '{}'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_member(); p public.photos; new_id uuid; new_layout jsonb := coalesce(p_layout, '{}');
begin
  -- The row lock keeps the owner from deleting the photo halfway through.
  select * into p from public.photos where id = p_photo for share;
  if p.id is null or not private.photo_visible(p) then perform private.fail('not_found'); end if;
  if not p.remixable then perform private.fail('remixes_off'); end if;
  if btrim(coalesce(p_top, '') || coalesce(p_bottom, '')) = '' and private.sticker_count(new_layout) = 0 then
    perform private.fail('text_required');
  end if;
  if (select count(*) from public.memes where author = uid and created_at > now() - interval '1 day') >= 30 then
    perform private.fail('limit_reached');
  end if;
  insert into public.memes (photo_id, author, top_text, bottom_text, style, layout)
  values (p.id, uid, btrim(coalesce(p_top, '')), btrim(coalesce(p_bottom, '')), p_style, new_layout) returning id into new_id;
  perform private.notify(p.owner, 'remix', p.id,
    jsonb_build_object('name', p.name, 'nick', (select nick from public.profiles where id = uid)));
  return new_id;
end $$;

-- Phone notifications -----------------------------------------------------

create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  -- The server sends requests to this address, so only the known push services are accepted.
  endpoint text not null unique check (
    char_length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}$'),
  lang text not null check (lang ~ '^[a-z]{2}$'),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id, created_at desc);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

alter table public.profiles add column last_push_at timestamptz;

create function public.save_push(p_endpoint text, p_p256dh text, p_auth text, p_lang text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_member();
begin
  -- A device belongs to whoever turned notifications on last.
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, lang)
  values (uid, p_endpoint, p_p256dh, p_auth, p_lang)
  on conflict (endpoint) do update
    set user_id = uid, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang, created_at = now();
  delete from public.push_subscriptions where user_id = uid and id not in (
    select id from public.push_subscriptions where user_id = uid order by created_at desc, id desc limit 10
  );
end $$;

create function public.remove_push(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- Returns what to send about a new meme, or null. Taking it uses up the photo owner's notification for the day.
create function public.claim_push(p_meme uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.memes; p public.photos;
begin
  select * into m from public.memes where id = p_meme and author = p_user and created_at > now() - interval '1 hour';
  if m.id is null then return null; end if;
  select * into p from public.photos where id = m.photo_id;
  if p.owner is null or p.owner = m.author or not private.meme_visible(m, p)
    or exists (select 1 from public.blocks where blocker = p.owner and blocked = m.author)
    or not exists (select 1 from public.push_subscriptions where user_id = p.owner) then
    return null;
  end if;
  update public.profiles set last_push_at = now()
  where id = p.owner and banned_at is null and (last_push_at is null or last_push_at < now() - interval '24 hours');
  if not found then return null; end if;
  return jsonb_build_object(
    'photo', p.id, 'name', p.name, 'kind', p.kind,
    'nick', (select nick from public.profiles where id = m.author),
    'devices', (select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth, 'lang', lang))
      from public.push_subscriptions where user_id = p.owner)
  );
end $$;

create function public.drop_push(p_endpoints text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = any (p_endpoints)
$$;

revoke execute on all functions in schema private from public;
revoke execute on function
  public.add_meme(uuid, text, text, public.meme_style, jsonb), public.save_push(text, text, text, text),
  public.remove_push(text), public.claim_push(uuid, uuid), public.drop_push(text[])
from public, anon, authenticated;
grant execute on function
  public.add_meme(uuid, text, text, public.meme_style, jsonb), public.save_push(text, text, text, text),
  public.remove_push(text)
to authenticated;
grant execute on function public.claim_push(uuid, uuid), public.drop_push(text[]) to service_role;
