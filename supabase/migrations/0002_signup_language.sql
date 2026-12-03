-- =========================================================
-- Depo · Phase 2 · Save the app language chosen at sign-up
-- Paste into Supabase → SQL Editor → Run (after 0001).
-- =========================================================

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_lang text := new.raw_user_meta_data->>'language';
begin
  insert into public.profiles (id, username, full_name, language)
  values (
    new.id,
    coalesce(lower(new.raw_user_meta_data->>'username'),
             'user_' || substr(replace(new.id::text, '-', ''), 1, 8)),
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    case when v_lang in ('en','fr','ar','es','it') then v_lang else 'en' end
  );
  return new;
end $$;
