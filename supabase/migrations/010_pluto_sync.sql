-- 010: poster i Samlet formue kan komme fra en automatisk synkronisering med Pluto.
-- Synkroniseringen kører som en planlagt Claude-opgave, der hver morgen sletter medlemmets
-- source='pluto'-poster og indsætter dagens beholdninger. Kun for administratorens egen portefølje.
alter table public.member_assets drop constraint if exists member_assets_source_check;
alter table public.member_assets
  add constraint member_assets_source_check check (source in ('manual','csv','pluto'));
