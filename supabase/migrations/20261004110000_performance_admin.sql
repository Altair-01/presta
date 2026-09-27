-- Audit de performance de l'espace administrateur (lot 4).
--
-- Mesuré sur la base locale chargée d'un volume réaliste (50 000 comptes,
-- 200 000 réservations, 600 000 messages, 1 000 000 d'événements
-- d'authentification) : le tableau de bord passait près d'une seconde en
-- sous-requêtes corrélées, jour par jour, sur des colonnes sans index ; la
-- liste des réservations triait toutes les lignes pour en garder 25 ; le
-- catalogue comptait les réservations métier par métier.

-- ─── Index des lectures d'administration ───────────────────────────────────
-- Listes triées par date de création, périodes du tableau de bord et des
-- statistiques, exports.
create index if not exists reservations_creation_idx on public.reservations (created_at desc, id);
create index if not exists profils_creation_idx on public.profils (created_at desc);
create index if not exists avis_creation_idx on public.avis (created_at desc);
create index if not exists notifications_creation_idx on public.notifications (created_at desc);
create index if not exists conversations_creation_idx on public.conversations (created_at);
-- Volume déclaré (prestations terminées sur une période).
create index if not exists reservations_terminee_idx on public.reservations (terminee_le) where statut = 'terminee';
-- Réservations du jour et à venir.
create index if not exists reservations_actives_date_idx on public.reservations (date_evenement)
  where statut in ('en_attente', 'confirmee');

-- ─── Tableau de bord : séries agrégées en un passage par source ───────────
create or replace function public.admin_tableau_de_bord(du date, au date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  debut date := least(du, au);
  fin date := greatest(du, au);
  pas interval := case when greatest(du, au) - least(du, au) <= 62 then interval '1 day' else interval '1 week' end;
  unite text := case when greatest(du, au) - least(du, au) <= 62 then 'day' else 'week' end;
  res jsonb;
begin
  perform public.exiger('dashboard.read');
  if debut is null or fin is null or fin - debut > 800 then
    raise exception 'Période invalide' using errcode = 'P0001', hint = 'periode_invalide';
  end if;

  with resa as materialized (
    select r.created_at, r.statut, r.acompte_statut, r.prestataire_id
      from public.reservations r
     where r.created_at >= debut and r.created_at < fin + 1
  ),
  compte as (
    select count(*) as total,
           count(*) filter (where statut = 'en_attente') as en_attente,
           count(*) filter (where statut = 'confirmee') as confirmee,
           count(*) filter (where statut = 'refusee') as refusee,
           count(*) filter (where statut = 'annulee') as annulee,
           count(*) filter (where statut = 'terminee') as terminee,
           count(*) filter (where acompte_statut = 'paye') as acomptes_payes
      from resa
  ),
  personnes as (
    select count(*) as total,
           count(*) filter (where created_at >= debut and created_at < fin + 1) as nouveaux,
           count(*) filter (where role = 'client') as clients,
           count(*) filter (where role = 'prestataire') as prestataires,
           count(*) filter (where statut_compte <> 'actif') as sanctionnes
      from public.profils
  ),
  axe as (
    select generate_series(date_trunc(unite, debut::timestamp), fin::timestamp, pas)::date as jour
  ),
  bornes as (
    select min(jour)::timestamptz as bas, (max(jour) + pas)::timestamptz as haut from axe
  ),
  par_jour_resa as (
    select date_trunc(unite, r.created_at)::date as jour, count(*) as n from resa r group by 1
  ),
  par_jour_inscriptions as (
    select date_trunc(unite, p.created_at)::date as jour, count(*) as n
      from public.profils p, bornes b
     where p.created_at >= b.bas and p.created_at < b.haut
     group by 1
  ),
  par_jour_verifications as (
    select date_trunc(unite, f.verifie_at)::date as jour, count(*) as n
      from public.prestataires f, bornes b
     where f.verifie_at >= b.bas and f.verifie_at < b.haut
     group by 1
  ),
  par_jour_volume as (
    select date_trunc(unite, r.terminee_le)::date as jour, sum(public.montant_reservation(r)) as n
      from public.reservations r, bornes b
     where r.statut = 'terminee' and r.terminee_le >= b.bas and r.terminee_le < b.haut
     group by 1
  )
  select jsonb_build_object(
    'periode', jsonb_build_object('du', debut, 'au', fin, 'granularite', case when pas = interval '1 day' then 'jour' else 'semaine' end),
    'utilisateurs', (select jsonb_build_object('total', total, 'nouveaux', nouveaux, 'clients', clients,
                                               'prestataires', prestataires, 'sanctionnes', sanctionnes) from personnes),
    'prestataires', jsonb_build_object(
      'actifs', (select count(*) from public.prestataires f join public.profils p on p.id = f.profil_id
                  where f.verifie and p.statut_compte = 'actif'),
      'en_attente', (select count(*) from public.verifications where statut = 'soumise'),
      'verifies_periode', (select count(*) from public.prestataires where verifie_at >= debut and verifie_at < fin + 1)
    ),
    'reservations', (select to_jsonb(c) from compte c) || jsonb_build_object(
      'aujourdhui', (select count(*) from public.reservations
                      where date_evenement = current_date and statut in ('en_attente', 'confirmee')),
      'a_venir', (select count(*) from public.reservations where statut = 'confirmee' and date_evenement >= current_date),
      'sans_reponse', (select count(*) from public.reservations
                        where statut = 'en_attente' and signalee_sans_reponse_le is not null)
    ),
    'volume_declare', (select coalesce(sum(public.montant_reservation(r)), 0) from public.reservations r
                        where r.statut = 'terminee' and r.terminee_le >= debut and r.terminee_le < fin + 1),
    'avis', (select jsonb_build_object('nombre', count(*), 'moyenne', round(avg(note), 1))
               from public.avis where created_at >= debut and created_at < fin + 1),
    'taux', (select jsonb_build_object(
               'annulation', case when total > 0 then round(annulee::numeric / total, 3) end,
               'confirmation', case when total > 0 then round((confirmee + terminee)::numeric / total, 3) end,
               'refus', case when total > 0 then round(refusee::numeric / total, 3) end)
             from compte),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object(
        'jour', a.jour,
        'reservations', coalesce(r.n, 0),
        'inscriptions', coalesce(i.n, 0),
        'prestataires_verifies', coalesce(v.n, 0),
        'volume', coalesce(m.n, 0)
      ) order by a.jour)
      from axe a
      left join par_jour_resa r on r.jour = a.jour
      left join par_jour_inscriptions i on i.jour = a.jour
      left join par_jour_verifications v on v.jour = a.jour
      left join par_jour_volume m on m.jour = a.jour), '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('famille', x.famille, 'nombre', x.nombre) order by x.nombre desc)
        from (select coalesce(fam.label, m.label) as famille, count(*) as nombre
                from resa r
                join public.prestataires f on f.id = r.prestataire_id
                join public.categories m on m.id = f.category_id
                left join public.categories fam on fam.id = m.parent_id
               group by 1) x), '[]'::jsonb),
    'regions', coalesce((
      select jsonb_agg(jsonb_build_object('region', x.nom, 'prestataires', x.nombre) order by x.nombre desc)
        from (select coalesce(rg.nom, f.region) as nom, count(*) as nombre
                from public.prestataires f
                join public.profils p on p.id = f.profil_id and p.statut_compte = 'actif'
                left join public.regions rg on rg.code = f.region
               where f.verifie
               group by 1) x), '[]'::jsonb)
  ) into res;
  return res;
end;
$$;

-- ─── Catalogue : comptes par métier en un passage ──────────────────────────
create or replace function public.admin_catalogue()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.exiger('catalog.read');
  return coalesce((
    with par_metier as materialized (
      select f.category_id, count(*) as prestataires, count(*) filter (where f.verifie) as verifies
        from public.prestataires f
       group by 1
    ),
    prestations_actives as materialized (
      select f.category_id, count(*) as n
        from public.prestations pr join public.prestataires f on f.id = pr.prestataire_id
       where pr.actif
       group by 1
    ),
    reservations_90j as materialized (
      select f.category_id, count(*) as n
        from public.reservations r join public.prestataires f on f.id = r.prestataire_id
       where r.created_at > now() - interval '90 days'
       group by 1
    )
    select jsonb_agg(jsonb_build_object(
      'id', fam.id, 'key', fam.key, 'label', fam.label, 'hint', fam.hint, 'ordre', fam.sort_order, 'actif', fam.actif,
      'metiers', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', m.id, 'key', m.key, 'label', m.label, 'hint', m.hint, 'ordre', m.sort_order, 'actif', m.actif,
          -- Questions posées au client lors d'une demande (modèle du métier).
          'questions', coalesce(jsonb_array_length(case when jsonb_typeof(m.gabarit -> 'champs') = 'array' then m.gabarit -> 'champs' end), 0),
          'forme', m.gabarit ->> 'forme',
          'prestataires', coalesce(pm.prestataires, 0),
          'verifies', coalesce(pm.verifies, 0),
          'prestations', coalesce(pa.n, 0),
          'reservations_90j', coalesce(r9.n, 0)
        ) order by m.sort_order, m.label)
        from public.categories m
        left join par_metier pm on pm.category_id = m.id
        left join prestations_actives pa on pa.category_id = m.id
        left join reservations_90j r9 on r9.category_id = m.id
       where m.parent_id = fam.id), '[]'::jsonb)
    ) order by fam.sort_order, fam.label)
    from public.categories fam where fam.parent_id is null), '[]'::jsonb);
end;
$$;

-- ─── Réservations : ne trier que la page demandée ──────────────────────────
-- Le total et le montant déclaré restent calculés sur toutes les lignes
-- filtrées ; la page, elle, sort d'un tri borné (ORDER BY … LIMIT) au lieu
-- d'une numérotation de toutes les lignes.
create or replace function public.admin_reservations(recherche text default null, filtre_statut text default null,
                                                     du date default null, au date default null,
                                                     prestataire uuid default null, client uuid default null,
                                                     famille uuid default null, acompte text default null,
                                                     montant_min integer default null, montant_max integer default null,
                                                     sans_reponse boolean default false, tri text default 'creation',
                                                     page integer default 1, taille integer default 25)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t integer := least(greatest(coalesce(taille, 25), 1), 100);
  n integer := greatest(coalesce(page, 1), 1);
  motif text := public.motif_contient(recherche);
  res jsonb;
begin
  if not (public.a_la_permission('bookings.read') or public.a_la_permission('payments.read')) then
    raise exception 'Permission refusée : bookings.read' using errcode = '42501', hint = 'permission_refusee';
  end if;
  with base as materialized (
    select r.id, r.date_evenement, r.heure_debut, r.type_creneau, r.date_fin, r.lieu, r.statut, r.acompte_statut,
           r.created_at, r.prestation_titre, r.urgence, r.serie_rang, r.signalee_sans_reponse_le,
           public.montant_reservation(r) as montant, r.prix_convenu_fcfa is not null as prix_convenu,
           r.client_id, c.nom_complet as client_nom, r.prestataire_id, f.nom_entreprise as prestataire_nom,
           coalesce(fam.label, m.label) as famille
      from public.reservations r
      join public.profils c on c.id = r.client_id
      join public.prestataires f on f.id = r.prestataire_id
      join public.categories m on m.id = f.category_id
      left join public.categories fam on fam.id = m.parent_id
     where (motif is null or r.id::text ilike ltrim(motif, '%') escape '\'
            or c.nom_complet ilike motif escape '\' or f.nom_entreprise ilike motif escape '\'
            or r.prestation_titre ilike motif escape '\')
       and (filtre_statut is null or r.statut = filtre_statut)
       and (du is null or r.date_evenement >= du)
       and (au is null or r.date_evenement <= au)
       and (admin_reservations.prestataire is null or r.prestataire_id = admin_reservations.prestataire)
       and (admin_reservations.client is null or r.client_id = admin_reservations.client)
       and (famille is null or m.id = famille or m.parent_id = famille)
       and (acompte is null or r.acompte_statut = acompte)
       and (montant_min is null or public.montant_reservation(r) >= montant_min)
       and (montant_max is null or public.montant_reservation(r) <= montant_max)
       and (not coalesce(admin_reservations.sans_reponse, false)
            or (r.statut = 'en_attente' and r.signalee_sans_reponse_le is not null))
  )
  select jsonb_build_object(
    'total', (select count(*) from base), 'page', n, 'taille', t,
    'montant_total', (select coalesce(sum(montant), 0) from base),
    'lignes', coalesce((
      select jsonb_agg(to_jsonb(x) order by
               case when tri = 'date' then x.date_evenement end desc nulls last,
               case when tri = 'montant' then x.montant end desc nulls last,
               x.created_at desc, x.id)
        from (select b.* from base b
               order by case when tri = 'date' then b.date_evenement end desc nulls last,
                        case when tri = 'montant' then b.montant end desc nulls last,
                        b.created_at desc, b.id
               limit t offset (n - 1) * t) x), '[]'::jsonb))
  into res;
  return res;
end;
$$;
