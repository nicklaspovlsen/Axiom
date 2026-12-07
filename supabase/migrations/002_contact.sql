-- Henvendelser fra kontaktformularen. Offentligheden må kun oprette, personale læser.
create table public.contact_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  message text not null,
  handled boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.contact_requests enable row level security;
create policy contact_insert on public.contact_requests for insert with check (
  length(name) between 1 and 200 and length(email) between 3 and 320 and length(message) between 1 and 5000);
create policy contact_staff on public.contact_requests for all using (public.is_staff()) with check (public.is_staff());
