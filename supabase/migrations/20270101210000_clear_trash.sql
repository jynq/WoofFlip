-- A row is only needed while its file exists. Without this it would keep the id of whoever deleted the file.
create or replace function woofflip_private.get_trash() returns text[]
language plpgsql security definer set search_path = '' as $$
begin
  if not woofflip_private.is_admin() then perform woofflip_private.fail('not_allowed'); end if;
  delete from woofflip_private.trash t
  where not exists (select 1 from storage.objects o where o.bucket_id = 'woofflip' and o.name = t.path);
  return (select coalesce(array_agg(path), '{}') from woofflip_private.trash);
end $$;
