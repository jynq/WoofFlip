-- Tables are closed to clients. Everything goes through the functions in the next migration,
-- so each rule (visibility, limits, ownership) lives in one place.
create schema if not exists private;
revoke all on schema private from public;

create type public.content_status as enum ('pending', 'live', 'hidden');
create type public.pet_kind as enum ('dog', 'cat', 'other');
create type public.meme_style as enum ('classic', 'bubble', 'label');
create type public.target_type as enum ('photo', 'meme');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  nick text not null check (nick ~ '^[[:alnum:]._-]{3,20}$'),
  adult_confirmed_at timestamptz not null default now(),
  terms_version text not null,
  banned_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index profiles_nick_key on public.profiles (lower(nick));

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  -- Null once the owner's account is gone but their photo's memes were kept.
  owner uuid references public.profiles on delete cascade,
  -- Null once the owner has deleted the original.
  path text unique,
  name text not null check (char_length(name) <= 40),
  description text not null default '' check (char_length(description) <= 120),
  kind public.pet_kind not null,
  breed text check (char_length(breed) <= 40),
  has_people boolean not null default false,
  remixable boolean not null default true,
  pet_wet_consent_at timestamptz,
  terms_version text not null,
  status public.content_status not null default 'pending',
  -- Set by a moderator; later reports no longer hide the photo on their own.
  cleared_at timestamptz,
  flags text[] not null default '{}',
  source_deleted_at timestamptz,
  created_at timestamptz not null default now(),
  check ((path is null) = (source_deleted_at is not null))
);
create index photos_owner_idx on public.photos (owner);
create index photos_status_idx on public.photos (status, created_at desc);

create table public.memes (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos on delete cascade,
  author uuid not null references public.profiles on delete cascade,
  top_text text not null default '' check (char_length(top_text) <= 60),
  bottom_text text not null default '' check (char_length(bottom_text) <= 60),
  style public.meme_style not null,
  -- A finished picture, made only when the original is deleted and the meme stays.
  image_path text unique,
  status public.content_status not null default 'live',
  cleared_at timestamptz,
  flags text[] not null default '{}',
  created_at timestamptz not null default now(),
  check (btrim(top_text || bottom_text) <> '')
);
create index memes_photo_idx on public.memes (photo_id);
create index memes_author_idx on public.memes (author);

create table public.votes (
  id bigint generated always as identity primary key,
  voter uuid not null references auth.users on delete cascade,
  photo_id uuid references public.photos on delete cascade,
  meme_id uuid references public.memes on delete cascade,
  liked boolean not null,
  -- Votes without an account count for less in the ranking.
  weight real not null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(photo_id, meme_id) = 1),
  unique (voter, photo_id),
  unique (voter, meme_id)
);
create index votes_photo_idx on public.votes (photo_id);
create index votes_meme_idx on public.votes (meme_id);
create index votes_day_idx on public.votes (created_at);

create table public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null references auth.users on delete cascade,
  photo_id uuid references public.photos on delete cascade,
  meme_id uuid references public.memes on delete cascade,
  reason text not null check (reason in ('stolen', 'person', 'cruelty', 'adult', 'hate', 'other')),
  note text not null default '' check (char_length(note) <= 500),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(photo_id, meme_id) = 1),
  unique (reporter, photo_id),
  unique (reporter, meme_id)
);
create index reports_photo_idx on public.reports (photo_id);
create index reports_meme_idx on public.reports (meme_id);

create table public.blocks (
  blocker uuid not null references auth.users on delete cascade,
  blocked uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);
create index blocks_blocked_idx on public.blocks (blocked);

create table public.notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null,
  photo_id uuid references public.photos on delete cascade,
  data jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notices_user_idx on public.notices (user_id, created_at desc);
create index notices_photo_idx on public.notices (photo_id);

create table private.admins (user_id uuid primary key references auth.users on delete cascade);

-- Why something was taken down, kept for appeals after the content itself is gone.
create table private.decisions (
  id bigint generated always as identity primary key,
  target public.target_type not null,
  target_id uuid not null,
  author uuid,
  reason text not null,
  decided_by uuid,
  decided_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.photos enable row level security;
alter table public.memes enable row level security;
alter table public.votes enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;
alter table public.notices enable row level security;
alter table private.admins enable row level security;
alter table private.decisions enable row level security;
revoke all on all tables in schema public from anon, authenticated;

-- Kept memes outlive the account of the person who deleted the original.
create function private.detach_kept_photos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.photos set owner = null where owner = old.id and source_deleted_at is not null;
  return old;
end $$;
create trigger detach_kept_photos before delete on public.profiles
for each row execute function private.detach_kept_photos();
