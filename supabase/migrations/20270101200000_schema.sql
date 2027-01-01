-- The server is shared with other apps. It has already made the empty `woofflip` schema, which the API
-- exposes, and `private.is_member`, which knows who was invited to which app. Tables stay here, in a schema
-- the API does not expose, and clients reach them only through the functions in the next migration.
create schema woofflip_private;
revoke all on schema woofflip_private from public, anon;
grant usage on schema woofflip_private to authenticated;

create type woofflip_private.content_status as enum ('pending', 'live', 'hidden');
create type woofflip_private.pet_kind as enum ('dog', 'cat', 'other');
create type woofflip_private.meme_style as enum ('classic', 'bubble', 'label');
create type woofflip_private.target_type as enum ('photo', 'meme');

create table woofflip_private.profiles (
  id uuid primary key references auth.users on delete cascade,
  nick text not null check (nick ~ '^[[:alnum:]._-]{3,20}$'),
  adult_confirmed_at timestamptz not null default now(),
  terms_version text not null,
  banned_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index profiles_nick_key on woofflip_private.profiles (lower(nick));

create table woofflip_private.photos (
  id uuid primary key default gen_random_uuid(),
  -- Null once the owner's account is gone but their photo's memes were kept.
  owner uuid references woofflip_private.profiles on delete cascade,
  -- Null once the owner has deleted the original.
  path text unique,
  name text not null check (char_length(name) <= 40),
  description text not null default '' check (char_length(description) <= 120),
  kind woofflip_private.pet_kind not null,
  breed text check (char_length(breed) <= 40),
  has_people boolean not null default false,
  remixable boolean not null default true,
  pet_wet_consent_at timestamptz,
  terms_version text not null,
  status woofflip_private.content_status not null default 'pending',
  -- Set by a moderator; later reports no longer hide the photo on their own.
  cleared_at timestamptz,
  source_deleted_at timestamptz,
  created_at timestamptz not null default now(),
  check ((path is null) = (source_deleted_at is not null))
);
create index photos_owner_idx on woofflip_private.photos (owner);
create index photos_status_idx on woofflip_private.photos (status, created_at desc);

-- Texts and stickers placed by hand ---------------------------------------

create function woofflip_private.numbers_between(o jsonb, key text, low numeric, high numeric) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(o -> key) = 'number' then (o ->> key)::numeric between low and high else false end
$$;

create function woofflip_private.spot_ok(s jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(s) = 'object' and s - array['x', 'y', 'size'] = '{}'
    and woofflip_private.numbers_between(s, 'x', 0, 100) and woofflip_private.numbers_between(s, 'y', 0, 100)
    and woofflip_private.numbers_between(s, 'size', 0.5, 2)
$$;

-- Any short name is fine, so a new sticker needs no migration. The app skips names it does not know.
create function woofflip_private.sticker_ok(s jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(s) = 'object' and s - array['name', 'x', 'y', 'size', 'turn'] = '{}'
    and jsonb_typeof(s -> 'name') = 'string' and s ->> 'name' ~ '^[a-z]{2,20}$'
    and woofflip_private.numbers_between(s, 'x', 0, 100) and woofflip_private.numbers_between(s, 'y', 0, 100)
    and woofflip_private.numbers_between(s, 'size', 0.3, 3) and woofflip_private.numbers_between(s, 'turn', -180, 180)
$$;

create function woofflip_private.sticker_count(layout jsonb) returns int
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(layout -> 'stickers') = 'array' then jsonb_array_length(layout -> 'stickers') else 0 end
$$;

create function woofflip_private.layout_ok(layout jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(layout) <> 'object' or layout - array['top', 'bottom', 'stickers'] <> '{}' then return false; end if;
  if layout ? 'top' and woofflip_private.spot_ok(layout -> 'top') is not true then return false; end if;
  if layout ? 'bottom' and woofflip_private.spot_ok(layout -> 'bottom') is not true then return false; end if;
  if not layout ? 'stickers' then return true; end if;
  if jsonb_typeof(layout -> 'stickers') <> 'array' or woofflip_private.sticker_count(layout) > 8 then return false; end if;
  return not exists (
    select 1 from jsonb_array_elements(layout -> 'stickers') s where woofflip_private.sticker_ok(s) is not true
  );
end $$;

create table woofflip_private.memes (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references woofflip_private.photos on delete cascade,
  author uuid not null references woofflip_private.profiles on delete cascade,
  top_text text not null default '' check (char_length(top_text) <= 60),
  bottom_text text not null default '' check (char_length(bottom_text) <= 60),
  style woofflip_private.meme_style not null,
  layout jsonb not null default '{}' check (woofflip_private.layout_ok(layout)),
  -- A finished picture, made only when the original is deleted and the meme stays.
  image_path text unique,
  status woofflip_private.content_status not null default 'live',
  cleared_at timestamptz,
  created_at timestamptz not null default now(),
  check (btrim(top_text || bottom_text) <> '' or woofflip_private.sticker_count(layout) > 0)
);
create index memes_photo_idx on woofflip_private.memes (photo_id);
create index memes_author_idx on woofflip_private.memes (author);

create table woofflip_private.votes (
  id bigint generated always as identity primary key,
  voter uuid not null references woofflip_private.profiles on delete cascade,
  photo_id uuid references woofflip_private.photos on delete cascade,
  meme_id uuid references woofflip_private.memes on delete cascade,
  liked boolean not null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(photo_id, meme_id) = 1),
  unique (voter, photo_id),
  unique (voter, meme_id)
);
create index votes_photo_idx on woofflip_private.votes (photo_id);
create index votes_meme_idx on woofflip_private.votes (meme_id);
create index votes_day_idx on woofflip_private.votes (created_at);

create table woofflip_private.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null references woofflip_private.profiles on delete cascade,
  photo_id uuid references woofflip_private.photos on delete cascade,
  meme_id uuid references woofflip_private.memes on delete cascade,
  reason text not null check (reason in ('stolen', 'person', 'cruelty', 'adult', 'hate', 'other')),
  note text not null default '' check (char_length(note) <= 500),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(photo_id, meme_id) = 1),
  unique (reporter, photo_id),
  unique (reporter, meme_id)
);
create index reports_photo_idx on woofflip_private.reports (photo_id);
create index reports_meme_idx on woofflip_private.reports (meme_id);

create table woofflip_private.blocks (
  blocker uuid not null references woofflip_private.profiles on delete cascade,
  blocked uuid not null references woofflip_private.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);
create index blocks_blocked_idx on woofflip_private.blocks (blocked);

create table woofflip_private.notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references woofflip_private.profiles on delete cascade,
  kind text not null,
  photo_id uuid references woofflip_private.photos on delete cascade,
  data jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notices_user_idx on woofflip_private.notices (user_id, created_at desc);
create index notices_photo_idx on woofflip_private.notices (photo_id);

create table woofflip_private.admins (user_id uuid primary key references auth.users on delete cascade);

-- Why something was taken down, kept for appeals after the content itself is gone.
create table woofflip_private.decisions (
  id bigint generated always as identity primary key,
  target woofflip_private.target_type not null,
  target_id uuid not null,
  author uuid,
  reason text not null,
  decided_by uuid,
  decided_at timestamptz not null default now()
);

-- Files left behind by deleted content. Whoever deleted the content may remove them, and so may a moderator.
create table woofflip_private.trash (
  path text primary key,
  deleted_by uuid references auth.users on delete set null
);

alter table woofflip_private.profiles enable row level security;
alter table woofflip_private.photos enable row level security;
alter table woofflip_private.memes enable row level security;
alter table woofflip_private.votes enable row level security;
alter table woofflip_private.reports enable row level security;
alter table woofflip_private.blocks enable row level security;
alter table woofflip_private.notices enable row level security;
alter table woofflip_private.admins enable row level security;
alter table woofflip_private.decisions enable row level security;
alter table woofflip_private.trash enable row level security;
revoke all on all tables in schema woofflip_private from anon, authenticated;

-- Kept memes outlive the account of the person who deleted the original.
create function woofflip_private.detach_kept_photos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update woofflip_private.photos set owner = null where owner = old.id and source_deleted_at is not null;
  return old;
end $$;
create trigger detach_kept_photos before delete on woofflip_private.profiles
for each row execute function woofflip_private.detach_kept_photos();
