-- Starter photos come from other people under free licences. They belong to no account, so their real author is named
-- with every photo. Memes without an author are the app's own, and the app signs them "WoofFlip".
alter table woofflip_private.photos
  add column credit_author text check (char_length(credit_author) between 1 and 100),
  add column credit_url text check (credit_url ~ '^https://www\.flickr\.com/photos/[A-Za-z0-9_@-]+/[0-9]+$'),
  add column credit_licence text check (credit_licence in ('cc-by', 'cc0', 'public-domain')),
  -- The part that must stay in view when the photo is cropped.
  add column focus text check (focus ~ '^[0-9]{1,3}% [0-9]{1,3}%$'),
  add constraint photos_credit_complete check (num_nulls(credit_author, credit_url, credit_licence) in (0, 3));
alter table woofflip_private.memes alter column author drop not null;

create or replace function woofflip_private.photo_card(p woofflip_private.photos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'type', 'photo', 'id', p.id, 'photoId', p.id, 'name', p.name, 'description', p.description,
    'kind', p.kind, 'breed', p.breed, 'path', p.path, 'remixable', p.remixable, 'focus', p.focus,
    'credit', case when p.credit_author is not null then
      jsonb_build_object('author', p.credit_author, 'url', p.credit_url, 'licence', p.credit_licence) end,
    'sourceDeleted', p.source_deleted_at is not null, 'status', p.status,
    'author', case when p.source_deleted_at is null then (select nick from woofflip_private.profiles where id = p.owner) end,
    'mine', p.owner is not distinct from auth.uid() and p.owner is not null,
    'petWet', p.pet_wet_consent_at is not null and p.owner is not distinct from auth.uid(),
    'likes', (select count(*) from woofflip_private.votes v where v.photo_id = p.id and v.liked),
    'remixes', (select count(*) from woofflip_private.memes m where m.photo_id = p.id and woofflip_private.meme_visible(m, p))
  )
$$;

-- Same as before, but a meme without an author can be voted on too.
create or replace function woofflip_private.cast_vote(p_target woofflip_private.target_type, p_id uuid, p_liked boolean) returns void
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
    where m.id = p_id and woofflip_private.meme_visible(m, p) and m.author is distinct from uid
    on conflict do nothing;
  end if;
end $$;

-- Same as before, but nobody can pose as the app.
create or replace function woofflip_private.create_profile(p_nick text, p_adult boolean, p_terms text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_adult is not true then perform woofflip_private.fail('adult_required'); end if;
  if p_nick is null or p_nick !~ '^[[:alnum:]._-]{3,20}$' then perform woofflip_private.fail('nick_invalid'); end if;
  if regexp_replace(lower(p_nick), '[._-]', '', 'g') like '%woofflip%' then perform woofflip_private.fail('nick_taken'); end if;
  insert into woofflip_private.profiles (id, nick, terms_version) values (woofflip_private.require_access(), p_nick, p_terms)
  on conflict (id) do nothing;
exception when unique_violation then perform woofflip_private.fail('nick_taken');
end $$;
