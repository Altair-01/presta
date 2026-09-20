-- Champs nécessaires aux filtres du dossier : quartier, budget (déjà présent
-- via a_partir_de_fcfa) et zone d'intervention.
alter table public.prestataires
  add column if not exists quartier text,
  add column if not exists zones_intervention text[] not null default '{}';

comment on column public.prestataires.quartier is
  'Quartier de rattachement principal, utilisé par le filtre de recherche.';
comment on column public.prestataires.zones_intervention is
  'Quartiers ou villes où le prestataire accepte de se déplacer.';

create index if not exists prestataires_quartier_idx on public.prestataires (quartier);
