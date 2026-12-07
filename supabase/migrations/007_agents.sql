-- 007: agenter til boligmarkedsanalyser (tal fra Danmarks Statistik; AI-kommentar kun hvis AI er aktiv)
create table if not exists public.ai_agents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'market_analysis' check (kind in ('market_analysis')),
  region_codes text[] not null default '{000}',
  categories text[] not null default '{0111,2103}',
  instruction text,
  use_ai boolean not null default false,
  interval_days int not null default 7 check (interval_days >= 1),
  publish_mode text not null default 'draft' check (publish_mode in ('draft','auto')),
  enabled boolean not null default false,
  last_run_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.ai_agents(id) on delete cascade,
  status text not null check (status in ('ok','skipped','error')),
  message text,
  report_ids uuid[] not null default '{}',
  used_ai boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.ai_agents enable row level security;
alter table public.agent_runs enable row level security;
create policy agents_staff_select on public.ai_agents for select using (public.is_staff());
create policy agents_admin_all on public.ai_agents for all using (public.is_admin()) with check (public.is_admin());
create policy runs_staff_select on public.agent_runs for select using (public.is_staff());
create policy runs_admin_all on public.agent_runs for all using (public.is_admin()) with check (public.is_admin());
grant all on public.ai_agents, public.agent_runs to anon, authenticated, service_role;
insert into public.admin_settings (key, value, description) values
  ('agents.monthly_ai_runs_cap', 'null', 'Maks. antal AI-kørsler pr. måned på tværs af agenter. null = ingen grænse.')
on conflict (key) do nothing;
