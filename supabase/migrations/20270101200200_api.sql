-- What the API offers. These run with the caller's own rights and only pass the call on, after checking that
-- the person was invited. The functions of the previous migration do the work.

create function woofflip.get_viewer() returns jsonb
language sql set search_path = '' as $$
  select woofflip_private.get_viewer();
$$;

create function woofflip.create_profile(p_nick text, p_adult boolean, p_terms text) returns void
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.create_profile(p_nick, p_adult, p_terms);
$$;

create function woofflip.get_deck(p_kind woofflip_private.pet_kind default null) returns jsonb
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.get_deck(p_kind);
$$;

create function woofflip.cast_vote(p_target woofflip_private.target_type, p_id uuid, p_liked boolean) returns void
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.cast_vote(p_target, p_id, p_liked);
$$;

create function woofflip.undo_vote(p_target woofflip_private.target_type, p_id uuid) returns void
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.undo_vote(p_target, p_id);
$$;

create function woofflip.get_ranking() returns jsonb
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.get_ranking();
$$;

create function woofflip.get_photo(p_id uuid) returns jsonb
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.get_photo(p_id);
$$;

create function woofflip.get_mine() returns jsonb
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.get_mine();
$$;

create function woofflip.mark_notices_read() returns void
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.mark_notices_read();
$$;

create function woofflip.add_photo(
  p_path text, p_name text, p_description text, p_kind woofflip_private.pet_kind, p_breed text,
  p_has_people boolean, p_owns boolean, p_licence boolean, p_pet_wet boolean, p_terms text
) returns uuid
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.add_photo(
    p_path, p_name, p_description, p_kind, p_breed, p_has_people, p_owns, p_licence, p_pet_wet, p_terms
  );
$$;

create function woofflip.add_meme(
  p_photo uuid, p_top text, p_bottom text, p_style woofflip_private.meme_style, p_layout jsonb default '{}'
) returns uuid
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.add_meme(p_photo, p_top, p_bottom, p_style, p_layout);
$$;

create function woofflip.set_remixable(p_id uuid, p_on boolean) returns void
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.set_remixable(p_id, p_on);
$$;

create function woofflip.withdraw_pet_wet(p_id uuid) returns void
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.withdraw_pet_wet(p_id);
$$;

create function woofflip.delete_photo(p_id uuid, p_keep jsonb default null) returns text[]
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.delete_photo(p_id, p_keep);
$$;

create function woofflip.delete_kept_memes(p_id uuid) returns text[]
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.delete_kept_memes(p_id);
$$;

create function woofflip.delete_meme(p_id uuid) returns text[]
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.delete_meme(p_id);
$$;

create function woofflip.report_content(
  p_target woofflip_private.target_type, p_id uuid, p_reason text, p_note text
) returns void
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.report_content(p_target, p_id, p_reason, p_note);
$$;

create function woofflip.block_author(p_target woofflip_private.target_type, p_id uuid) returns void
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.block_author(p_target, p_id);
$$;

create function woofflip.unblock(p_nick text) returns void
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.unblock(p_nick);
$$;

create function woofflip.get_queue() returns jsonb
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.get_queue();
$$;

create function woofflip.get_trash() returns text[]
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.get_trash();
$$;

create function woofflip.moderate(
  p_target woofflip_private.target_type, p_id uuid, p_approve boolean, p_reason text default '', p_ban boolean default false
) returns text[]
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.moderate(p_target, p_id, p_approve, p_reason, p_ban);
$$;

create function woofflip.delete_my_data() returns text[]
language sql set search_path = '' as $$
  select woofflip_private.require_access();
  select woofflip_private.delete_my_data();
$$;

revoke execute on all functions in schema woofflip, woofflip_private from public, anon;
grant execute on all functions in schema woofflip to authenticated;
grant execute on function
  woofflip_private.require_access, woofflip_private.can_read_file, woofflip_private.can_delete_file,
  woofflip_private.is_active, woofflip_private.get_viewer, woofflip_private.create_profile,
  woofflip_private.get_deck, woofflip_private.cast_vote, woofflip_private.undo_vote,
  woofflip_private.get_ranking, woofflip_private.get_photo, woofflip_private.get_mine,
  woofflip_private.mark_notices_read, woofflip_private.add_photo, woofflip_private.add_meme,
  woofflip_private.set_remixable, woofflip_private.withdraw_pet_wet, woofflip_private.delete_photo,
  woofflip_private.delete_kept_memes, woofflip_private.delete_meme, woofflip_private.report_content,
  woofflip_private.block_author, woofflip_private.unblock, woofflip_private.get_queue,
  woofflip_private.get_trash, woofflip_private.moderate, woofflip_private.delete_my_data
to authenticated;
