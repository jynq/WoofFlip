-- Errors are raised with short codes that the web app translates.

create function private.fail(code text) returns void
language plpgsql stable set search_path = '' as $$
begin raise exception '%', code using errcode = 'P0001'; end $$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = (select auth.uid()))
$$;

create function private.require_member() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if not exists (select 1 from public.profiles where id = uid and banned_at is null) then
    perform private.fail('no_account');
  end if;
  return uid;
end $$;

create function private.day_start() returns timestamptz
language sql stable set search_path = '' as $$
  select date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw'
$$;

create function private.photo_visible(p public.photos) returns boolean
language sql immutable set search_path = '' as $$
  select p.status = 'live' and p.source_deleted_at is null
$$;

create function private.meme_visible(m public.memes, p public.photos) returns boolean
language sql immutable set search_path = '' as $$
  select m.status = 'live' and p.status = 'live' and (p.source_deleted_at is null or m.image_path is not null)
$$;

create function private.hidden_for_me(author uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where blocker = auth.uid() and blocked = author)
$$;

-- Only likes are public. The number of "no" votes never leaves the database.
create function private.photo_card(p public.photos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'type', 'photo', 'id', p.id, 'photoId', p.id, 'name', p.name, 'description', p.description,
    'kind', p.kind, 'breed', p.breed, 'path', p.path, 'remixable', p.remixable,
    'sourceDeleted', p.source_deleted_at is not null, 'status', p.status,
    'author', case when p.source_deleted_at is null then (select nick from public.profiles where id = p.owner) end,
    'mine', p.owner is not distinct from auth.uid() and p.owner is not null,
    'petWet', p.pet_wet_consent_at is not null and p.owner is not distinct from auth.uid(),
    'likes', (select count(*) from public.votes v where v.photo_id = p.id and v.liked),
    'remixes', (select count(*) from public.memes m where m.photo_id = p.id and private.meme_visible(m, p))
  )
$$;

create function private.meme_card(m public.memes, p public.photos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.photo_card(p) || jsonb_build_object(
    'type', 'meme', 'id', m.id, 'path', coalesce(m.image_path, p.path), 'status', m.status,
    'author', (select nick from public.profiles where id = m.author),
    'mine', m.author is not distinct from auth.uid(),
    'likes', (select count(*) from public.votes v where v.meme_id = m.id and v.liked),
    'meme', jsonb_build_object('top', m.top_text, 'bottom', m.bottom_text, 'style', m.style, 'flat', m.image_path is not null)
  )
$$;

create function private.notify(who uuid, what text, photo uuid, details jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.notices (user_id, kind, photo_id, data)
  select who, what, photo, details where who is not null and who is distinct from auth.uid()
$$;

-- Account ---------------------------------------------------------------

create function public.get_viewer() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', auth.uid(),
    'nick', (select nick from public.profiles where id = auth.uid()),
    'admin', private.is_admin(),
    'unread', (select count(*) from public.notices where user_id = auth.uid() and read_at is null)
  )
$$;

create function public.create_profile(p_nick text, p_adult boolean, p_terms text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    perform private.fail('no_account');
  end if;
  if p_adult is not true then perform private.fail('adult_required'); end if;
  if p_nick is null or p_nick !~ '^[[:alnum:]._-]{3,20}$' then perform private.fail('nick_invalid'); end if;
  insert into public.profiles (id, nick, terms_version) values (auth.uid(), p_nick, p_terms)
  on conflict (id) do nothing;
exception when unique_violation then perform private.fail('nick_taken');
end $$;

create function public.nick_available(p_nick text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where lower(nick) = lower(p_nick))
$$;

-- Deck and votes --------------------------------------------------------

create function public.get_deck(p_kind public.pet_kind default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  size constant int := 20;
  done int := (select count(*) from public.votes where voter = uid and created_at >= private.day_start());
  cards jsonb;
begin
  select coalesce(jsonb_agg(c.card order by c.fresh desc, c.shuffle), '[]') into cards from (
    select * from (
      select private.photo_card(p) as card, p.created_at > now() - interval '48 hours' as fresh,
        md5(p.id::text || private.day_start()::text) as shuffle
      from public.photos p
      where private.photo_visible(p) and p.owner is distinct from uid
        and (p_kind is null or p.kind = p_kind) and not private.hidden_for_me(p.owner)
        and not exists (select 1 from public.votes v where v.voter = uid and v.photo_id = p.id)
      union all
      select private.meme_card(m, p), m.created_at > now() - interval '48 hours',
        md5(m.id::text || private.day_start()::text)
      from public.memes m join public.photos p on p.id = m.photo_id
      where private.meme_visible(m, p) and m.author is distinct from uid
        and (p_kind is null or p.kind = p_kind)
        and not private.hidden_for_me(m.author) and not private.hidden_for_me(p.owner)
        and not exists (select 1 from public.votes v where v.voter = uid and v.meme_id = m.id)
    ) candidates
    order by fresh desc, shuffle
    limit greatest(0, size - done)
  ) c;
  return jsonb_build_object('cards', cards, 'done', done, 'size', size);
end $$;

create function public.cast_vote(p_target public.target_type, p_id uuid, p_liked boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  weight real := case when exists (select 1 from public.profiles where id = uid) then 1 else 0.5 end;
begin
  if uid is null or p_liked is null then perform private.fail('not_allowed'); end if;
  if exists (select 1 from public.profiles where id = uid and banned_at is not null) then
    perform private.fail('no_account');
  end if;
  -- One voter at a time, so parallel requests cannot pass the daily limit.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  if (select count(*) from public.votes where voter = uid and created_at >= private.day_start()) >= 20 then
    perform private.fail('limit_reached');
  end if;
  if p_target = 'photo' then
    insert into public.votes (voter, photo_id, liked, weight)
    select uid, p.id, p_liked, weight from public.photos p
    where p.id = p_id and private.photo_visible(p) and p.owner is distinct from uid
    on conflict do nothing;
  else
    insert into public.votes (voter, meme_id, liked, weight)
    select uid, m.id, p_liked, weight from public.memes m join public.photos p on p.id = m.photo_id
    where m.id = p_id and private.meme_visible(m, p) and m.author <> uid
    on conflict do nothing;
  end if;
end $$;

create function public.undo_vote(p_target public.target_type, p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.votes
  where voter = auth.uid() and created_at >= private.day_start()
    and ((p_target = 'photo' and photo_id = p_id) or (p_target = 'meme' and meme_id = p_id))
$$;

-- Best today by share of likes. The added 3 of 6 keeps a single vote from winning the day.
create function public.get_ranking() returns jsonb
language sql stable security definer set search_path = '' as $$
  with today as (
    select photo_id, meme_id,
      (sum(weight) filter (where liked) + 3) / (sum(weight) + 6) as score,
      count(*) filter (where liked) as likes
    from public.votes where created_at >= private.day_start()
    group by photo_id, meme_id
    having bool_or(liked)
  ), cards as (
    select private.photo_card(p) as card, t.score, t.likes, p.id
    from today t join public.photos p on p.id = t.photo_id
    where private.photo_visible(p) and not private.hidden_for_me(p.owner)
    union all
    select private.meme_card(m, p), t.score, t.likes, m.id
    from today t join public.memes m on m.id = t.meme_id join public.photos p on p.id = m.photo_id
    where private.meme_visible(m, p) and not private.hidden_for_me(m.author) and not private.hidden_for_me(p.owner)
  ), best as (select * from cards order by score desc, likes desc, id limit 10)
  select coalesce(jsonb_agg(card || jsonb_build_object('likes', likes) order by score desc, likes desc, id), '[]') from best
$$;

-- Photos and memes ------------------------------------------------------

create function public.get_photo(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.photos; memes jsonb;
begin
  select * into p from public.photos where id = p_id;
  if p.id is null or not (p.status = 'live' or p.owner is not distinct from auth.uid() or private.is_admin()) then
    perform private.fail('not_found');
  end if;
  select coalesce(jsonb_agg(c.card order by (c.card ->> 'likes')::int desc, c.created_at), '[]') into memes from (
    select private.meme_card(m, p) as card, m.created_at from public.memes m
    where m.photo_id = p.id and not private.hidden_for_me(m.author)
      and (private.meme_visible(m, p) or m.author = auth.uid())
  ) c;
  return jsonb_build_object('photo', private.photo_card(p), 'memes', memes);
end $$;

create function public.get_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'photos', (select coalesce(jsonb_agg(private.photo_card(p) order by p.created_at desc), '[]')
      from public.photos p where p.owner = auth.uid() and p.source_deleted_at is null),
    'kept', (select coalesce(jsonb_agg(private.photo_card(p) || jsonb_build_object(
        'remixes', (select count(*) from public.memes m where m.photo_id = p.id)) order by p.created_at desc), '[]')
      from public.photos p where p.owner = auth.uid() and p.source_deleted_at is not null),
    'memes', (select coalesce(jsonb_agg(private.meme_card(m, p) order by m.created_at desc), '[]')
      from public.memes m join public.photos p on p.id = m.photo_id
      where m.author = auth.uid() and (p.source_deleted_at is null or m.image_path is not null)),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'photoId', n.photo_id,
        'at', n.created_at, 'unread', n.read_at is null) || n.data order by n.id desc), '[]')
      from (select * from public.notices where user_id = auth.uid() order by id desc limit 20) n),
    'blocked', (select coalesce(jsonb_agg(p.nick order by p.nick), '[]')
      from public.blocks b join public.profiles p on p.id = b.blocked where b.blocker = auth.uid())
  )
$$;

create function public.mark_notices_read() returns void
language sql security definer set search_path = '' as $$
  update public.notices set read_at = now() where user_id = auth.uid() and read_at is null
$$;

create function private.owns_object(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from storage.objects where bucket_id = 'photos' and name = p_path and owner_id = auth.uid()::text
  )
$$;

create function public.add_photo(
  p_path text, p_name text, p_description text, p_kind public.pet_kind, p_breed text,
  p_has_people boolean, p_owns boolean, p_licence boolean, p_pet_wet boolean, p_terms text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_member(); breed text := nullif(btrim(p_breed), ''); new_id uuid;
begin
  if p_owns is not true or p_licence is not true then perform private.fail('consent_required'); end if;
  if p_path not like 'originals/%' or not private.owns_object(p_path) then perform private.fail('not_allowed'); end if;
  if (select count(*) from public.photos where owner = uid and created_at > now() - interval '1 day') >= 10 then
    perform private.fail('limit_reached');
  end if;
  insert into public.photos (owner, path, name, description, kind, breed, has_people, pet_wet_consent_at, terms_version)
  values (
    uid, p_path, btrim(p_name), btrim(p_description), p_kind,
    case when p_kind = 'dog' then breed end, coalesce(p_has_people, false),
    -- Only a dog of a named breed, and never a photo with people in it, may go to pet-wet.
    case when p_pet_wet and p_kind = 'dog' and breed is not null and not coalesce(p_has_people, false) then now() end,
    p_terms
  ) returning id into new_id;
  return new_id;
end $$;

create function public.add_meme(p_photo uuid, p_top text, p_bottom text, p_style public.meme_style) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_member(); p public.photos; new_id uuid;
begin
  -- The row lock keeps the owner from deleting the photo halfway through.
  select * into p from public.photos where id = p_photo for share;
  if p.id is null or not private.photo_visible(p) then perform private.fail('not_found'); end if;
  if not p.remixable then perform private.fail('remixes_off'); end if;
  if btrim(coalesce(p_top, '') || coalesce(p_bottom, '')) = '' then perform private.fail('text_required'); end if;
  if (select count(*) from public.memes where author = uid and created_at > now() - interval '1 day') >= 30 then
    perform private.fail('limit_reached');
  end if;
  insert into public.memes (photo_id, author, top_text, bottom_text, style)
  values (p.id, uid, btrim(coalesce(p_top, '')), btrim(coalesce(p_bottom, '')), p_style) returning id into new_id;
  perform private.notify(p.owner, 'remix', p.id,
    jsonb_build_object('name', p.name, 'nick', (select nick from public.profiles where id = uid)));
  return new_id;
end $$;

create function public.set_remixable(p_id uuid, p_on boolean) returns void
language sql security definer set search_path = '' as $$
  update public.photos set remixable = p_on where id = p_id and owner = auth.uid() and source_deleted_at is null
$$;

create function public.withdraw_pet_wet(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.photos set pet_wet_consent_at = null where id = p_id and owner = auth.uid()
$$;

-- Every function below that deletes content returns the files the caller should remove.

create function private.drop_photo(p public.photos, notice text, details jsonb) returns text[]
language plpgsql security definer set search_path = '' as $$
declare files text[];
begin
  perform private.notify(a.author, notice, null, jsonb_build_object('name', p.name) || details)
  from (select distinct author from public.memes where photo_id = p.id) a;
  select array_remove(array_agg(image_path), null) || array_remove(array[p.path], null) into files
  from public.memes where photo_id = p.id;
  delete from public.photos where id = p.id;
  return coalesce(files, array_remove(array[p.path], null));
end $$;

-- p_keep: null deletes the memes too, otherwise [{"id": meme, "path": finished picture}].
create function public.delete_photo(p_id uuid, p_keep jsonb default null) returns text[]
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); p public.photos;
begin
  select * into p from public.photos where id = p_id and owner = uid and source_deleted_at is null for update;
  if p.id is null then perform private.fail('not_found'); end if;
  if p_keep is null or jsonb_array_length(p_keep) = 0 or p.status <> 'live' then
    return private.drop_photo(p, 'meme_source_deleted', '{}');
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_keep) as k(id uuid, path text)
    where k.path is null or k.path not like 'kept/%' or not private.owns_object(k.path)
  ) then perform private.fail('not_allowed'); end if;

  -- The pictures come from the owner's browser, so a moderator sees them before they go public.
  update public.memes m set image_path = k.path, status = 'pending', cleared_at = null
  from jsonb_to_recordset(p_keep) as k(id uuid, path text) where m.id = k.id and m.photo_id = p.id;
  -- Anything added while the pictures were being made goes away with the original.
  perform private.notify(m.author, 'meme_source_deleted', null, jsonb_build_object('name', p.name))
  from public.memes m where m.photo_id = p.id and m.image_path is null;
  delete from public.memes where photo_id = p.id and image_path is null;

  update public.photos set path = null, source_deleted_at = now(), description = '', breed = null,
    pet_wet_consent_at = null, remixable = false where id = p.id;
  return array[p.path];
end $$;

create function public.delete_kept_memes(p_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare p public.photos;
begin
  select * into p from public.photos where id = p_id and owner = auth.uid() and source_deleted_at is not null for update;
  if p.id is null then perform private.fail('not_found'); end if;
  return private.drop_photo(p, 'meme_source_deleted', '{}');
end $$;

create function public.delete_meme(p_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare file text; found_id uuid;
begin
  delete from public.memes where id = p_id and author = auth.uid() returning id, image_path into found_id, file;
  if found_id is null then perform private.fail('not_found'); end if;
  return array_remove(array[file], null);
end $$;

-- Safety ----------------------------------------------------------------

create function public.report_content(p_target public.target_type, p_id uuid, p_reason text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  member boolean := exists (select 1 from public.profiles where id = uid and banned_at is null);
  open_reports int;
begin
  if uid is null then perform private.fail('not_allowed'); end if;
  if (select count(*) from public.reports where reporter = uid and created_at > now() - interval '1 day') >= 20 then
    perform private.fail('limit_reached');
  end if;
  insert into public.reports (reporter, photo_id, meme_id, reason, note)
  values (uid, case when p_target = 'photo' then p_id end, case when p_target = 'meme' then p_id end, p_reason, coalesce(p_note, ''))
  on conflict do nothing;
  select count(*) into open_reports from public.reports
  where resolved_at is null and (photo_id = p_id or meme_id = p_id);
  -- One report from a member, or three from people without an account, hides it until a moderator looks.
  if member or open_reports >= 3 then
    if p_target = 'photo' then
      update public.photos set status = 'hidden' where id = p_id and status = 'live' and cleared_at is null;
    else
      update public.memes set status = 'hidden' where id = p_id and status = 'live' and cleared_at is null;
    end if;
  end if;
end $$;

create function public.block_author(p_target public.target_type, p_id uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.blocks (blocker, blocked)
  select auth.uid(), a.author from (
    select owner as author from public.photos where p_target = 'photo' and id = p_id and source_deleted_at is null
    union all
    select author from public.memes where p_target = 'meme' and id = p_id
  ) a
  where auth.uid() is not null and a.author is not null and a.author <> auth.uid()
  on conflict do nothing
$$;

create function public.unblock(p_nick text) returns void
language sql security definer set search_path = '' as $$
  delete from public.blocks b using public.profiles p
  where b.blocked = p.id and b.blocker = auth.uid() and lower(p.nick) = lower(p_nick)
$$;

create function public.get_queue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then perform private.fail('not_allowed'); end if;
  return (
    select coalesce(jsonb_agg(q.item order by q.created_at), '[]') from (
      select private.photo_card(p) || jsonb_build_object('flags', to_jsonb(p.flags), 'people', p.has_people,
        'reports', (select coalesce(jsonb_agg(jsonb_build_object('reason', r.reason, 'note', r.note)), '[]')
          from public.reports r where r.photo_id = p.id and r.resolved_at is null)) as item, p.created_at
      from public.photos p
      where p.source_deleted_at is null and (p.status <> 'live'
        or exists (select 1 from public.reports r where r.photo_id = p.id and r.resolved_at is null))
      union all
      select private.meme_card(m, p) || jsonb_build_object('flags', to_jsonb(m.flags), 'people', p.has_people,
        'reports', (select coalesce(jsonb_agg(jsonb_build_object('reason', r.reason, 'note', r.note)), '[]')
          from public.reports r where r.meme_id = m.id and r.resolved_at is null)), m.created_at
      from public.memes m join public.photos p on p.id = m.photo_id
      where m.status <> 'live' or exists (select 1 from public.reports r where r.meme_id = m.id and r.resolved_at is null)
    ) q
  );
end $$;

create function public.moderate(
  p_target public.target_type, p_id uuid, p_approve boolean, p_reason text default '', p_ban boolean default false
) returns text[]
language plpgsql security definer set search_path = '' as $$
declare p public.photos; m public.memes; author uuid; files text[] := '{}'::text[];
begin
  if not private.is_admin() then perform private.fail('not_allowed'); end if;
  if p_target = 'photo' then
    select * into p from public.photos where id = p_id for update;
    author := p.owner;
  else
    select * into m from public.memes where id = p_id for update;
    select * into p from public.photos where id = m.photo_id;
    author := m.author;
  end if;
  if p.id is null then perform private.fail('not_found'); end if;

  if p_approve then
    if p_target = 'photo' then
      if p.status = 'pending' then
        perform private.notify(author, 'photo_approved', p.id, jsonb_build_object('name', p.name));
      end if;
      -- A first check is not an answer to a report, so later reports can still hide it.
      update public.photos set status = 'live', cleared_at = case when p.status = 'pending' then cleared_at else now() end
      where id = p.id;
      update public.reports set resolved_at = now() where photo_id = p.id and resolved_at is null;
    else
      update public.memes set status = 'live', cleared_at = case when m.status = 'pending' then cleared_at else now() end
      where id = m.id;
      update public.reports set resolved_at = now() where meme_id = m.id and resolved_at is null;
    end if;
    return files;
  end if;

  if btrim(coalesce(p_reason, '')) = '' then perform private.fail('reason_required'); end if;
  insert into private.decisions (target, target_id, author, reason, decided_by)
  values (p_target, p_id, author, p_reason, auth.uid());
  if p_target = 'photo' then
    perform private.notify(author, 'photo_removed', null, jsonb_build_object('name', p.name, 'reason', p_reason));
    files := private.drop_photo(p, 'meme_removed', jsonb_build_object('reason', p_reason));
  else
    perform private.notify(author, 'meme_removed', null, jsonb_build_object('name', p.name, 'reason', p_reason));
    files := array_remove(array[m.image_path], null);
    delete from public.memes where id = m.id;
  end if;
  if p_ban then update public.profiles set banned_at = now() where id = author; end if;
  return files;
end $$;

-- Called only by the edge functions ------------------------------------

create function public.record_review(p_target public.target_type, p_id uuid, p_flags text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_target = 'photo' then
    update public.photos set flags = p_flags,
      status = case when cardinality(p_flags) = 0 and not has_people then 'live'::public.content_status else status end
    where id = p_id and status = 'pending' and source_deleted_at is null;
  elsif cardinality(p_flags) > 0 then
    update public.memes set flags = p_flags, status = 'pending' where id = p_id and status = 'live' and cleared_at is null;
  end if;
end $$;

create function public.review_subject(p_target public.target_type, p_id uuid, p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('path', path, 'text', concat_ws(E'\n', name, description, breed))
  from public.photos where p_target = 'photo' and id = p_id and owner = p_user and status = 'pending' and path is not null
  union all
  select jsonb_build_object('path', null, 'text', concat_ws(E'\n', top_text, bottom_text))
  from public.memes where p_target = 'meme' and id = p_id and author = p_user and status = 'live'
$$;

-- Files to delete with an account: everything the person uploaded, except memes others made that they chose to keep.
create function public.account_files(p_user uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct f.name), '{}') from (
    select o.name from storage.objects o
    where o.bucket_id = 'photos' and o.owner_id = p_user::text
      and not exists (select 1 from public.memes m where m.image_path = o.name and m.author <> p_user)
    union all
    select m.image_path from public.memes m where m.author = p_user and m.image_path is not null
  ) f
$$;

-- Storage ---------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/jpeg']);

create function private.can_read_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin()
    or exists (select 1 from public.photos p where p.path = p_path and private.photo_visible(p))
    or exists (select 1 from public.memes m join public.photos p on p.id = m.photo_id
      where m.image_path = p_path and private.meme_visible(m, p))
$$;

create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and banned_at is null)
$$;

create policy "Read visible photos" on storage.objects for select to anon, authenticated
using (bucket_id = 'photos' and (owner_id = (select auth.uid())::text or private.can_read_file(name)));

create policy "Members upload photos" on storage.objects for insert to authenticated
with check (bucket_id = 'photos' and (storage.foldername(name))[1] in ('originals', 'kept') and private.is_member());

create policy "Owners and moderators delete photos" on storage.objects for delete to authenticated
using (bucket_id = 'photos' and (owner_id = (select auth.uid())::text or private.is_admin()));

-- Grants ----------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.can_read_file(text), private.is_admin() to anon, authenticated;
grant execute on function private.is_member() to authenticated;

grant execute on function
  public.get_viewer(), public.get_deck(public.pet_kind), public.get_ranking(), public.get_photo(uuid),
  public.nick_available(text)
to anon, authenticated;

grant execute on function
  public.create_profile(text, boolean, text), public.cast_vote(public.target_type, uuid, boolean),
  public.undo_vote(public.target_type, uuid), public.get_mine(), public.mark_notices_read(),
  public.add_photo(text, text, text, public.pet_kind, text, boolean, boolean, boolean, boolean, text),
  public.add_meme(uuid, text, text, public.meme_style), public.set_remixable(uuid, boolean),
  public.withdraw_pet_wet(uuid), public.delete_photo(uuid, jsonb), public.delete_kept_memes(uuid),
  public.delete_meme(uuid), public.report_content(public.target_type, uuid, text, text),
  public.block_author(public.target_type, uuid), public.unblock(text), public.get_queue(),
  public.moderate(public.target_type, uuid, boolean, text, boolean)
to authenticated;

grant execute on function
  public.record_review(public.target_type, uuid, text[]), public.review_subject(public.target_type, uuid, uuid),
  public.account_files(uuid)
to service_role;
