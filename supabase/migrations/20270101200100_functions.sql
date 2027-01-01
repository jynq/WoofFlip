-- Errors are raised with short codes that the web app translates.

create function woofflip_private.fail(code text) returns void
language plpgsql stable set search_path = '' as $$
begin raise exception '%', code using errcode = 'P0001'; end $$;

create function woofflip_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from woofflip_private.admins where user_id = (select auth.uid()))
$$;

-- Everyone here was invited by hand. An account of another app on this server is not enough.
create function woofflip_private.require_access() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member('woofflip') then perform woofflip_private.fail('no_access'); end if;
  return auth.uid();
end $$;

-- For everything that changes something: also needs a nickname, and no ban.
create function woofflip_private.require_member() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := woofflip_private.require_access();
begin
  if not exists (select 1 from woofflip_private.profiles where id = uid and banned_at is null) then
    perform woofflip_private.fail('no_account');
  end if;
  return uid;
end $$;

create function woofflip_private.day_start() returns timestamptz
language sql stable set search_path = '' as $$
  select date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw'
$$;

create function woofflip_private.photo_visible(p woofflip_private.photos) returns boolean
language sql immutable set search_path = '' as $$
  select p.status = 'live' and p.source_deleted_at is null
$$;

create function woofflip_private.meme_visible(m woofflip_private.memes, p woofflip_private.photos) returns boolean
language sql immutable set search_path = '' as $$
  select m.status = 'live' and p.status = 'live' and (p.source_deleted_at is null or m.image_path is not null)
$$;

create function woofflip_private.hidden_for_me(author uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from woofflip_private.blocks where blocker = auth.uid() and blocked = author)
$$;

-- Only likes are public. The number of "no" votes never leaves the database.
create function woofflip_private.photo_card(p woofflip_private.photos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'type', 'photo', 'id', p.id, 'photoId', p.id, 'name', p.name, 'description', p.description,
    'kind', p.kind, 'breed', p.breed, 'path', p.path, 'remixable', p.remixable,
    'sourceDeleted', p.source_deleted_at is not null, 'status', p.status,
    'author', case when p.source_deleted_at is null then (select nick from woofflip_private.profiles where id = p.owner) end,
    'mine', p.owner is not distinct from auth.uid() and p.owner is not null,
    'petWet', p.pet_wet_consent_at is not null and p.owner is not distinct from auth.uid(),
    'likes', (select count(*) from woofflip_private.votes v where v.photo_id = p.id and v.liked),
    'remixes', (select count(*) from woofflip_private.memes m where m.photo_id = p.id and woofflip_private.meme_visible(m, p))
  )
$$;

create function woofflip_private.meme_card(m woofflip_private.memes, p woofflip_private.photos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select woofflip_private.photo_card(p) || jsonb_build_object(
    'type', 'meme', 'id', m.id, 'path', coalesce(m.image_path, p.path), 'status', m.status,
    'author', (select nick from woofflip_private.profiles where id = m.author),
    'mine', m.author is not distinct from auth.uid(),
    'likes', (select count(*) from woofflip_private.votes v where v.meme_id = m.id and v.liked),
    'meme', jsonb_build_object('top', m.top_text, 'bottom', m.bottom_text, 'style', m.style, 'layout', m.layout,
      'flat', m.image_path is not null)
  )
$$;

create function woofflip_private.notify(who uuid, what text, photo uuid, details jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into woofflip_private.notices (user_id, kind, photo_id, data)
  select who, what, photo, details where who is not null and who is distinct from auth.uid()
$$;

-- Account ---------------------------------------------------------------

create function woofflip_private.get_viewer() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'access', private.is_member('woofflip'),
    'nick', (select nick from woofflip_private.profiles where id = auth.uid()),
    'admin', woofflip_private.is_admin(),
    'unread', (select count(*) from woofflip_private.notices where user_id = auth.uid() and read_at is null)
  )
$$;

create function woofflip_private.create_profile(p_nick text, p_adult boolean, p_terms text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_adult is not true then perform woofflip_private.fail('adult_required'); end if;
  if p_nick is null or p_nick !~ '^[[:alnum:]._-]{3,20}$' then perform woofflip_private.fail('nick_invalid'); end if;
  insert into woofflip_private.profiles (id, nick, terms_version) values (woofflip_private.require_access(), p_nick, p_terms)
  on conflict (id) do nothing;
exception when unique_violation then perform woofflip_private.fail('nick_taken');
end $$;

-- Deck and votes --------------------------------------------------------

create function woofflip_private.get_deck(p_kind woofflip_private.pet_kind default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := woofflip_private.require_access();
  size constant int := 20;
  done int := (select count(*) from woofflip_private.votes where voter = uid and created_at >= woofflip_private.day_start());
  cards jsonb;
begin
  select coalesce(jsonb_agg(c.card order by c.fresh desc, c.shuffle), '[]') into cards from (
    select * from (
      select woofflip_private.photo_card(p) as card, p.created_at > now() - interval '48 hours' as fresh,
        md5(p.id::text || woofflip_private.day_start()::text) as shuffle
      from woofflip_private.photos p
      where woofflip_private.photo_visible(p) and p.owner is distinct from uid
        and (p_kind is null or p.kind = p_kind) and not woofflip_private.hidden_for_me(p.owner)
        and not exists (select 1 from woofflip_private.votes v where v.voter = uid and v.photo_id = p.id)
      union all
      select woofflip_private.meme_card(m, p), m.created_at > now() - interval '48 hours',
        md5(m.id::text || woofflip_private.day_start()::text)
      from woofflip_private.memes m join woofflip_private.photos p on p.id = m.photo_id
      where woofflip_private.meme_visible(m, p) and m.author is distinct from uid
        and (p_kind is null or p.kind = p_kind)
        and not woofflip_private.hidden_for_me(m.author) and not woofflip_private.hidden_for_me(p.owner)
        and not exists (select 1 from woofflip_private.votes v where v.voter = uid and v.meme_id = m.id)
    ) candidates
    order by fresh desc, shuffle
    limit greatest(0, size - done)
  ) c;
  return jsonb_build_object('cards', cards, 'done', done, 'size', size);
end $$;

create function woofflip_private.cast_vote(p_target woofflip_private.target_type, p_id uuid, p_liked boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := woofflip_private.require_member();
begin
  -- One voter at a time, so parallel requests cannot pass the daily limit.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  if (select count(*) from woofflip_private.votes where voter = uid and created_at >= woofflip_private.day_start()) >= 20 then
    perform woofflip_private.fail('limit_reached');
  end if;
  if p_target = 'photo' then
    insert into woofflip_private.votes (voter, photo_id, liked)
    select uid, p.id, p_liked from woofflip_private.photos p
    where p.id = p_id and woofflip_private.photo_visible(p) and p.owner is distinct from uid
    on conflict do nothing;
  else
    insert into woofflip_private.votes (voter, meme_id, liked)
    select uid, m.id, p_liked from woofflip_private.memes m join woofflip_private.photos p on p.id = m.photo_id
    where m.id = p_id and woofflip_private.meme_visible(m, p) and m.author <> uid
    on conflict do nothing;
  end if;
end $$;

create function woofflip_private.undo_vote(p_target woofflip_private.target_type, p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from woofflip_private.votes
  where voter = auth.uid() and created_at >= woofflip_private.day_start()
    and ((p_target = 'photo' and photo_id = p_id) or (p_target = 'meme' and meme_id = p_id))
$$;

-- Best today by share of likes. The added 3 of 6 keeps a single vote from winning the day.
create function woofflip_private.get_ranking() returns jsonb
language sql stable security definer set search_path = '' as $$
  with today as (
    select photo_id, meme_id,
      (count(*) filter (where liked) + 3)::real / (count(*) + 6) as score,
      count(*) filter (where liked) as likes
    from woofflip_private.votes where created_at >= woofflip_private.day_start()
    group by photo_id, meme_id
    having bool_or(liked)
  ), cards as (
    select woofflip_private.photo_card(p) as card, t.score, t.likes, p.id
    from today t join woofflip_private.photos p on p.id = t.photo_id
    where woofflip_private.photo_visible(p) and not woofflip_private.hidden_for_me(p.owner)
    union all
    select woofflip_private.meme_card(m, p), t.score, t.likes, m.id
    from today t join woofflip_private.memes m on m.id = t.meme_id join woofflip_private.photos p on p.id = m.photo_id
    where woofflip_private.meme_visible(m, p) and not woofflip_private.hidden_for_me(m.author) and not woofflip_private.hidden_for_me(p.owner)
  ), best as (select * from cards order by score desc, likes desc, id limit 10)
  select coalesce(jsonb_agg(card || jsonb_build_object('likes', likes) order by score desc, likes desc, id), '[]') from best
$$;

-- Photos and memes ------------------------------------------------------

create function woofflip_private.get_photo(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p woofflip_private.photos; memes jsonb;
begin
  select * into p from woofflip_private.photos where id = p_id;
  if p.id is null or not (p.status = 'live' or p.owner is not distinct from auth.uid() or woofflip_private.is_admin()) then
    perform woofflip_private.fail('not_found');
  end if;
  select coalesce(jsonb_agg(c.card order by (c.card ->> 'likes')::int desc, c.created_at), '[]') into memes from (
    select woofflip_private.meme_card(m, p) as card, m.created_at from woofflip_private.memes m
    where m.photo_id = p.id and not woofflip_private.hidden_for_me(m.author)
      and (woofflip_private.meme_visible(m, p) or m.author = auth.uid())
  ) c;
  return jsonb_build_object('photo', woofflip_private.photo_card(p), 'memes', memes);
end $$;

create function woofflip_private.get_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'photos', (select coalesce(jsonb_agg(woofflip_private.photo_card(p) order by p.created_at desc), '[]')
      from woofflip_private.photos p where p.owner = auth.uid() and p.source_deleted_at is null),
    'kept', (select coalesce(jsonb_agg(woofflip_private.photo_card(p) || jsonb_build_object(
        'remixes', (select count(*) from woofflip_private.memes m where m.photo_id = p.id)) order by p.created_at desc), '[]')
      from woofflip_private.photos p where p.owner = auth.uid() and p.source_deleted_at is not null),
    'memes', (select coalesce(jsonb_agg(woofflip_private.meme_card(m, p) order by m.created_at desc), '[]')
      from woofflip_private.memes m join woofflip_private.photos p on p.id = m.photo_id
      where m.author = auth.uid() and (p.source_deleted_at is null or m.image_path is not null)),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'photoId', n.photo_id,
        'at', n.created_at, 'unread', n.read_at is null) || n.data order by n.id desc), '[]')
      from (select * from woofflip_private.notices where user_id = auth.uid() order by id desc limit 20) n),
    'blocked', (select coalesce(jsonb_agg(p.nick order by p.nick), '[]')
      from woofflip_private.blocks b join woofflip_private.profiles p on p.id = b.blocked where b.blocker = auth.uid())
  )
$$;

create function woofflip_private.mark_notices_read() returns void
language sql security definer set search_path = '' as $$
  update woofflip_private.notices set read_at = now() where user_id = auth.uid() and read_at is null
$$;

create function woofflip_private.owns_object(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from storage.objects where bucket_id = 'woofflip' and name = p_path and owner_id = auth.uid()::text
  )
$$;

create function woofflip_private.add_photo(
  p_path text, p_name text, p_description text, p_kind woofflip_private.pet_kind, p_breed text,
  p_has_people boolean, p_owns boolean, p_licence boolean, p_pet_wet boolean, p_terms text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := woofflip_private.require_member(); breed text := nullif(btrim(p_breed), ''); new_id uuid;
begin
  if p_owns is not true or p_licence is not true then perform woofflip_private.fail('consent_required'); end if;
  if p_path not like 'originals/%' or not woofflip_private.owns_object(p_path) then perform woofflip_private.fail('not_allowed'); end if;
  if (select count(*) from woofflip_private.photos where owner = uid and created_at > now() - interval '1 day') >= 10 then
    perform woofflip_private.fail('limit_reached');
  end if;
  insert into woofflip_private.photos (owner, path, name, description, kind, breed, has_people, pet_wet_consent_at, terms_version)
  values (
    uid, p_path, btrim(p_name), btrim(p_description), p_kind,
    case when p_kind = 'dog' then breed end, coalesce(p_has_people, false),
    -- Only a dog of a named breed, and never a photo with people in it, may go to pet-wet.
    case when p_pet_wet and p_kind = 'dog' and breed is not null and not coalesce(p_has_people, false) then now() end,
    p_terms
  ) returning id into new_id;
  return new_id;
end $$;

create function woofflip_private.add_meme(
  p_photo uuid, p_top text, p_bottom text, p_style woofflip_private.meme_style, p_layout jsonb default '{}'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := woofflip_private.require_member(); p woofflip_private.photos; new_id uuid; new_layout jsonb := coalesce(p_layout, '{}');
begin
  -- The row lock keeps the owner from deleting the photo halfway through.
  select * into p from woofflip_private.photos where id = p_photo for share;
  if p.id is null or not woofflip_private.photo_visible(p) then perform woofflip_private.fail('not_found'); end if;
  if not p.remixable then perform woofflip_private.fail('remixes_off'); end if;
  if btrim(coalesce(p_top, '') || coalesce(p_bottom, '')) = '' and woofflip_private.sticker_count(new_layout) = 0 then
    perform woofflip_private.fail('text_required');
  end if;
  if (select count(*) from woofflip_private.memes where author = uid and created_at > now() - interval '1 day') >= 30 then
    perform woofflip_private.fail('limit_reached');
  end if;
  insert into woofflip_private.memes (photo_id, author, top_text, bottom_text, style, layout)
  values (p.id, uid, btrim(coalesce(p_top, '')), btrim(coalesce(p_bottom, '')), p_style, new_layout) returning id into new_id;
  perform woofflip_private.notify(p.owner, 'remix', p.id,
    jsonb_build_object('name', p.name, 'nick', (select nick from woofflip_private.profiles where id = uid)));
  return new_id;
end $$;

create function woofflip_private.set_remixable(p_id uuid, p_on boolean) returns void
language sql security definer set search_path = '' as $$
  update woofflip_private.photos set remixable = p_on where id = p_id and owner = auth.uid() and source_deleted_at is null
$$;

create function woofflip_private.withdraw_pet_wet(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update woofflip_private.photos set pet_wet_consent_at = null where id = p_id and owner = auth.uid()
$$;

-- Every function below that deletes content returns the files the caller should remove.

create function woofflip_private.throw_away(files text[]) returns text[]
language sql security definer set search_path = '' as $$
  insert into woofflip_private.trash (path, deleted_by)
  select f, auth.uid() from unnest(files) f where f is not null
  on conflict (path) do nothing;
  select array_remove(files, null);
$$;

create function woofflip_private.drop_photo(p woofflip_private.photos, notice text, details jsonb) returns text[]
language plpgsql security definer set search_path = '' as $$
declare files text[];
begin
  perform woofflip_private.notify(a.author, notice, null, jsonb_build_object('name', p.name) || details)
  from (select distinct author from woofflip_private.memes where photo_id = p.id) a;
  select array_agg(image_path) || p.path into files from woofflip_private.memes where photo_id = p.id;
  delete from woofflip_private.photos where id = p.id;
  return woofflip_private.throw_away(files);
end $$;

-- p_keep: null deletes the memes too, otherwise [{"id": meme, "path": finished picture}].
create function woofflip_private.delete_photo(p_id uuid, p_keep jsonb default null) returns text[]
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); p woofflip_private.photos;
begin
  select * into p from woofflip_private.photos where id = p_id and owner = uid and source_deleted_at is null for update;
  if p.id is null then perform woofflip_private.fail('not_found'); end if;
  if p_keep is null or jsonb_array_length(p_keep) = 0 or p.status <> 'live' then
    return woofflip_private.drop_photo(p, 'meme_source_deleted', '{}');
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_keep) as k(id uuid, path text)
    where k.path is null or k.path not like 'kept/%' or not woofflip_private.owns_object(k.path)
  ) then perform woofflip_private.fail('not_allowed'); end if;

  -- The pictures come from the owner's browser, so a moderator sees them before they go public.
  update woofflip_private.memes m set image_path = k.path, status = 'pending', cleared_at = null
  from jsonb_to_recordset(p_keep) as k(id uuid, path text) where m.id = k.id and m.photo_id = p.id;
  -- Anything added while the pictures were being made goes away with the original.
  perform woofflip_private.notify(m.author, 'meme_source_deleted', null, jsonb_build_object('name', p.name))
  from woofflip_private.memes m where m.photo_id = p.id and m.image_path is null;
  delete from woofflip_private.memes where photo_id = p.id and image_path is null;

  update woofflip_private.photos set path = null, source_deleted_at = now(), description = '', breed = null,
    pet_wet_consent_at = null, remixable = false where id = p.id;
  return woofflip_private.throw_away(array[p.path]);
end $$;

create function woofflip_private.delete_kept_memes(p_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare p woofflip_private.photos;
begin
  select * into p from woofflip_private.photos where id = p_id and owner = auth.uid() and source_deleted_at is not null for update;
  if p.id is null then perform woofflip_private.fail('not_found'); end if;
  return woofflip_private.drop_photo(p, 'meme_source_deleted', '{}');
end $$;

create function woofflip_private.delete_meme(p_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare file text; found_id uuid;
begin
  delete from woofflip_private.memes where id = p_id and author = auth.uid() returning id, image_path into found_id, file;
  if found_id is null then perform woofflip_private.fail('not_found'); end if;
  return woofflip_private.throw_away(array[file]);
end $$;

-- Safety ----------------------------------------------------------------

create function woofflip_private.report_content(p_target woofflip_private.target_type, p_id uuid, p_reason text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := woofflip_private.require_member();
begin
  if (select count(*) from woofflip_private.reports where reporter = uid and created_at > now() - interval '1 day') >= 20 then
    perform woofflip_private.fail('limit_reached');
  end if;
  insert into woofflip_private.reports (reporter, photo_id, meme_id, reason, note)
  values (uid, case when p_target = 'photo' then p_id end, case when p_target = 'meme' then p_id end, p_reason, coalesce(p_note, ''))
  on conflict do nothing;
  -- Hidden until a moderator looks, unless one already has.
  if p_target = 'photo' then
    update woofflip_private.photos set status = 'hidden' where id = p_id and status = 'live' and cleared_at is null;
  else
    update woofflip_private.memes set status = 'hidden' where id = p_id and status = 'live' and cleared_at is null;
  end if;
end $$;

create function woofflip_private.block_author(p_target woofflip_private.target_type, p_id uuid) returns void
language sql security definer set search_path = '' as $$
  insert into woofflip_private.blocks (blocker, blocked)
  select woofflip_private.require_member(), a.author from (
    select owner as author from woofflip_private.photos where p_target = 'photo' and id = p_id and source_deleted_at is null
    union all
    select author from woofflip_private.memes where p_target = 'meme' and id = p_id
  ) a
  where a.author is not null and a.author <> auth.uid()
  on conflict do nothing
$$;

create function woofflip_private.unblock(p_nick text) returns void
language sql security definer set search_path = '' as $$
  delete from woofflip_private.blocks b using woofflip_private.profiles p
  where b.blocked = p.id and b.blocker = auth.uid() and lower(p.nick) = lower(p_nick)
$$;

create function woofflip_private.get_queue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not woofflip_private.is_admin() then perform woofflip_private.fail('not_allowed'); end if;
  return (
    select coalesce(jsonb_agg(q.item order by q.created_at), '[]') from (
      select woofflip_private.photo_card(p) || jsonb_build_object('people', p.has_people,
        'reports', (select coalesce(jsonb_agg(jsonb_build_object('reason', r.reason, 'note', r.note)), '[]')
          from woofflip_private.reports r where r.photo_id = p.id and r.resolved_at is null)) as item, p.created_at
      from woofflip_private.photos p
      where p.source_deleted_at is null and (p.status <> 'live'
        or exists (select 1 from woofflip_private.reports r where r.photo_id = p.id and r.resolved_at is null))
      union all
      select woofflip_private.meme_card(m, p) || jsonb_build_object('people', p.has_people,
        'reports', (select coalesce(jsonb_agg(jsonb_build_object('reason', r.reason, 'note', r.note)), '[]')
          from woofflip_private.reports r where r.meme_id = m.id and r.resolved_at is null)), m.created_at
      from woofflip_private.memes m join woofflip_private.photos p on p.id = m.photo_id
      where m.status <> 'live' or exists (select 1 from woofflip_private.reports r where r.meme_id = m.id and r.resolved_at is null)
    ) q
  );
end $$;

create function woofflip_private.moderate(
  p_target woofflip_private.target_type, p_id uuid, p_approve boolean, p_reason text default '', p_ban boolean default false
) returns text[]
language plpgsql security definer set search_path = '' as $$
declare p woofflip_private.photos; m woofflip_private.memes; author uuid; files text[] := '{}'::text[];
begin
  if not woofflip_private.is_admin() then perform woofflip_private.fail('not_allowed'); end if;
  if p_target = 'photo' then
    select * into p from woofflip_private.photos where id = p_id for update;
    author := p.owner;
  else
    select * into m from woofflip_private.memes where id = p_id for update;
    select * into p from woofflip_private.photos where id = m.photo_id;
    author := m.author;
  end if;
  if p.id is null then perform woofflip_private.fail('not_found'); end if;

  if p_approve then
    if p_target = 'photo' then
      if p.status = 'pending' then
        perform woofflip_private.notify(author, 'photo_approved', p.id, jsonb_build_object('name', p.name));
      end if;
      -- A first check is not an answer to a report, so later reports can still hide it.
      update woofflip_private.photos set status = 'live', cleared_at = case when p.status = 'pending' then cleared_at else now() end
      where id = p.id;
      update woofflip_private.reports set resolved_at = now() where photo_id = p.id and resolved_at is null;
    else
      update woofflip_private.memes set status = 'live', cleared_at = case when m.status = 'pending' then cleared_at else now() end
      where id = m.id;
      update woofflip_private.reports set resolved_at = now() where meme_id = m.id and resolved_at is null;
    end if;
    return files;
  end if;

  if btrim(coalesce(p_reason, '')) = '' then perform woofflip_private.fail('reason_required'); end if;
  insert into woofflip_private.decisions (target, target_id, author, reason, decided_by)
  values (p_target, p_id, author, p_reason, auth.uid());
  if p_target = 'photo' then
    perform woofflip_private.notify(author, 'photo_removed', null, jsonb_build_object('name', p.name, 'reason', p_reason));
    files := woofflip_private.drop_photo(p, 'meme_removed', jsonb_build_object('reason', p_reason));
  else
    perform woofflip_private.notify(author, 'meme_removed', null, jsonb_build_object('name', p.name, 'reason', p_reason));
    files := woofflip_private.throw_away(array[m.image_path]);
    delete from woofflip_private.memes where id = m.id;
  end if;
  if p_ban then update woofflip_private.profiles set banned_at = now() where id = author; end if;
  return files;
end $$;

-- Files whose removal failed earlier. The moderation screen clears them.
create function woofflip_private.get_trash() returns text[]
language plpgsql stable security definer set search_path = '' as $$
begin
  if not woofflip_private.is_admin() then perform woofflip_private.fail('not_allowed'); end if;
  return (
    select coalesce(array_agg(t.path), '{}') from woofflip_private.trash t
    join storage.objects o on o.bucket_id = 'woofflip' and o.name = t.path
  );
end $$;

-- The sign-in is shared with other apps on the server, so it stays. Only the WoofFlip data goes.
create function woofflip_private.delete_my_data() returns text[]
language plpgsql security definer set search_path = '' as $$
declare uid uuid := woofflip_private.require_access(); files text[];
begin
  -- Everything the person uploaded and the pictures of their memes, except memes of others they chose to keep.
  select array_agg(distinct f.name) into files from (
    select o.name from storage.objects o
    where o.bucket_id = 'woofflip' and o.owner_id = uid::text
      and not exists (select 1 from woofflip_private.memes m where m.image_path = o.name and m.author <> uid)
    union all
    select m.image_path from woofflip_private.memes m where m.author = uid
  ) f;
  -- Otherwise a blocked person could simply start again.
  if exists (select 1 from woofflip_private.profiles where id = uid and banned_at is not null) then
    delete from private.app_members where app = 'woofflip' and user_id = uid;
  end if;
  delete from woofflip_private.profiles where id = uid;
  delete from woofflip_private.admins where user_id = uid;
  return coalesce(woofflip_private.throw_away(files), '{}');
end $$;

-- Storage ---------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('woofflip', 'woofflip', false, 2097152, array['image/jpeg']);

create function woofflip_private.can_delete_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select woofflip_private.is_admin()
    or exists (select 1 from woofflip_private.trash where path = p_path and deleted_by = auth.uid())
$$;

create function woofflip_private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from woofflip_private.profiles where id = (select auth.uid()) and banned_at is null)
$$;

create function woofflip_private.can_read_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select woofflip_private.is_admin()
    or exists (select 1 from woofflip_private.photos p where p.path = p_path and woofflip_private.photo_visible(p))
    or exists (select 1 from woofflip_private.memes m join woofflip_private.photos p on p.id = m.photo_id
      where m.image_path = p_path and woofflip_private.meme_visible(m, p))
    or woofflip_private.can_delete_file(p_path)
$$;

create policy "WoofFlip: read visible photos" on storage.objects for select to authenticated
using (bucket_id = 'woofflip' and (select private.is_member('woofflip'))
  and (owner_id = (select auth.uid())::text or woofflip_private.can_read_file(name)));

-- File names are random and say nothing about the owner, because memes can stay after the owner's name is gone.
create policy "WoofFlip: members upload photos" on storage.objects for insert to authenticated
with check (bucket_id = 'woofflip' and (select private.is_member('woofflip'))
  and (storage.foldername(name))[1] in ('originals', 'kept') and (select woofflip_private.is_active()));

create policy "WoofFlip: delete own and discarded photos" on storage.objects for delete to authenticated
using (bucket_id = 'woofflip' and (select private.is_member('woofflip'))
  and (owner_id = (select auth.uid())::text or woofflip_private.can_delete_file(name)));
