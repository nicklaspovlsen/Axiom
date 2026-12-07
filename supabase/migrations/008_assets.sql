-- 008: samlet formue ud over bolig (aktier, krypto, kontanter, gæld). Indtastet af medlemmet.
create table if not exists public.member_assets (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  kind text not null check (kind in ('stock','fund','crypto','cash','pension','other','debt')),
  name text not null,
  symbol text,                                -- fx BTC. Bruges til live kurs for krypto
  quantity numeric,
  value bigint,                               -- øre. Selvindtastet værdi (bruges hvis der ikke er live kurs)
  as_of date not null default current_date,   -- hvornår medlemmet opgjorde værdien
  source text not null default 'manual' check (source in ('manual','csv')),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists member_assets_member on public.member_assets(member_id);
alter table public.member_assets enable row level security;
create policy ma_own_all on public.member_assets for all using (member_id = public.current_member_id()) with check (member_id = public.current_member_id());
create policy ma_staff_select on public.member_assets for select using (public.is_staff());
grant all on public.member_assets to anon, authenticated, service_role;
