-- Recherche de l'accueil : quoi (métier, famille ou nom), où (quartier, ville
-- ou zone d'intervention), quand (état du prestataire ce jour-là).
-- Sans critère, renvoie les prestataires populaires.

create extension if not exists unaccent with schema extensions;

-- unaccent() n'est pas immutable ; cette enveloppe l'est, pour pouvoir
-- l'utiliser dans des comparaisons sans surprise.
create or replace function public.sans_accent(t text)
returns text
language sql
immutable
parallel safe
set search_path = public, extensions
as $$
  select lower(extensions.unaccent('extensions.unaccent', coalesce(t, '')));
$$;

create or replace function public.rechercher_prestataires(
  terme text default null,
  zone text default null,
  jour date default null,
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
  etat_jour text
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
      k.id, k.nom_entreprise, k.quartier, k.ville, k.a_partir_de_fcfa, k.metier, k.verifie_at,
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
         e.note_moyenne, e.nb_avis, e.etat_jour
  from evalues e
  -- Disponibles ce jour-là d'abord, puis les mieux notés.
  order by (e.etat_jour is null or e.etat_jour = 'libre') desc,
           e.note_moyenne desc nulls last,
           e.nb_avis desc,
           e.verifie_at asc
  limit least(greatest(coalesce(limite, 20), 1), 50);
$$;

grant execute on function public.sans_accent(text) to anon, authenticated;
grant execute on function public.rechercher_prestataires(text, text, date, int) to anon, authenticated;
