-- A file must stay the one the moderator saw for as long as a photo or a meme uses it.
-- Deleting content removes its row first, so the clean-up that follows still works.
create function woofflip_private.file_in_use(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from woofflip_private.photos where path = p_path)
    or exists (select 1 from woofflip_private.memes where image_path = p_path)
$$;
revoke execute on function woofflip_private.file_in_use from public, anon;
grant execute on function woofflip_private.file_in_use to authenticated;

alter policy "WoofFlip: members upload photos" on storage.objects
with check (bucket_id = 'woofflip' and (select private.is_member('woofflip'))
  and (storage.foldername(name))[1] in ('originals', 'kept') and (select woofflip_private.is_active())
  and not woofflip_private.file_in_use(name));

alter policy "WoofFlip: delete own and discarded photos" on storage.objects
using (bucket_id = 'woofflip' and (select private.is_member('woofflip'))
  and (owner_id = (select auth.uid())::text or woofflip_private.can_delete_file(name))
  and not woofflip_private.file_in_use(name));

-- A discarded file that is used again is no longer trash.
create or replace function woofflip_private.get_trash() returns text[]
language plpgsql security definer set search_path = '' as $$
begin
  if not woofflip_private.is_admin() then perform woofflip_private.fail('not_allowed'); end if;
  delete from woofflip_private.trash t
  where woofflip_private.file_in_use(t.path)
    or not exists (select 1 from storage.objects o where o.bucket_id = 'woofflip' and o.name = t.path);
  return (select coalesce(array_agg(path), '{}') from woofflip_private.trash);
end $$;
