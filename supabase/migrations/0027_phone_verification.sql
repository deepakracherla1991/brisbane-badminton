-- Parent mobile verification by SMS code (Twilio Verify).
-- phone_verified_at is set only by the server (service role) after a correct code.
-- Parents can't set it themselves: their column grants cover full_name, phone,
-- emergency_contact and suburb only.

alter table public.profiles add column if not exists phone_verified_at timestamptz;

-- Changing the number clears the verification, unless the same update also sets
-- a new verification time (the server does that after a correct code).
create or replace function public.profiles_reset_phone_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.phone is distinct from old.phone and new.phone_verified_at is not distinct from old.phone_verified_at then
    new.phone_verified_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_reset_phone_verification on public.profiles;
create trigger profiles_reset_phone_verification
  before update of phone, phone_verified_at on public.profiles
  for each row execute function public.profiles_reset_phone_verification();
