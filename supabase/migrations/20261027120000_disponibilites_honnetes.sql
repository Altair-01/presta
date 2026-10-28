-- Audit fonctionnel du 27/10/2026, lot P0-1 (docs/product) : une disponibilité supposée n'est plus
-- présentée comme confirmée.
--
-- Sans horaire hebdomadaire, un prestataire est réputé toujours disponible (règle inchangée : ses
-- demandes passent). Mais la fiche disait « Libre », la carte « Disponible ce jour », et la recherche
-- le classait devant ceux qui ont publié leurs horaires. Les deux fonctions publiques disent désormais
-- si les horaires du jour sont publiés (`horaires_publies`) ; les écrans affichent « À confirmer »
-- quand ils ne le sont pas. La colonne s'ajoute à la fin : les builds distribuées l'ignorent.

/** Horaires publiés ce jour-là : une semaine type, ou une exception datée pour ce jour. */
create or replace function public.horaires_publies(presta uuid, jour date)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.disponibilites_hebdo h where h.prestataire_id = presta)
      or exists (select 1 from public.disponibilites d where d.prestataire_id = presta and d.date = jour);
$$;
revoke all on function public.horaires_publies(uuid, date) from public, anon, authenticated;
grant execute on function public.horaires_publies(uuid, date) to service_role;

-- ─── Calendrier d'un prestataire ──────────────────────────────────────────────
drop function public.calendrier_prestataire(uuid, date, date);
create function public.calendrier_prestataire(presta uuid, du date, au date)
returns table (jour date, etat text, ouvertures jsonb, occupations jsonb, horaires_publies boolean)
language sql
stable
security definer
set search_path = public
as $$
  select
    j::date,
    case
      when j::date < current_date then 'passe'
      when not exists (select 1 from public.ouvertures_du_jour(presta, j::date)) then 'ferme'
      when exists (select 1 from public.saturations_du_jour(presta, j::date) s
                   where s.debut = 0 and s.fin = 1440) then 'pris'
      else 'libre'
    end,
    coalesce((select jsonb_agg(jsonb_build_array(o.debut, o.fin) order by o.debut)
              from public.ouvertures_du_jour(presta, j::date) o), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_array(s.debut, s.fin) order by s.debut)
              from public.saturations_du_jour(presta, j::date) s), '[]'::jsonb),
    public.horaires_publies(presta, j::date)
  from generate_series(du, least(au, du + 92), interval '1 day') as j
  -- Seuls les prestataires publiés (ou soi-même) exposent leur calendrier.
  where exists (select 1 from public.prestataires p
                where p.id = presta and (p.verifie or p.profil_id = auth.uid()));
$$;
revoke all on function public.calendrier_prestataire(uuid, date, date) from public;
grant execute on function public.calendrier_prestataire(uuid, date, date) to anon, authenticated, service_role;

-- ─── Recherche ────────────────────────────────────────────────────────────────
-- Tri : libres aux horaires publiés, puis libres « à confirmer », puis le reste ; la note départage.
-- « Disponibles seulement » garde les deux premiers (décision D1, docs/product/03).
drop function public.rechercher_prestataires(text, text, text, date, integer, numeric, boolean, integer, boolean, uuid);
create function public.rechercher_prestataires(
  terme text default null, zone text default null, region text default null, jour date default null,
  budget_max integer default null, note_min numeric default null, dispo_seulement boolean default false,
  limite integer default 20, urgence boolean default false, categorie uuid default null
)
returns table (id uuid, nom_entreprise text, quartier text, ville text, a_partir_de_fcfa integer, metier text,
               note_moyenne numeric, nb_avis bigint, etat_jour text, photo text, region text, slug text,
               horaires_publies boolean)
language sql
stable
security definer
set search_path = public
as $$
  with criteres as (
    select nullif(replace(replace(replace(public.sans_accent(trim(rechercher_prestataires.terme)), '\', '\\'), '%', '\%'), '_', '\_'), '') as t,
           nullif(replace(replace(replace(public.sans_accent(trim(rechercher_prestataires.zone)),  '\', '\\'), '%', '\%'), '_', '\_'), '') as z
  ),
  candidats as (
    select p.id, p.nom_entreprise, p.quartier, p.ville, p.a_partir_de_fcfa, p.verifie_at,
           p.photos[1] as photo, p.region, coalesce(p.metier_libre, m.label) as metier, p.slug,
           s.note_moyenne::numeric as note_moyenne, coalesce(s.nb_avis, 0)::bigint as nb_avis
    from public.prestataires p
    join public.profils titulaire on titulaire.id = p.profil_id and titulaire.statut_compte = 'actif'
    join public.categories m on m.id = p.category_id and m.actif
    left join public.categories fam on fam.id = m.parent_id
    left join public.regions rg on rg.code = p.region
    left join public.prestataires_stats s on s.prestataire_id = p.id
    cross join criteres c
    where p.verifie
      and coalesce(fam.actif, true)
      and coalesce(rg.actif, true)
      and (rechercher_prestataires.region is null or p.region = rechercher_prestataires.region)
      and (rechercher_prestataires.categorie is null
           or m.id = rechercher_prestataires.categorie or m.parent_id = rechercher_prestataires.categorie)
      and (c.t is null or p.recherche_texte like '%' || c.t || '%' escape '\')
      and (c.z is null or p.recherche_zone like '%' || c.z || '%' escape '\')
      and (not coalesce(rechercher_prestataires.urgence, false)
           or exists (select 1 from public.prestations pr
                      where pr.prestataire_id = p.id and pr.actif and pr.accepte_urgence))
      and (rechercher_prestataires.budget_max is null
           or (p.a_partir_de_fcfa is not null and p.a_partir_de_fcfa <= rechercher_prestataires.budget_max))
      and (rechercher_prestataires.note_min is null
           or (s.note_moyenne is not null and s.note_moyenne >= rechercher_prestataires.note_min))
    order by s.note_moyenne desc nulls last, coalesce(s.nb_avis, 0) desc, p.verifie_at asc
    limit case when rechercher_prestataires.jour is null
               then least(greatest(coalesce(rechercher_prestataires.limite, 20), 1), 50)
               else 300 end
  ),
  evalues as (
    select k.*,
      case
        when rechercher_prestataires.jour is null then null
        when rechercher_prestataires.jour < current_date then 'passe'
        when not exists (select 1 from public.ouvertures_du_jour(k.id, rechercher_prestataires.jour)) then 'ferme'
        when exists (select 1 from public.saturations_du_jour(k.id, rechercher_prestataires.jour) s
                     where s.debut = 0 and s.fin = 1440) then 'pris'
        else 'libre'
      end as etat_jour,
      public.horaires_publies(k.id, coalesce(rechercher_prestataires.jour, current_date)) as horaires_publies
    from candidats k
  )
  select e.id, e.nom_entreprise, e.quartier, e.ville, e.a_partir_de_fcfa, e.metier,
         e.note_moyenne, e.nb_avis, e.etat_jour, e.photo, e.region, e.slug, e.horaires_publies
  from evalues e
  where (not coalesce(rechercher_prestataires.dispo_seulement, false) or e.etat_jour = 'libre')
  order by (e.etat_jour is null or e.etat_jour = 'libre') desc,
           (e.etat_jour = 'libre' and e.horaires_publies) desc nulls last,
           e.note_moyenne desc nulls last,
           e.nb_avis desc,
           e.verifie_at asc
  limit least(greatest(coalesce(rechercher_prestataires.limite, 20), 1), 50);
$$;
revoke all on function public.rechercher_prestataires(text, text, text, date, integer, numeric, boolean, integer, boolean, uuid) from public;
grant execute on function public.rechercher_prestataires(text, text, text, date, integer, numeric, boolean, integer, boolean, uuid)
  to anon, authenticated, service_role;
