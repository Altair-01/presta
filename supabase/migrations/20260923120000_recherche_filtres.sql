-- Filtres de recherche : budget maximum, note minimale, et disponibles
-- seulement le jour demandé. Le type des arguments change : drop puis create.

drop function if exists public.rechercher_prestataires(text, text, text, date, int);

create or replace function public.rechercher_prestataires(
  terme text default null,
  zone text default null,
  region text default null,
  jour date default null,
  budget_max int default null,
  note_min numeric default null,
  dispo_seulement boolean default false,
  limite int default 20
)
returns table (
  id uuid,
  nom_entreprise text,
  quartier text,
  ville text,
  a_partir_de_fcfa integer,
  metier text,
  note_moyenne numeric,
  nb_avis bigint,
  etat_jour text,
  photo text,
  region text
)
language sql
stable
security invoker
set search_path = public
as $$
  with criteres as (
    select nullif(public.sans_accent(trim(terme)), '') as t,
           nullif(public.sans_accent(trim(zone)), '') as z
  ),
  candidats as (
    select p.*, m.label as metier, f.label as famille
    from public.prestataires p
    join public.categories m on m.id = p.category_id
    left join public.categories f on f.id = m.parent_id
    cross join criteres c
    where p.verifie
      and (rechercher_prestataires.region is null or p.region = rechercher_prestataires.region)
      and (c.t is null
           or public.sans_accent(m.label) like '%' || c.t || '%'
           or public.sans_accent(f.label) like '%' || c.t || '%'
           or public.sans_accent(p.nom_entreprise) like '%' || c.t || '%')
      and (c.z is null
           or public.sans_accent(p.quartier) like '%' || c.z || '%'
           or public.sans_accent(p.ville) like '%' || c.z || '%'
           or exists (select 1 from unnest(p.zones_intervention) zi
                      where public.sans_accent(zi) like '%' || c.z || '%'))
  )
  , evalues as (
    select
      k.id, k.nom_entreprise, k.quartier, k.ville, k.a_partir_de_fcfa, k.metier, k.verifie_at, k.photos[1] as photo, k.region,
      n.note_moyenne, coalesce(n.nb_avis, 0) as nb_avis,
      case
        when jour is null then null
        when jour < current_date then 'passe'
        when not exists (select 1 from public.ouvertures_du_jour(k.id, jour)) then 'ferme'
        when exists (select 1 from public.occupations_du_jour(k.id, jour) oc
                     where oc.debut = 0 and oc.fin = 1440) then 'pris'
        else 'libre'
      end as etat_jour
    from candidats k
    left join public.prestataires_notes n on n.prestataire_id = k.id
  )
  select e.id, e.nom_entreprise, e.quartier, e.ville, e.a_partir_de_fcfa, e.metier,
         e.note_moyenne, e.nb_avis, e.etat_jour, e.photo, e.region
  from evalues e
  where (budget_max is null or (e.a_partir_de_fcfa is not null and e.a_partir_de_fcfa <= budget_max))
    and (note_min is null or (e.note_moyenne is not null and e.note_moyenne >= note_min))
    and (not coalesce(dispo_seulement, false) or e.etat_jour = 'libre')
  -- Disponibles ce jour-là d'abord, puis les mieux notés.
  order by (e.etat_jour is null or e.etat_jour = 'libre') desc,
           e.note_moyenne desc nulls last,
           e.nb_avis desc,
           e.verifie_at asc
  limit least(greatest(coalesce(limite, 20), 1), 50);
$$;

grant execute on function public.rechercher_prestataires(text, text, text, date, int, numeric, boolean, int) to anon, authenticated;
