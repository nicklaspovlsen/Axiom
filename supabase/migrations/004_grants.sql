-- Standardrettigheder, som Supabase normalt giver. Adgang styres stadig af RLS pr. tabel.
-- Kør denne, hvis public-skemaet er nulstillet (drop schema public) eller tabeller er oprettet uden standardrettigheder.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all functions in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
