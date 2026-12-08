-- AXIOM platform: initial schema
-- Alle beløb gemmes i øre (integer). Rækkeniveau-sikkerhed (RLS) er slået til på alle tabeller.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Brugere og medlemmer
-- ---------------------------------------------------------------------------
create table public.profiles (               -- Users
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role text not null default 'member' check (role in ('member','advisor','admin')),
  created_at timestamptz not null default now()
);

create table public.members (                -- Members
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  status text not null default 'onboarding' check (status in ('onboarding','active','paused','canceled')),
  onboarding_step int not null default 1,
  onboarding_completed boolean not null default false,
  goals jsonb not null default '[]'::jsonb,
  stripe_customer_id text,
  joined_at timestamptz,                     -- sættes når første betaling/prøveperiode er bekræftet
  canceled_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Hjælpefunktioner til adgangskontrol
-- ---------------------------------------------------------------------------
create or replace function public.current_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.members where user_id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('admin','advisor') from public.profiles where id = auth.uid()), false)
$$;

-- Opret profil og medlem automatisk ved ny bruger
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone');
  insert into public.members (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Medlemskab og betaling
-- ---------------------------------------------------------------------------
create table public.membership_plans (       -- MembershipPlans
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price_amount bigint not null check (price_amount >= 0),   -- øre, inkl. moms
  currency text not null default 'DKK',
  billing_interval text not null default 'month' check (billing_interval in ('month','year')),
  trial_days int not null default 0,
  features jsonb not null default '[]'::jsonb,
  stripe_price_id text,
  is_active boolean not null default true,
  is_public boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.subscriptions (          -- Subscriptions
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  plan_id uuid references public.membership_plans(id),
  status text not null default 'incomplete'
    check (status in ('incomplete','trialing','active','past_due','canceled','unpaid')),
  stripe_subscription_id text unique,
  promo_code text,
  trial_end timestamptz,
  current_period_end timestamptz,
  started_at timestamptz,
  canceled_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.subscriptions(member_id);

create table public.payments (               -- Payments
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  amount bigint not null,
  currency text not null default 'DKK',
  status text not null check (status in ('succeeded','failed','refunded','pending')),
  stripe_invoice_id text unique,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.payments(member_id);

-- ---------------------------------------------------------------------------
-- Boliger, vurderinger, økonomi, forsikring
-- ---------------------------------------------------------------------------
create table public.properties (             -- Properties (et medlem kan have flere)
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  address text not null,
  address_id text,                           -- id fra adresseregisteret, hvis opslag er aktivt
  postal_code text,
  city text,
  property_type text check (property_type in ('ejerlejlighed','villa','raekkehus','andelsbolig','fritidshus','andet')),
  area_m2 numeric(8,1),
  rooms numeric(3,1),
  floor int,
  has_elevator boolean,
  has_balcony boolean,
  energy_label text,
  condition text check (condition in ('daarlig','middel','god','meget_god')),
  purchase_date date,
  purchase_price bigint,                     -- øre
  renovations jsonb not null default '[]'::jsonb,
  image_path text,
  is_primary boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.properties(member_id);

create table public.property_valuations (    -- PropertyValuations
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  kind text not null check (kind in ('automatic','professional','manual')),
  estimate bigint not null,                  -- øre
  low bigint,
  high bigint,
  source text not null,                      -- fx "AXIOM-ejendomsmægler Louise Hartmann"
  valuation_date date not null default current_date,
  factors jsonb not null default '[]'::jsonb,
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.property_valuations(property_id, valuation_date desc);

create table public.property_transactions (  -- PropertyTransactions
  id uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties(id) on delete cascade,
  kind text not null check (kind in ('own_history','comparable')),
  address text,
  sale_date date,
  price bigint,
  area_m2 numeric(8,1),
  source text not null,
  source_date date,
  created_at timestamptz not null default now()
);

create table public.documents (              -- Documents
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  category text not null check (category in
    ('koebsaftale','skoede','laan','forsikring','energimaerke','ejerforening','renovering','garanti','vurdering','salg','andet')),
  title text not null,
  storage_path text not null,
  mime_type text,
  size_bytes bigint,
  ai_analysis_allowed boolean not null default false,   -- brugerens samtykke til AI-analyse af netop dette dokument
  analysis_status text not null default 'none' check (analysis_status in ('none','pending','done','failed')),
  analysis_summary text,
  created_at timestamptz not null default now()
);
create index on public.documents(member_id);

create table public.mortgage_loans (         -- MortgageLoans
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  lender text,
  lender_kind text check (lender_kind in ('bank','realkredit')),
  loan_type text,                            -- fx fastforrentet, F5, kontantlån
  balance bigint,                            -- restgæld, øre
  interest_rate numeric(5,3),                -- procent
  contribution_rate numeric(5,3),            -- bidragssats, procent
  amortization text,                         -- afdragsfri / annuitet / serie
  term_years int,
  monthly_payment bigint,
  document_id uuid references public.documents(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.mortgage_loans(property_id);

create table public.insurance_policies (     -- InsurancePolicies
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  insurer text,
  policy_type text,                          -- fx husforsikring, indboforsikring
  annual_premium bigint,
  deductible bigint,
  coverage jsonb not null default '[]'::jsonb,
  renewal_date date,
  document_id uuid references public.documents(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.insurance_policies(property_id);

-- ---------------------------------------------------------------------------
-- Rapporter, anbefalinger, besparelser, loyalitet
-- ---------------------------------------------------------------------------
create table public.market_reports (         -- MarketReports
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members(id) on delete cascade,   -- null = generel rapport
  region text,
  title text not null,
  sections jsonb not null default '[]'::jsonb,   -- [{heading, body, source, source_date}] – kilde og dato er påkrævet
  period_start date,
  period_end date,
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.recommendations (        -- Recommendations
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  property_id uuid references public.properties(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  basis jsonb not null default '{}'::jsonb,  -- hvilke data anbefalingen bygger på
  status text not null default 'new' check (status in ('new','seen','dismissed','done')),
  created_at timestamptz not null default now()
);
create index on public.recommendations(member_id);

create table public.savings (                -- Savings
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  kind text not null check (kind in ('realized','potential')),
  category text not null check (category in ('bank','realkredit','forsikring','energi','andet')),
  annual_amount bigint not null,
  description text,
  evidence_document_id uuid references public.documents(id) on delete set null,
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  -- En realiseret besparelse skal være dokumenteret og verificeret af personale
  constraint realized_requires_proof check (
    kind <> 'realized' or (evidence_document_id is not null and verified_by is not null and verified_at is not null)
  )
);
create index on public.savings(member_id);

create table public.loyalty_benefits (       -- LoyaltyBenefits
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  benefit_key text not null,
  title text not null,
  status text not null default 'earned' check (status in ('earned','used','expired')),
  details jsonb not null default '{}'::jsonb,
  earned_at timestamptz not null default now()
);
create index on public.loyalty_benefits(member_id);

-- ---------------------------------------------------------------------------
-- Samtykker, partnere og henvisninger
-- ---------------------------------------------------------------------------
create table public.consents (               -- Consents
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  kind text not null check (kind in ('terms','privacy','marketing','ai_processing','partner_sharing','document_analysis')),
  partner_id uuid,                           -- sat for partner_sharing
  granted boolean not null,
  text_version text not null default 'udkast',
  shared_fields jsonb not null default '[]'::jsonb,      -- hvilke oplysninger der må deles
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index on public.consents(member_id);

create table public.partners (               -- Partners
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null check (category in
    ('bank','realkredit','forsikring','arkitekt','entreprenoer','haandvaerker','koekken','interioer','energi','flytning','boligadvokat','byggesagkyndig')),
  description text,
  website text,
  contact_email text,
  status text not null default 'draft' check (status in ('draft','active','paused')),
  created_at timestamptz not null default now()
);
alter table public.consents add constraint consents_partner_fk foreign key (partner_id) references public.partners(id) on delete set null;

create table public.partner_agreements (     -- PartnerAgreements
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  model text not null check (model in ('annual_fee','per_qualified_referral','per_completed_customer','custom')),
  amount bigint,
  terms text,
  member_benefit text,                       -- vises for medlemmer
  starts_on date,
  ends_on date,
  status text not null default 'draft' check (status in ('draft','active','ended')),
  created_at timestamptz not null default now()
);

create table public.partner_referrals (      -- PartnerReferrals
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  partner_id uuid references public.partners(id) on delete set null,
  consent_id uuid not null references public.consents(id),
  category text not null,
  request_type text,                         -- fx "konkurrerende banktilbud"
  message text,
  status text not null default 'requested'
    check (status in ('requested','sent','in_contact','offer_received','completed','declined','canceled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.partner_referrals(member_id);

-- ---------------------------------------------------------------------------
-- Salg og renovering
-- ---------------------------------------------------------------------------
create table public.property_sales (         -- PropertySales
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  status text not null default 'requested' check (status in
    ('requested','valuation','preparation','listed','offers','sold','handover','completed','canceled')),
  visibility text not null default 'public' check (visibility in ('public','discreet')),
  asking_price bigint,
  advisor_id uuid references public.profiles(id),
  notes text,
  created_at timestamptz not null default now()
);

create table public.sale_activities (        -- SaleActivities
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.property_sales(id) on delete cascade,
  kind text not null check (kind in ('viewing','buyer_interest','offer','negotiation','document','milestone','note')),
  title text not null,
  detail text,
  occurred_at timestamptz not null default now(),
  visible_to_member boolean not null default true,
  created_by uuid references public.profiles(id)
);

create table public.renovation_projects (    -- RenovationProjects
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  property_id uuid references public.properties(id) on delete cascade,
  title text not null,
  category text,
  status text not null default 'idea' check (status in ('idea','planning','in_progress','completed')),
  budget bigint,
  actual_cost bigint,
  completed_on date,
  notes text,
  created_at timestamptz not null default now()
);

create table public.inspiration_articles (   -- InspirationArticles
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category text not null,
  title text not null,
  summary text,
  body text,
  cover_path text,
  cost_estimate_low bigint,                  -- vises kun hvis udfyldt og med kilde
  cost_estimate_high bigint,
  value_effect_note text,
  estimate_source text,
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.saved_inspiration (
  member_id uuid not null references public.members(id) on delete cascade,
  article_id uuid not null references public.inspiration_articles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (member_id, article_id)
);

-- ---------------------------------------------------------------------------
-- Notifikationer, AI, logning, indstillinger
-- ---------------------------------------------------------------------------
create table public.notifications (          -- Notifications
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications(member_id, created_at desc);

create table public.notification_preferences (
  member_id uuid primary key references public.members(id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb   -- {kind: {dashboard: bool, email: bool, push: bool}}
);

create table public.ai_conversations (       -- AIConversations
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  title text,
  created_at timestamptz not null default now()
);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index on public.ai_messages(conversation_id, created_at);

create table public.audit_logs (             -- AuditLogs
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.admin_settings (         -- AdminSettings
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

create table public.integrations (           -- status for integrationspanelet (faktisk status afledes også af miljøvariabler)
  key text primary key,
  name text not null,
  data_source text,
  capabilities text,
  last_sync_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Rækkeniveau-sikkerhed
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- profiles / members
create policy profiles_self_select on public.profiles for select using (id = auth.uid() or public.is_staff());
create policy profiles_self_update on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));   -- kan ikke ændre egen rolle
create policy profiles_admin_all on public.profiles for all using (public.is_admin()) with check (public.is_admin());

create policy members_self_select on public.members for select using (user_id = auth.uid() or public.is_staff());
create policy members_self_update on public.members for update using (user_id = auth.uid())
  with check (user_id = auth.uid() and status = (select status from public.members where user_id = auth.uid())
              and joined_at is not distinct from (select joined_at from public.members where user_id = auth.uid()));
create policy members_admin_all on public.members for all using (public.is_admin()) with check (public.is_admin());

-- planer: offentligt læsbare når aktive og offentlige
create policy plans_public_select on public.membership_plans for select using ((is_active and is_public) or public.is_staff());
create policy plans_admin_all on public.membership_plans for all using (public.is_admin()) with check (public.is_admin());

-- abonnement og betalinger: medlemmet læser, kun server (service role) og admin skriver
create policy subs_select on public.subscriptions for select using (member_id = public.current_member_id() or public.is_staff());
create policy subs_admin on public.subscriptions for all using (public.is_admin()) with check (public.is_admin());
create policy pay_select on public.payments for select using (member_id = public.current_member_id() or public.is_staff());
create policy pay_admin on public.payments for all using (public.is_admin()) with check (public.is_admin());

-- boliger og alt der hører under dem
create policy prop_own on public.properties for all
  using (member_id = public.current_member_id() or public.is_staff())
  with check (member_id = public.current_member_id() or public.is_staff());

create policy val_select on public.property_valuations for select
  using (exists (select 1 from public.properties p where p.id = property_id and (p.member_id = public.current_member_id() or public.is_staff())));
create policy val_member_insert on public.property_valuations for insert
  with check (kind = 'manual' and exists (select 1 from public.properties p where p.id = property_id and p.member_id = public.current_member_id()));
create policy val_staff_all on public.property_valuations for all using (public.is_staff()) with check (public.is_staff());

create policy tx_select on public.property_transactions for select
  using (property_id is null or exists (select 1 from public.properties p where p.id = property_id and (p.member_id = public.current_member_id() or public.is_staff())));
create policy tx_staff_all on public.property_transactions for all using (public.is_staff()) with check (public.is_staff());

create policy loan_own on public.mortgage_loans for all
  using (exists (select 1 from public.properties p where p.id = property_id and (p.member_id = public.current_member_id() or public.is_staff())))
  with check (exists (select 1 from public.properties p where p.id = property_id and (p.member_id = public.current_member_id() or public.is_staff())));
create policy ins_own on public.insurance_policies for all
  using (exists (select 1 from public.properties p where p.id = property_id and (p.member_id = public.current_member_id() or public.is_staff())))
  with check (exists (select 1 from public.properties p where p.id = property_id and (p.member_id = public.current_member_id() or public.is_staff())));

create policy doc_own on public.documents for all
  using (member_id = public.current_member_id() or public.is_staff())
  with check (member_id = public.current_member_id() or public.is_staff());

-- rapporter
create policy rep_select on public.market_reports for select
  using ((status = 'published' and (member_id is null or member_id = public.current_member_id())) or public.is_staff());
create policy rep_staff_all on public.market_reports for all using (public.is_staff()) with check (public.is_staff());

-- anbefalinger: medlemmet læser og ændrer status; personale/server opretter
create policy rec_select on public.recommendations for select using (member_id = public.current_member_id() or public.is_staff());
create policy rec_update on public.recommendations for update using (member_id = public.current_member_id()) with check (member_id = public.current_member_id());
create policy rec_staff_all on public.recommendations for all using (public.is_staff()) with check (public.is_staff());

-- besparelser og loyalitet: kun personale skriver
create policy sav_select on public.savings for select using (member_id = public.current_member_id() or public.is_staff());
create policy sav_staff_all on public.savings for all using (public.is_staff()) with check (public.is_staff());
create policy loy_select on public.loyalty_benefits for select using (member_id = public.current_member_id() or public.is_staff());
create policy loy_staff_all on public.loyalty_benefits for all using (public.is_staff()) with check (public.is_staff());

-- samtykker: medlemmet kan oprette og tilbagekalde egne
create policy con_select on public.consents for select using (member_id = public.current_member_id() or public.is_staff());
create policy con_insert on public.consents for insert with check (member_id = public.current_member_id());
create policy con_update on public.consents for update using (member_id = public.current_member_id()) with check (member_id = public.current_member_id());

-- partnere: kun aktive er synlige for medlemmer
create policy partners_select on public.partners for select using (status = 'active' or public.is_staff());
create policy partners_admin_all on public.partners for all using (public.is_admin()) with check (public.is_admin());
create policy agr_select on public.partner_agreements for select using (public.is_staff());
create policy agr_admin_all on public.partner_agreements for all using (public.is_admin()) with check (public.is_admin());

-- henvisninger kræver gyldigt, ikke tilbagekaldt samtykke fra samme medlem
create policy ref_select on public.partner_referrals for select using (member_id = public.current_member_id() or public.is_staff());
create policy ref_insert on public.partner_referrals for insert with check (
  member_id = public.current_member_id()
  and exists (select 1 from public.consents c
              where c.id = consent_id and c.member_id = public.current_member_id()
                and c.granted and c.revoked_at is null and c.kind = 'partner_sharing'));
create policy ref_staff_all on public.partner_referrals for all using (public.is_staff()) with check (public.is_staff());

-- salg
create policy sale_select on public.property_sales for select using (member_id = public.current_member_id() or public.is_staff());
create policy sale_insert on public.property_sales for insert
  with check (member_id = public.current_member_id() and status = 'requested');
create policy sale_staff_all on public.property_sales for all using (public.is_staff()) with check (public.is_staff());
create policy act_select on public.sale_activities for select using (
  public.is_staff() or (visible_to_member and exists (select 1 from public.property_sales s where s.id = sale_id and s.member_id = public.current_member_id())));
create policy act_staff_all on public.sale_activities for all using (public.is_staff()) with check (public.is_staff());

create policy reno_own on public.renovation_projects for all
  using (member_id = public.current_member_id() or public.is_staff())
  with check (member_id = public.current_member_id() or public.is_staff());

create policy insp_select on public.inspiration_articles for select using (is_published or public.is_staff());
create policy insp_staff_all on public.inspiration_articles for all using (public.is_staff()) with check (public.is_staff());
create policy saved_own on public.saved_inspiration for all
  using (member_id = public.current_member_id()) with check (member_id = public.current_member_id());

create policy notif_select on public.notifications for select using (member_id = public.current_member_id() or public.is_staff());
create policy notif_update on public.notifications for update using (member_id = public.current_member_id()) with check (member_id = public.current_member_id());
create policy notif_staff_all on public.notifications for all using (public.is_staff()) with check (public.is_staff());
create policy nprefs_own on public.notification_preferences for all
  using (member_id = public.current_member_id()) with check (member_id = public.current_member_id());

create policy aic_own on public.ai_conversations for all
  using (member_id = public.current_member_id()) with check (member_id = public.current_member_id());
create policy aim_own on public.ai_messages for all
  using (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.member_id = public.current_member_id()))
  with check (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.member_id = public.current_member_id()));

create policy audit_select on public.audit_logs for select using (public.is_admin());
create policy audit_insert on public.audit_logs for insert with check (public.is_staff());

create policy settings_select on public.admin_settings for select using (true);
create policy settings_admin_all on public.admin_settings for all using (public.is_admin()) with check (public.is_admin());
create policy integ_staff on public.integrations for select using (public.is_staff());
create policy integ_admin_all on public.integrations for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Lager til dokumenter: privat bucket, hver bruger kun egen mappe (member_id/...)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('documents', 'documents', false) on conflict (id) do nothing;

create policy docs_storage_select on storage.objects for select
  using (bucket_id = 'documents' and ((storage.foldername(name))[1] = public.current_member_id()::text or public.is_staff()));
create policy docs_storage_insert on storage.objects for insert
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = public.current_member_id()::text);
create policy docs_storage_delete on storage.objects for delete
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = public.current_member_id()::text);

-- ---------------------------------------------------------------------------
-- Standardindstillinger. Intet forretningsvilkår er hardcodet i koden.
-- ---------------------------------------------------------------------------
insert into public.membership_plans (name, description, price_amount, billing_interval, trial_days, features, sort_order)
values ('AXIOM Medlemskab', 'Standardplan. Pris og indhold ændres i administrationspanelet.', 50000, 'month', 0,
        '["Løbende overblik over boligformue","Personlig AI-boligassistent","Dokumentcenter","Adgang til boligrådgivere"]'::jsonb, 1);

insert into public.admin_settings (key, value, description) values
  ('loyalty.model',      '{"configured": false, "tiers": []}', 'Anciennitet og salgsfordele. Ikke konfigureret, før modellen er juridisk og økonomisk godkendt.'),
  ('sale.terms',         '{"approved": false, "text": ""}',    'Betingelser for salærfrit salg. Må ikke vises som tilbud, før approved = true.'),
  ('legal.status',       '{"terms": "draft", "privacy": "draft", "cookies": "draft", "sales_terms": "draft", "partners": "draft", "automated_estimates": "draft"}', 'Status for juridiske dokumenter'),
  ('ai.enabled',         'true',                               'Slå AXIOM AI til eller fra'),
  ('ai.system_note',     '""',                                 'Ekstra instruktion til AXIOM AI'),
  ('notifications.kinds','["new_transactions","value_change","rate_change","new_savings","partner_benefits","market_report","benefit_change","sale_update","review_due"]', 'Tilgængelige notifikationstyper'),
  ('site.contact_email', '"kontakt@axiom.dk"',                 'Kontaktadresse på hjemmesiden');

insert into public.integrations (key, name, data_source, capabilities) values
  ('stripe',       'Stripe',                      'Stripe',                         'Abonnementsbetaling'),
  ('ai',           'AI-udbyder',                  'Anthropic eller OpenAI',         'AXIOM AI, dokumentanalyse'),
  ('address',      'Adresseregister',             'Dataforsyningen / udbyder',      'Adresseopslag og BBR-opslag'),
  ('market_data',  'Licenserede boligmarkedsdata','Ikke valgt',                     'Automatisk vurdering, handler, markedsrapporter'),
  ('bank',         'Bankintegrationer',           'Godkendt udbyder (ikke valgt)',  'Kontooverblik'),
  ('insurance',    'Forsikringspartnere',         'Ikke indgået',                   'Tilbud og henvisninger'),
  ('email',        'E-mail og notifikationer',    'Ikke valgt',                     'Ugentlige rapporter, notifikationer'),
  ('microsoft365', 'Microsoft 365',               'Microsoft',                      'Kalender, mail'),
  ('accounting',   'Regnskab (Dinero eller tilsvarende)', 'Ikke valgt',             'Bogføring af betalinger'),
  ('crm',          'CRM',                         'Ikke valgt',                     'Salgssager og leads'),
  ('mitid',        'MitID',                       'Godkendt leverandør (ikke valgt)','Sikker login');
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
-- Ejer- og energiudgifter til dashboardets boligøkonomi. Beløb pr. måned i øre. Valgfrie.
alter table public.properties
  add column monthly_owner_cost bigint,
  add column monthly_energy_cost bigint;
-- Standardrettigheder, som Supabase normalt giver. Adgang styres stadig af RLS pr. tabel.
-- Kør denne, hvis public-skemaet er nulstillet (drop schema public) eller tabeller er oprettet uden standardrettigheder.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all functions in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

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
