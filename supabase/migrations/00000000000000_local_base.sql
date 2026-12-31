-- What the shared server already has, for a local database only. It is never run on the server.
create schema private;
grant usage on schema private to authenticated;

create table private.app_members (
  app text not null,
  user_id uuid not null references auth.users on delete cascade,
  primary key (user_id, app)
);
alter table private.app_members enable row level security;

create function private.is_member(app_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.app_members where app = app_name and user_id = (select auth.uid()))
$$;
revoke all on function private.is_member(text) from public, anon;
grant execute on function private.is_member(text) to authenticated;

create schema woofflip;
grant usage on schema woofflip to authenticated, service_role;
alter default privileges revoke execute on functions from public;
