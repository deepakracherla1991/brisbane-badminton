-- Brisbane Badminton — admins manage, merge and delete family accounts (migration 0024)
--
-- Admin → Families can:
--   * edit an account's name and mobile number,
--   * merge one account into another (players, bookings and enrolment forms move across, then the
--     emptied account and its login are deleted),
--   * delete an account that has no bookings (its login, profile and players are removed).
-- Admin accounts can't be merged or deleted here. Every change is written to the audit log.
-- Run after 0023. Safe to run more than once.

create or replace function public.admin_update_account(p_id uuid, p_full_name text, p_phone text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Only the academy can do this.' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_full_name, ''))) = 0 then raise exception 'Enter a name.' using errcode = '22023'; end if;
  update public.profiles
     set full_name = left(btrim(p_full_name), 120),
         phone = nullif(left(btrim(coalesce(p_phone, '')), 30), '')
   where id = p_id;
  if not found then raise exception 'Account not found.' using errcode = 'P0002'; end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values (auth.uid(), 'account.update', 'profile', p_id::text, jsonb_build_object('full_name', p_full_name, 'phone', p_phone));
end $$;

create or replace function public.admin_merge_accounts(p_from uuid, p_into uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_from public.profiles;
  v_into public.profiles;
  v_players int;
  v_bookings int;
begin
  if not public.is_admin() then raise exception 'Only the academy can do this.' using errcode = '42501'; end if;
  if p_from = p_into then raise exception 'Choose two different accounts.' using errcode = '22023'; end if;
  select * into v_from from public.profiles where id = p_from for update;
  select * into v_into from public.profiles where id = p_into for update;
  if v_from.id is null or v_into.id is null then raise exception 'Account not found.' using errcode = 'P0002'; end if;
  if v_from.role = 'admin' then raise exception 'Admin accounts can''t be merged.' using errcode = '42501'; end if;

  -- Players keep their details; they join the end of the family order.
  update public.students set owner_id = p_into, sibling_order = null where owner_id = p_from;
  get diagnostics v_players = row_count;
  update public.bookings set parent_id = p_into where parent_id = p_from;
  get diagnostics v_bookings = row_count;
  update public.enrolment_applications set user_id = p_into where user_id = p_from;

  -- Fill in contact details the kept account is missing.
  update public.profiles
     set full_name = coalesce(nullif(full_name, ''), v_from.full_name),
         phone = coalesce(nullif(phone, ''), v_from.phone)
   where id = p_into;

  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (auth.uid(), 'account.merge', 'profile', p_into::text,
          jsonb_build_object('merged_from', p_from, 'email', v_from.email, 'full_name', v_from.full_name),
          jsonb_build_object('players', v_players, 'bookings', v_bookings));

  -- The emptied account: its login goes too (the profile is removed with it).
  delete from auth.users where id = p_from;
  delete from public.profiles where id = p_from;

  return jsonb_build_object('players', v_players, 'bookings', v_bookings);
end $$;

create or replace function public.admin_delete_account(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.profiles;
begin
  if not public.is_admin() then raise exception 'Only the academy can do this.' using errcode = '42501'; end if;
  select * into v from public.profiles where id = p_id for update;
  if v.id is null then raise exception 'Account not found.' using errcode = 'P0002'; end if;
  if v.role = 'admin' then raise exception 'Admin accounts can''t be deleted here.' using errcode = '42501'; end if;
  if p_id = auth.uid() then raise exception 'You can''t delete your own account.' using errcode = '42501'; end if;
  if exists (select 1 from public.bookings where parent_id = p_id) then
    raise exception 'This account has bookings. Delete its bookings first, or merge it into another account to keep them.' using errcode = '23503';
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, before)
  values (auth.uid(), 'account.delete', 'profile', p_id::text,
          jsonb_build_object('email', v.email, 'full_name', v.full_name, 'phone', v.phone,
                             'players', (select coalesce(jsonb_agg(full_name), '[]'::jsonb) from public.students where owner_id = p_id)));
  -- Deleting the login removes the profile and its players (on delete cascade).
  delete from auth.users where id = p_id;
  delete from public.profiles where id = p_id;
end $$;

revoke all on function public.admin_update_account(uuid, text, text) from public, anon;
revoke all on function public.admin_merge_accounts(uuid, uuid) from public, anon;
revoke all on function public.admin_delete_account(uuid) from public, anon;
grant execute on function public.admin_update_account(uuid, text, text) to authenticated;
grant execute on function public.admin_merge_accounts(uuid, uuid) to authenticated;
grant execute on function public.admin_delete_account(uuid) to authenticated;
