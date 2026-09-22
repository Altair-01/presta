-- Couverture nationale : chaque fiche est rattachée à une des 14 régions du
-- Sénégal, et la recherche peut porter sur une région ou sur tout le pays.

create table if not exists public.regions (
  code text primary key,
  nom text not null,
  sort_order int not null
);

alter table public.regions enable row level security;

create policy "regions_lecture_publique"
  on public.regions for select
  to anon, authenticated
  using (true);

grant select on public.regions to anon, authenticated;

insert into public.regions (code, nom, sort_order) values
  ('dakar', 'Dakar', 1),
  ('thies', 'Thiès', 2),
  ('saint-louis', 'Saint-Louis', 3),
  ('diourbel', 'Diourbel', 4),
  ('louga', 'Louga', 5),
  ('fatick', 'Fatick', 6),
  ('kaolack', 'Kaolack', 7),
  ('kaffrine', 'Kaffrine', 8),
  ('matam', 'Matam', 9),
  ('tambacounda', 'Tambacounda', 10),
  ('kedougou', 'Kédougou', 11),
  ('kolda', 'Kolda', 12),
  ('sedhiou', 'Sédhiou', 13),
  ('ziguinchor', 'Ziguinchor', 14)
on conflict (code) do update set nom = excluded.nom, sort_order = excluded.sort_order;

alter table public.prestataires
  add column if not exists region text references public.regions(code);

-- Les fiches existantes ont été créées à Dakar.
update public.prestataires set region = 'dakar' where region is null;

alter table public.prestataires alter column region set default 'dakar';
alter table public.prestataires alter column region set not null;

create index if not exists prestataires_region_idx on public.prestataires (region);

comment on column public.prestataires.region is
  'Région du Sénégal où le prestataire exerce ; le quartier et la ville la précisent.';
