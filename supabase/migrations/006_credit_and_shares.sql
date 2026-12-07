-- 006: saleskredit (anciennitet) og datapakker til samarbejdsmæglere

-- Mægler som partnerkategori
alter table public.partners drop constraint if exists partners_category_check;
alter table public.partners add constraint partners_category_check check (category in
  ('bank','realkredit','forsikring','arkitekt','entreprenoer','haandvaerker','koekken','interioer','energi','flytning','boligadvokat','byggesagkyndig','maegler'));

alter table public.property_sales add column if not exists partner_id uuid references public.partners(id) on delete set null;

-- Kreditkonto: hver postering gemmes. Optjening er positiv, brug negativ.
create table if not exists public.sale_credit_entries (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  kind text not null check (kind in ('accrual','use','adjustment','expiry')),
  amount bigint not null,                      -- øre, inkl. moms
  period date,                                 -- første dag i måneden for 'accrual'
  sale_id uuid references public.property_sales(id) on delete set null,
  note text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create unique index if not exists sale_credit_one_accrual on public.sale_credit_entries(member_id, period) where kind = 'accrual';
create index if not exists sale_credit_member on public.sale_credit_entries(member_id, created_at desc);
alter table public.sale_credit_entries enable row level security;
create policy sce_select on public.sale_credit_entries for select using (member_id = public.current_member_id() or public.is_staff());
create policy sce_staff_all on public.sale_credit_entries for all using (public.is_staff()) with check (public.is_staff());

-- Datapakker: medlemmets eget, afgrænsede udvalg af data, delt via et tidsbegrænset link
create table if not exists public.sale_shares (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  sale_id uuid references public.property_sales(id) on delete cascade,
  partner_id uuid references public.partners(id) on delete set null,
  token text not null unique,
  snapshot jsonb not null,
  document_ids uuid[] not null default '{}',
  include_photo boolean not null default false,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  opened_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.sale_shares enable row level security;
create policy ss_member_select on public.sale_shares for select using (member_id = public.current_member_id() or public.is_staff());
create policy ss_member_insert on public.sale_shares for insert with check (member_id = public.current_member_id());
create policy ss_member_update on public.sale_shares for update using (member_id = public.current_member_id()) with check (member_id = public.current_member_id());
create policy ss_staff_all on public.sale_shares for all using (public.is_staff()) with check (public.is_staff());

insert into public.admin_settings (key, value, description) values
  ('credit.model', '{"enabled": false, "accrual_percent": null, "waiting_months": 12, "cap_per_sale": null, "attribution_months": null, "text": ""}', 'Saleskredit: andel af kontingent der bliver til kredit, ventetid, loft pr. salg og tilskrivningsperiode. Slået fra, til vilkår er godkendt.'),
  ('share.expiry_days', '14', 'Antal dage et delingslink til en mægler er gyldigt')
on conflict (key) do nothing;

grant all on public.sale_credit_entries, public.sale_shares to anon, authenticated, service_role;
