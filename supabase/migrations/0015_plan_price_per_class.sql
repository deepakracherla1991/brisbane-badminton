-- Brisbane Badminton — price plans per class (migration 0015)
--
-- A plan can be priced per class: the term price is the price per class × the number of
-- classes in the term (plans.lessons), so changing the number of classes changes the price.
-- Plans without a price per class keep their fixed term price.
-- The database works out the term price, so bookings and checkout always use the same total.
-- Run after 0014. Safe to run more than once.

alter table public.plans add column if not exists price_per_class_cents integer;
alter table public.plans drop constraint if exists plans_price_per_class_check;
alter table public.plans add constraint plans_price_per_class_check check (price_per_class_cents is null or price_per_class_cents >= 0);

create or replace function public.plan_price_from_classes()
returns trigger
language plpgsql
as $$
begin
  if new.price_per_class_cents is not null then
    new.price_cents := new.price_per_class_cents * new.lessons;
  end if;
  return new;
end;
$$;

drop trigger if exists plans_price_from_classes on public.plans;
create trigger plans_price_from_classes
  before insert or update on public.plans
  for each row execute function public.plan_price_from_classes();
