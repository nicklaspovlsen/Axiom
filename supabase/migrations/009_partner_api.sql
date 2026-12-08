-- 009: Partner-API. Nøgler gemmes ALDRIG i databasen, kun navnet på miljøvariablen (prefix).
alter table public.partners drop constraint if exists partners_category_check;
alter table public.partners add constraint partners_category_check check (category in
  ('bank','realkredit','forsikring','pension','maegler','arkitekt','entreprenoer','haandvaerker','koekken','interioer','energi','flytning','boligadvokat','byggesagkyndig'));

alter table public.partners add column if not exists integration_mode text not null default 'manual' check (integration_mode in ('manual','webhook'));
alter table public.partners add column if not exists webhook_url text;
alter table public.partners add column if not exists env_prefix text;      -- fx SPAREKASSEN -> PARTNER_SPAREKASSEN_API_KEY / _WEBHOOK_SECRET
alter table public.partner_referrals add column if not exists delivered_at timestamptz;
alter table public.partner_referrals add column if not exists delivery_error text;
alter table public.partner_referrals add column if not exists external_ref text;  -- partnerens eget sagsnummer
