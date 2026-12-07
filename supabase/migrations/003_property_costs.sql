-- Ejer- og energiudgifter til dashboardets boligøkonomi. Beløb pr. måned i øre. Valgfrie.
alter table public.properties
  add column monthly_owner_cost bigint,
  add column monthly_energy_cost bigint;
