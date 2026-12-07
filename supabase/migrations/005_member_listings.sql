-- Medlemsboliger: et medlem kan frivilligt gøre en bolig synlig for andre medlemmer (uden præcis adresse).
-- Selve salget formidles ikke her. Interesse sendes til AXIOM, som kontakter ejeren.
create table if not exists public.member_listings (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null unique references public.properties(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  status text not null default 'active' check (status in ('active','paused','closed')),
  asking_price bigint,                         -- øre, valgfri. Kun hvis ejeren selv angiver den.
  note text,
  postal_code text, city text, property_type text,
  area_m2 numeric(8,1), rooms numeric(3,1), floor int, energy_label text,
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists member_listings_status on public.member_listings(status);

create table if not exists public.listing_interests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.member_listings(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  message text,
  status text not null default 'new' check (status in ('new','in_contact','closed','declined')),
  created_at timestamptz not null default now(),
  unique (listing_id, member_id)
);

alter table public.member_listings enable row level security;
alter table public.listing_interests enable row level security;

create policy ml_owner_all on public.member_listings for all
  using (member_id = public.current_member_id()) with check (member_id = public.current_member_id());
create policy ml_members_read on public.member_listings for select
  using (status = 'active' and public.current_member_id() is not null);
create policy ml_staff_all on public.member_listings for all using (public.is_staff()) with check (public.is_staff());

create policy li_insert on public.listing_interests for insert
  with check (member_id = public.current_member_id()
    and exists (select 1 from public.member_listings l where l.id = listing_id and l.status = 'active' and l.member_id <> public.current_member_id()));
create policy li_own_select on public.listing_interests for select using (member_id = public.current_member_id());
create policy li_owner_select on public.listing_interests for select
  using (exists (select 1 from public.member_listings l where l.id = listing_id and l.member_id = public.current_member_id()));
create policy li_own_delete on public.listing_interests for delete using (member_id = public.current_member_id());
create policy li_staff_all on public.listing_interests for all using (public.is_staff()) with check (public.is_staff());

grant all on public.member_listings, public.listing_interests to anon, authenticated, service_role;
