-- Espace administrateur — lot 1 : lectures et actions.
--
-- Toutes les fonctions `admin_*` :
--   - commencent par vérifier UNE permission (refus par défaut, erreur 42501
--     « permission_refusee ») ;
--   - s'exécutent avec les droits du propriétaire (lecture de auth.users pour
--     l'e-mail et la dernière connexion) mais ne renvoient que ce qu'il faut :
--     jamais de jeton, de mot de passe, ni le contenu des conversations ;
--   - paginent côté serveur (25 par défaut, 100 au plus) ;
--   - journalisent chaque action qui change quelque chose.
-- Une permission refusée n'est pas journalisée : l'erreur annule la
-- transaction, journal compris.

/** Motif ILIKE « contient », jokers de la saisie échappés. */
create or replace function public.motif_contient(saisie text)
returns text
language sql
immutable
as $$
  select case when nullif(btrim(coalesce(saisie, '')), '') is null then null
              else '%' || replace(replace(replace(btrim(saisie), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
$$;

/** Montant d'une réservation : prix convenu, sinon l'estimation. Déclaratif. */
create or replace function public.montant_reservation(r public.reservations)
returns integer
language sql
immutable
as $$
  select coalesce(r.prix_convenu_fcfa, r.estimation_fcfa);
$$;

-- ─── Qui suis-je ? ─────────────────────────────────────────────────────────
create or replace function public.admin_moi()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', m.profil_id,
    'nom', p.nom_complet,
    'role', m.role_cle,
    'role_libelle', r.libelle,
    'permissions', coalesce((select jsonb_agg(rp.permission_cle order by rp.permission_cle)
                               from public.admin_role_permissions rp where rp.role_cle = m.role_cle), '[]'::jsonb)
  )
  from public.admin_membres m
  join public.profils p on p.id = m.profil_id
  join public.admin_roles r on r.cle = m.role_cle
  where m.profil_id = auth.uid();
$$;

-- ─── Tableau de bord ───────────────────────────────────────────────────────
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
  res jsonb;
begin
  perform public.exiger('dashboard.read');
  if debut is null or fin is null or fin - debut > 800 then
    raise exception 'Période invalide' using errcode = 'P0001', hint = 'periode_invalide';
  end if;

  with resa as (
    select r.*, public.montant_reservation(r) as montant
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
  axe as (
    select generate_series(date_trunc(case when pas = interval '1 day' then 'day' else 'week' end, debut::timestamp),
                           fin::timestamp, pas)::date as jour
  )
  select jsonb_build_object(
    'periode', jsonb_build_object('du', debut, 'au', fin, 'granularite', case when pas = interval '1 day' then 'jour' else 'semaine' end),
    'utilisateurs', jsonb_build_object(
      'total', (select count(*) from public.profils),
      'nouveaux', (select count(*) from public.profils where created_at >= debut and created_at < fin + 1),
      'clients', (select count(*) from public.profils where role = 'client'),
      'prestataires', (select count(*) from public.profils where role = 'prestataire'),
      'sanctionnes', (select count(*) from public.profils where statut_compte <> 'actif')
    ),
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
        'reservations', (select count(*) from resa r where r.created_at >= a.jour and r.created_at < a.jour + pas),
        'inscriptions', (select count(*) from public.profils p where p.created_at >= a.jour and p.created_at < a.jour + pas),
        'prestataires_verifies', (select count(*) from public.prestataires f where f.verifie_at >= a.jour and f.verifie_at < a.jour + pas),
        'volume', (select coalesce(sum(public.montant_reservation(r)), 0) from public.reservations r
                    where r.statut = 'terminee' and r.terminee_le >= a.jour and r.terminee_le < a.jour + pas)
      ) order by a.jour)
      from axe a), '[]'::jsonb),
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

/** Ce qui attend une intervention, selon les permissions de la personne. */
create or replace function public.admin_actions_requises()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  res jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Permission refusée' using errcode = '42501', hint = 'permission_refusee';
  end if;
  if public.a_la_permission('providers.read') then
    res := res || jsonb_build_object('cle', 'dossiers_a_examiner', 'gravite', 'moyenne',
      'nombre', (select count(*) from public.verifications where statut = 'soumise'),
      'plus_ancien', (select min(soumise_le) from public.verifications where statut = 'soumise'));
  end if;
  if public.a_la_permission('bookings.read') then
    res := res || jsonb_build_object('cle', 'demandes_sans_reponse', 'gravite', 'haute',
      'nombre', (select count(*) from public.reservations
                  where statut = 'en_attente' and signalee_sans_reponse_le is not null),
      'plus_ancien', (select min(signalee_sans_reponse_le) from public.reservations
                       where statut = 'en_attente' and signalee_sans_reponse_le is not null));
  end if;
  if public.a_la_permission('users.read') then
    res := res || jsonb_build_object('cle', 'comptes_sanctionnes', 'gravite', 'faible',
      'nombre', (select count(*) from public.profils where statut_compte <> 'actif'),
      'plus_ancien', (select min(statut_depuis) from public.profils where statut_compte <> 'actif'));
  end if;
  return res;
end;
$$;

-- ─── Utilisateurs ──────────────────────────────────────────────────────────
create or replace function public.admin_utilisateurs(
  recherche text default null, filtre_role text default null, filtre_statut text default null,
  tri text default 'recent', page integer default 1, taille integer default 25
)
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
  perform public.exiger('users.read');
  with base as (
    select p.id, p.nom_complet, p.role, p.statut_compte, p.created_at, u.email, u.last_sign_in_at
      from public.profils p
      join auth.users u on u.id = p.id
     where (filtre_role is null or p.role = filtre_role)
       and (filtre_statut is null or p.statut_compte = filtre_statut
            or (filtre_statut = 'sanctionne' and p.statut_compte <> 'actif'))
       and (motif is null or p.nom_complet ilike motif escape '\' or u.email ilike motif escape '\')
  ),
  rangs as (
    select b.*, row_number() over (order by
             case when tri = 'nom' then lower(b.nom_complet) end asc nulls last,
             case when tri = 'connexion' then b.last_sign_in_at end desc nulls last,
             case when tri = 'ancien' then b.created_at end asc,
             b.created_at desc, b.id) as rang
      from base b
  )
  select jsonb_build_object(
    'total', (select count(*) from base), 'page', n, 'taille', t,
    'lignes', coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id, 'nom', x.nom_complet, 'email', x.email, 'role', x.role, 'statut', x.statut_compte,
      'inscrit_le', x.created_at, 'derniere_connexion', x.last_sign_in_at,
      'equipe', exists (select 1 from public.admin_membres m where m.profil_id = x.id),
      'nb_reservations', (select count(*) from public.reservations r where r.client_id = x.id),
      'depenses_declarees', (select coalesce(sum(public.montant_reservation(r)), 0) from public.reservations r
                              where r.client_id = x.id and r.statut = 'terminee')
    ) order by x.rang), '[]'::jsonb))
  into res
  from rangs x
  where x.rang > (n - 1) * t and x.rang <= n * t;
  return res;
end;
$$;

create or replace function public.admin_utilisateur(personne uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  res jsonb;
begin
  perform public.exiger('users.read');
  select jsonb_build_object(
    'id', p.id, 'nom', p.nom_complet, 'role', p.role, 'statut', p.statut_compte,
    'statut_motif', p.statut_motif, 'statut_depuis', p.statut_depuis, 'inscrit_le', p.created_at,
    'email', u.email, 'email_confirme', u.email_confirmed_at is not null,
    'derniere_connexion', u.last_sign_in_at,
    'derniere_activite', (select max(s.updated_at) from auth.sessions s where s.user_id = p.id),
    'sessions_ouvertes', (select count(*) from auth.sessions s where s.user_id = p.id),
    'telephone_renseigne', exists (select 1 from public.profils_contact c where c.profil_id = p.id and c.telephone is not null),
    'equipe', (select jsonb_build_object('role', m.role_cle, 'libelle', r.libelle)
                 from public.admin_membres m join public.admin_roles r on r.cle = m.role_cle where m.profil_id = p.id),
    'fiche', (select jsonb_build_object('id', f.id, 'nom', f.nom_entreprise, 'verifie', f.verifie)
                from public.prestataires f where f.profil_id = p.id),
    'stats', jsonb_build_object(
      'reservations', (select count(*) from public.reservations r where r.client_id = p.id),
      'terminees', (select count(*) from public.reservations r where r.client_id = p.id and r.statut = 'terminee'),
      'annulees', (select count(*) from public.reservations r where r.client_id = p.id and r.statut = 'annulee'),
      'depenses_declarees', (select coalesce(sum(public.montant_reservation(r)), 0) from public.reservations r
                              where r.client_id = p.id and r.statut = 'terminee'),
      'avis_ecrits', (select count(*) from public.avis a where a.client_id = p.id),
      'favoris', (select count(*) from public.favoris f where f.profil_id = p.id),
      'conversations', (select count(*) from public.conversations c
                         where c.client_id = p.id or c.prestataire_profil_id = p.id)
    ),
    'reservations', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'date', r.date_evenement, 'statut', r.statut,
                         'prestataire', f.nom_entreprise, 'prestation', r.prestation_titre,
                         'montant', public.montant_reservation(r), 'cree_le', r.created_at) order by r.created_at desc)
        from (select * from public.reservations where client_id = p.id order by created_at desc limit 20) r
        join public.prestataires f on f.id = r.prestataire_id), '[]'::jsonb),
    'journal', coalesce((
      select jsonb_agg(jsonb_build_object('id', j.id, 'le', j.created_at, 'action', j.action, 'acteur', a.nom_complet,
                         'raison', j.raison, 'resultat', j.resultat) order by j.created_at desc)
        from (select * from public.journal_admin
               where ressource = 'profil' and ressource_id = p.id::text
               order by created_at desc limit 30) j
        left join public.profils a on a.id = j.acteur_id), '[]'::jsonb)
  ) into res
  from public.profils p
  join auth.users u on u.id = p.id
  where p.id = personne;
  if res is null then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  return res;
end;
$$;

/** Le téléphone n'est montré qu'à la demande, et la consultation est tracée. */
create or replace function public.admin_contact(personne uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  tel text;
begin
  perform public.exiger('users.read');
  select telephone into tel from public.profils_contact where profil_id = personne;
  perform public.journaliser('contact.consulter', 'profil', personne::text);
  return jsonb_build_object('telephone', tel);
end;
$$;

/**
 * Suspendre ou réactiver (depuis le navigateur). Le blocage de connexion
 * passe par la fonction `admin-actions` (voir admin_bloquer).
 */
create or replace function public.admin_changer_statut_compte(personne uuid, statut text, raison text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cible public.profils;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  select * into cible from public.profils where id = personne;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  perform public.exiger(case when exists (select 1 from public.prestataires where profil_id = personne)
                             then 'providers.suspend' else 'users.write' end);
  if personne = auth.uid() then
    raise exception 'Action impossible sur son propre compte' using errcode = 'P0001', hint = 'soi_meme';
  end if;
  if exists (select 1 from public.admin_membres where profil_id = personne)
     and not public.a_la_permission('admins.manage') then
    raise exception 'Compte de l''équipe' using errcode = '42501', hint = 'permission_refusee';
  end if;
  if statut not in ('actif', 'suspendu') then
    raise exception 'Statut invalide' using errcode = 'P0001', hint = 'statut_invalide';
  end if;
  if cible.statut_compte = 'bloque' then
    raise exception 'Débloquer d''abord' using errcode = 'P0001', hint = 'debloquer_dabord';
  end if;
  if statut = cible.statut_compte then
    return jsonb_build_object('statut', statut);
  end if;
  if statut = 'suspendu' and (motif is null or char_length(motif) < 5) then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;

  update public.profils
     set statut_compte = statut,
         statut_motif = case when statut = 'actif' then null else motif end,
         statut_depuis = now()
   where id = personne;
  perform public.journaliser(case when statut = 'suspendu' then 'compte.suspendre' else 'compte.reactiver' end,
    'profil', personne::text, jsonb_build_object('statut', cible.statut_compte), jsonb_build_object('statut', statut), motif);
  if statut = 'suspendu' then
    perform public.pousser(personne, 'Compte suspendu',
      'Votre compte Presta Konnect est suspendu. Écrivez à l''équipe pour en savoir plus.', jsonb_build_object('type', 'compte'));
  end if;
  return jsonb_build_object('statut', statut);
end;
$$;

/**
 * Blocage ou déblocage — appelée par la fonction `admin-actions` seule (clé
 * de service), qui a vérifié le jeton de l'administrateur `acteur` et bloque
 * ensuite la connexion côté authentification. Un refus est renvoyé, pas levé,
 * pour rester dans le journal.
 */
create or replace function public.admin_bloquer(acteur uuid, personne uuid, bloquer boolean, raison text,
                                                ip text default null, agent text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cible public.profils;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
  permission text;
begin
  select * into cible from public.profils where id = personne;
  if not found then
    return jsonb_build_object('erreur', 'introuvable');
  end if;
  permission := case when exists (select 1 from public.prestataires where profil_id = personne)
                     then 'providers.suspend' else 'users.write' end;
  if not public.permission_de(acteur, permission)
     or (exists (select 1 from public.admin_membres where profil_id = personne)
         and not public.permission_de(acteur, 'admins.manage')) then
    perform public.journaliser(case when bloquer then 'compte.bloquer' else 'compte.debloquer' end, 'profil',
      personne::text, null, null, motif, 'refus', acteur, ip, agent);
    return jsonb_build_object('erreur', 'permission_refusee');
  end if;
  if personne = acteur then
    return jsonb_build_object('erreur', 'soi_meme');
  end if;
  if bloquer and (motif is null or char_length(motif) < 5) then
    return jsonb_build_object('erreur', 'raison_requise');
  end if;
  if not bloquer and cible.statut_compte <> 'bloque' then
    return jsonb_build_object('erreur', 'pas_bloque');
  end if;

  update public.profils
     set statut_compte = case when bloquer then 'bloque' else 'actif' end,
         statut_motif = case when bloquer then motif else null end,
         statut_depuis = now()
   where id = personne;
  perform public.journaliser(case when bloquer then 'compte.bloquer' else 'compte.debloquer' end, 'profil',
    personne::text, jsonb_build_object('statut', cible.statut_compte),
    jsonb_build_object('statut', case when bloquer then 'bloque' else 'actif' end), motif, 'succes', acteur, ip, agent);
  return jsonb_build_object('avant', cible.statut_compte);
end;
$$;

-- ─── Prestataires ──────────────────────────────────────────────────────────
create or replace function public.admin_prestataires(
  recherche text default null, verification text default null, filtre_statut text default null,
  famille uuid default null, filtre_region text default null,
  tri text default 'recent', page integer default 1, taille integer default 25
)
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
  perform public.exiger('providers.read');
  with base as (
    select f.id, f.profil_id, f.nom_entreprise, f.ville, f.quartier, f.region, f.verifie, f.created_at,
           m.label as metier, fam.label as famille, rg.nom as region_nom,
           v.statut as verification, v.soumise_le, p.statut_compte, u.last_sign_in_at, u.email,
           s.note_moyenne, coalesce(s.nb_avis, 0) as nb_avis
      from public.prestataires f
      join public.profils p on p.id = f.profil_id
      join auth.users u on u.id = f.profil_id
      join public.categories m on m.id = f.category_id
      left join public.categories fam on fam.id = m.parent_id
      left join public.regions rg on rg.code = f.region
      left join public.verifications v on v.prestataire_id = f.id
      left join public.prestataires_stats s on s.prestataire_id = f.id
     where (motif is null or f.nom_entreprise ilike motif escape '\' or u.email ilike motif escape '\')
       and (verification is null
            or (verification = 'aucune' and v.statut is null)
            or (verification = 'verifie' and f.verifie)
            or v.statut = verification)
       and (filtre_statut is null or p.statut_compte = filtre_statut)
       and (famille is null or m.id = famille or m.parent_id = famille)
       and (filtre_region is null or f.region = filtre_region)
  ),
  rangs as (
    select b.*, row_number() over (order by
             case when tri = 'soumission' then b.soumise_le end asc nulls last,
             case when tri = 'nom' then lower(b.nom_entreprise) end asc,
             case when tri = 'note' then b.note_moyenne end desc nulls last,
             b.created_at desc, b.id) as rang
      from base b
  )
  select jsonb_build_object(
    'total', (select count(*) from base), 'page', n, 'taille', t,
    'lignes', coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id, 'profil_id', x.profil_id, 'nom', x.nom_entreprise, 'metier', x.metier, 'famille', x.famille,
      'ville', coalesce(x.quartier || ', ', '') || coalesce(x.ville, ''), 'region', x.region_nom,
      'verifie', x.verifie, 'verification', x.verification, 'soumise_le', x.soumise_le,
      'statut', x.statut_compte, 'inscrit_le', x.created_at, 'derniere_connexion', x.last_sign_in_at,
      'note', x.note_moyenne, 'nb_avis', x.nb_avis,
      'nb_reservations', (select count(*) from public.reservations r where r.prestataire_id = x.id),
      'revenus_declares', (select coalesce(sum(public.montant_reservation(r)), 0) from public.reservations r
                            where r.prestataire_id = x.id and r.statut = 'terminee')
    ) order by x.rang), '[]'::jsonb))
  into res
  from rangs x
  where x.rang > (n - 1) * t and x.rang <= n * t;
  return res;
end;
$$;

create or replace function public.admin_prestataire(fiche uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  res jsonb;
begin
  perform public.exiger('providers.read');
  select jsonb_build_object(
    'fiche', to_jsonb(f) - 'recherche_texte' - 'recherche_zone',
    'metier', m.label, 'famille', fam.label, 'region_nom', rg.nom,
    'titulaire', jsonb_build_object('id', p.id, 'nom', p.nom_complet, 'email', u.email, 'statut', p.statut_compte,
                   'statut_motif', p.statut_motif, 'statut_depuis', p.statut_depuis, 'inscrit_le', p.created_at,
                   'derniere_connexion', u.last_sign_in_at,
                   'equipe', exists (select 1 from public.admin_membres am where am.profil_id = p.id)),
    'verification', (select jsonb_build_object('statut', v.statut, 'motif_refus', v.motif_refus,
                              'soumise_le', v.soumise_le, 'examinee_le', v.examinee_le, 'examinee_par', e.nom_complet)
                       from public.verifications v left join public.profils e on e.id = v.examinee_par
                      where v.prestataire_id = f.id),
    'pieces', coalesce((select jsonb_agg(jsonb_build_object('id', pv.id, 'type', pv.type, 'chemin', pv.chemin,
                                  'depose_le', pv.created_at) order by pv.type, pv.created_at)
                          from public.pieces_verification pv where pv.prestataire_id = f.id), '[]'::jsonb),
    'prestations', coalesce((select jsonb_agg(to_jsonb(pr) || jsonb_build_object(
                                  'nb_options', (select count(*) from public.prestation_options o where o.prestation_id = pr.id))
                                order by pr.ordre)
                               from public.prestations pr where pr.prestataire_id = f.id), '[]'::jsonb),
    'disponibilites', coalesce((select jsonb_agg(jsonb_build_object('jour', d.jour_semaine, 'debut', d.heure_debut,
                                   'fin', d.heure_fin) order by d.jour_semaine, d.heure_debut)
                                  from public.disponibilites_hebdo d where d.prestataire_id = f.id), '[]'::jsonb),
    'stats', jsonb_build_object(
      'reservations', (select count(*) from public.reservations r where r.prestataire_id = f.id),
      'en_attente', (select count(*) from public.reservations r where r.prestataire_id = f.id and r.statut = 'en_attente'),
      'confirmees', (select count(*) from public.reservations r where r.prestataire_id = f.id and r.statut = 'confirmee'),
      'terminees', (select count(*) from public.reservations r where r.prestataire_id = f.id and r.statut = 'terminee'),
      'refusees', (select count(*) from public.reservations r where r.prestataire_id = f.id and r.statut = 'refusee'),
      'annulees', (select count(*) from public.reservations r where r.prestataire_id = f.id and r.statut = 'annulee'),
      'sans_reponse', (select count(*) from public.reservations r
                        where r.prestataire_id = f.id and r.signalee_sans_reponse_le is not null),
      'clients', (select count(distinct r.client_id) from public.reservations r where r.prestataire_id = f.id),
      'revenus_declares', (select coalesce(sum(public.montant_reservation(r)), 0) from public.reservations r
                            where r.prestataire_id = f.id and r.statut = 'terminee'),
      'revenus_30j', (select coalesce(sum(public.montant_reservation(r)), 0) from public.reservations r
                       where r.prestataire_id = f.id and r.statut = 'terminee' and r.terminee_le >= now() - interval '30 days'),
      'note', s.note_moyenne, 'nb_avis', coalesce(s.nb_avis, 0)
    ),
    'avis', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'note', a.note, 'commentaire', a.commentaire,
                           'le', a.created_at, 'auteur', sa.prenom, 'reservation', a.reservation_id) order by a.created_at desc)
                        from (select * from public.avis where prestataire_id = f.id order by created_at desc limit 30) a
                        cross join lateral public.signature_avis(a.id) sa), '[]'::jsonb),
    'journal', coalesce((
      select jsonb_agg(jsonb_build_object('id', j.id, 'le', j.created_at, 'action', j.action, 'acteur', ac.nom_complet,
                         'raison', j.raison, 'resultat', j.resultat) order by j.created_at desc)
        from (select * from public.journal_admin
               where (ressource = 'prestataire' and ressource_id = f.id::text)
                  or (ressource = 'profil' and ressource_id = f.profil_id::text)
               order by created_at desc limit 40) j
        left join public.profils ac on ac.id = j.acteur_id), '[]'::jsonb)
  ) into res
  from public.prestataires f
  join public.profils p on p.id = f.profil_id
  join auth.users u on u.id = f.profil_id
  join public.categories m on m.id = f.category_id
  left join public.categories fam on fam.id = m.parent_id
  left join public.regions rg on rg.code = f.region
  left join public.prestataires_stats s on s.prestataire_id = f.id
  where f.id = fiche;
  if res is null then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  return res;
end;
$$;

create or replace function public.admin_clients_du_prestataire(fiche uuid, page integer default 1, taille integer default 25)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t integer := least(greatest(coalesce(taille, 25), 1), 100);
  n integer := greatest(coalesce(page, 1), 1);
  res jsonb;
begin
  perform public.exiger('providers.read');
  with base as (
    select r.client_id, count(*) as nombre, max(r.date_evenement) as derniere_date,
           coalesce(sum(public.montant_reservation(r)) filter (where r.statut = 'terminee'), 0) as montant
      from public.reservations r
     where r.prestataire_id = fiche
     group by r.client_id
  ),
  rangs as (select b.*, row_number() over (order by b.derniere_date desc, b.client_id) as rang from base b)
  select jsonb_build_object('total', (select count(*) from base), 'page', n, 'taille', t,
    'lignes', coalesce(jsonb_agg(jsonb_build_object('id', x.client_id, 'nom', p.nom_complet, 'reservations', x.nombre,
                'derniere_date', x.derniere_date, 'montant_declare', x.montant) order by x.rang), '[]'::jsonb))
  into res
  from rangs x join public.profils p on p.id = x.client_id
  where x.rang > (n - 1) * t and x.rang <= n * t;
  return res;
end;
$$;

-- ─── Réservations ──────────────────────────────────────────────────────────
create or replace function public.admin_reservations(
  recherche text default null, filtre_statut text default null, du date default null, au date default null,
  prestataire uuid default null, client uuid default null, famille uuid default null, acompte text default null,
  montant_min integer default null, montant_max integer default null, sans_reponse boolean default false,
  tri text default 'creation', page integer default 1, taille integer default 25
)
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
  with base as (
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
  ),
  rangs as (
    select b.*, row_number() over (order by
             case when tri = 'date' then b.date_evenement end desc nulls last,
             case when tri = 'montant' then b.montant end desc nulls last,
             b.created_at desc, b.id) as rang
      from base b
  )
  select jsonb_build_object(
    'total', (select count(*) from base), 'page', n, 'taille', t,
    'montant_total', (select coalesce(sum(montant), 0) from base),
    'lignes', coalesce(jsonb_agg(to_jsonb(x) - 'rang' order by x.rang), '[]'::jsonb))
  into res
  from rangs x
  where x.rang > (n - 1) * t and x.rang <= n * t;
  return res;
end;
$$;

create or replace function public.admin_reservation(reservation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  res jsonb;
begin
  if not (public.a_la_permission('bookings.read') or public.a_la_permission('payments.read')) then
    raise exception 'Permission refusée : bookings.read' using errcode = '42501', hint = 'permission_refusee';
  end if;
  select jsonb_build_object(
    'reservation', to_jsonb(r) || jsonb_build_object('montant', public.montant_reservation(r)),
    'client', jsonb_build_object('id', c.id, 'nom', c.nom_complet, 'statut', c.statut_compte),
    'prestataire', jsonb_build_object('id', f.id, 'nom', f.nom_entreprise, 'profil_id', f.profil_id, 'statut', tp.statut_compte),
    'famille', coalesce(fam.label, m.label), 'metier', m.label,
    'propositions', coalesce((select jsonb_agg(to_jsonb(pp) order by pp.created_at)
                                from public.propositions pp where pp.reservation_id = r.id), '[]'::jsonb),
    'avis', (select jsonb_build_object('note', a.note, 'commentaire', a.commentaire, 'le', a.created_at)
               from public.avis a where a.reservation_id = r.id),
    -- La conversation est privée : l'équipe n'en voit que l'existence et le volume.
    'conversation', (select jsonb_build_object('messages', count(*), 'dernier_le', max(me.created_at))
                       from public.messages me where me.conversation_id = r.conversation_id),
    'serie', case when r.serie_id is null then null else coalesce((
               select jsonb_agg(jsonb_build_object('id', s.id, 'rang', s.serie_rang, 'date', s.date_evenement,
                                  'statut', s.statut) order by s.serie_rang)
                 from public.reservations s where s.serie_id = r.serie_id), '[]'::jsonb) end,
    'journal', coalesce((
      select jsonb_agg(jsonb_build_object('id', j.id, 'le', j.created_at, 'action', j.action, 'acteur', ac.nom_complet,
                         'raison', j.raison, 'resultat', j.resultat) order by j.created_at desc)
        from public.journal_admin j left join public.profils ac on ac.id = j.acteur_id
       where j.ressource = 'reservation' and j.ressource_id = r.id::text), '[]'::jsonb)
  ) into res
  from public.reservations r
  join public.profils c on c.id = r.client_id
  join public.prestataires f on f.id = r.prestataire_id
  join public.profils tp on tp.id = f.profil_id
  join public.categories m on m.id = f.category_id
  left join public.categories fam on fam.id = m.parent_id
  where r.id = reservation;
  if res is null then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  return res;
end;
$$;

create or replace function public.admin_annuler_reservation(reservation uuid, raison text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.reservations;
  tp uuid;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  perform public.exiger('bookings.manage');
  select * into r from public.reservations where id = reservation;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if r.statut not in ('en_attente', 'confirmee') then
    raise exception 'Réservation déjà close' using errcode = 'P0001', hint = 'deja_close';
  end if;
  if motif is null or char_length(motif) < 5 then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  select profil_id into tp from public.prestataires where id = r.prestataire_id;

  update public.reservations set statut = 'annulee' where id = reservation;
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
  values (r.client_id, 'reservation_annulee', 'Réservation annulée', 'L''équipe Presta Konnect a annulé cette réservation.', r.id),
         (tp, 'reservation_annulee', 'Réservation annulée', 'L''équipe Presta Konnect a annulé cette réservation.', r.id);
  perform public.pousser(r.client_id, 'Réservation annulée', 'L''équipe Presta Konnect a annulé une réservation.',
    jsonb_build_object('type', 'reservation', 'reservation_id', r.id));
  perform public.pousser(tp, 'Réservation annulée', 'L''équipe Presta Konnect a annulé une réservation.',
    jsonb_build_object('type', 'reservation', 'reservation_id', r.id));
  perform public.journaliser('reservation.annuler', 'reservation', r.id::text,
    jsonb_build_object('statut', r.statut), jsonb_build_object('statut', 'annulee'), motif);
end;
$$;

-- ─── Équipe ────────────────────────────────────────────────────────────────
create or replace function public.admin_roles_permissions()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Permission refusée' using errcode = '42501', hint = 'permission_refusee';
  end if;
  return jsonb_build_object(
    'roles', (select jsonb_agg(jsonb_build_object('cle', r.cle, 'libelle', r.libelle, 'description', r.description,
                'permissions', (select coalesce(jsonb_agg(rp.permission_cle order by rp.permission_cle), '[]'::jsonb)
                                  from public.admin_role_permissions rp where rp.role_cle = r.cle)) order by r.ordre)
                from public.admin_roles r),
    'permissions', (select jsonb_agg(jsonb_build_object('cle', p.cle, 'groupe', p.groupe, 'libelle', p.libelle)
                                     order by p.groupe, p.cle) from public.admin_permissions p)
  );
end;
$$;

create or replace function public.admin_equipe()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.exiger('admins.manage');
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.profil_id, 'nom', p.nom_complet, 'email', u.email, 'role', m.role_cle,
             'role_libelle', r.libelle, 'ajoute_par', a.nom_complet, 'ajoute_le', m.created_at,
             'derniere_connexion', u.last_sign_in_at, 'statut', p.statut_compte) order by r.ordre, p.nom_complet)
      from public.admin_membres m
      join public.profils p on p.id = m.profil_id
      join auth.users u on u.id = m.profil_id
      join public.admin_roles r on r.cle = m.role_cle
      left join public.profils a on a.id = m.ajoute_par), '[]'::jsonb);
end;
$$;

create or replace function public.admin_ajouter_membre(email text, role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  personne uuid;
begin
  perform public.exiger('admins.manage');
  if not exists (select 1 from public.admin_roles where cle = admin_ajouter_membre.role) then
    raise exception 'Rôle inconnu' using errcode = 'P0001', hint = 'role_inconnu';
  end if;
  select u.id into personne
    from auth.users u join public.profils p on p.id = u.id
   where lower(u.email) = lower(btrim(admin_ajouter_membre.email));
  if personne is null then
    raise exception 'Aucun compte pour cette adresse' using errcode = 'P0002', hint = 'compte_introuvable';
  end if;
  if exists (select 1 from public.admin_membres where profil_id = personne) then
    raise exception 'Déjà membre de l''équipe' using errcode = 'P0001', hint = 'deja_membre';
  end if;
  insert into public.admin_membres (profil_id, role_cle, ajoute_par) values (personne, admin_ajouter_membre.role, auth.uid());
  perform public.journaliser('equipe.ajouter', 'profil', personne::text, null,
    jsonb_build_object('role', admin_ajouter_membre.role));
end;
$$;

create or replace function public.admin_changer_role(personne uuid, role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  avant text;
begin
  perform public.exiger('admins.manage');
  if personne = auth.uid() then
    raise exception 'Action impossible sur son propre compte' using errcode = 'P0001', hint = 'soi_meme';
  end if;
  if not exists (select 1 from public.admin_roles where cle = admin_changer_role.role) then
    raise exception 'Rôle inconnu' using errcode = 'P0001', hint = 'role_inconnu';
  end if;
  select role_cle into avant from public.admin_membres where profil_id = personne for update;
  if avant is null then
    raise exception 'Pas membre de l''équipe' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if avant = 'super_admin' and admin_changer_role.role <> 'super_admin'
     and (select count(*) from public.admin_membres where role_cle = 'super_admin') <= 1 then
    raise exception 'Il faut au moins un Super Admin' using errcode = 'P0001', hint = 'dernier_super_admin';
  end if;
  update public.admin_membres set role_cle = admin_changer_role.role where profil_id = personne;
  perform public.journaliser('equipe.changer_role', 'profil', personne::text,
    jsonb_build_object('role', avant), jsonb_build_object('role', admin_changer_role.role));
end;
$$;

create or replace function public.admin_retirer_membre(personne uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  avant text;
begin
  perform public.exiger('admins.manage');
  if personne = auth.uid() then
    raise exception 'Action impossible sur son propre compte' using errcode = 'P0001', hint = 'soi_meme';
  end if;
  select role_cle into avant from public.admin_membres where profil_id = personne for update;
  if avant is null then
    raise exception 'Pas membre de l''équipe' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if avant = 'super_admin' and (select count(*) from public.admin_membres where role_cle = 'super_admin') <= 1 then
    raise exception 'Il faut au moins un Super Admin' using errcode = 'P0001', hint = 'dernier_super_admin';
  end if;
  delete from public.admin_membres where profil_id = personne;
  perform public.journaliser('equipe.retirer', 'profil', personne::text, jsonb_build_object('role', avant), null);
end;
$$;

-- ─── Journal ───────────────────────────────────────────────────────────────
create or replace function public.admin_journal(
  recherche text default null, filtre_action text default null, filtre_ressource text default null,
  ressource_id text default null, acteur uuid default null, du date default null, au date default null,
  page integer default 1, taille integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t integer := least(greatest(coalesce(taille, 50), 1), 100);
  n integer := greatest(coalesce(page, 1), 1);
  motif text := public.motif_contient(recherche);
  res jsonb;
begin
  perform public.exiger('audit.read');
  with base as (
    select j.*, a.nom_complet as acteur_nom
      from public.journal_admin j
      left join public.profils a on a.id = j.acteur_id
     where (filtre_action is null or j.action = filtre_action)
       and (filtre_ressource is null or j.ressource = filtre_ressource)
       and (admin_journal.ressource_id is null or j.ressource_id = admin_journal.ressource_id)
       and (admin_journal.acteur is null or j.acteur_id = admin_journal.acteur)
       and (du is null or j.created_at >= du)
       and (au is null or j.created_at < au + 1)
       and (motif is null or j.action ilike motif escape '\' or j.raison ilike motif escape '\'
            or a.nom_complet ilike motif escape '\' or j.ressource_id ilike motif escape '\')
  )
  select jsonb_build_object(
    'total', (select count(*) from base), 'page', n, 'taille', t,
    'lignes', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc)
                          from (select * from base order by created_at desc, id desc
                                 limit t offset (n - 1) * t) x), '[]'::jsonb))
  into res;
  return res;
end;
$$;

/** Consultation d'une pièce d'identité : tracée avant l'ouverture. */
create or replace function public.admin_consulter_piece(piece uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  pv public.pieces_verification;
begin
  perform public.exiger('providers.read');
  select * into pv from public.pieces_verification where id = piece;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  perform public.journaliser('document.consulter', 'prestataire', pv.prestataire_id::text, null,
    jsonb_build_object('piece', pv.type));
  return pv.chemin;
end;
$$;

-- ─── Recherche globale ─────────────────────────────────────────────────────
create or replace function public.admin_recherche(q text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  motif text := public.motif_contient(q);
  res jsonb := '{}'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Permission refusée' using errcode = '42501', hint = 'permission_refusee';
  end if;
  if motif is null or char_length(btrim(q)) < 2 then
    return res;
  end if;
  if public.a_la_permission('users.read') then
    res := res || jsonb_build_object('utilisateurs', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom_complet, 'email', x.email, 'role', x.role))
        from (select p.id, p.nom_complet, u.email, p.role
                from public.profils p join auth.users u on u.id = p.id
               where p.nom_complet ilike motif escape '\' or u.email ilike motif escape '\'
               order by p.created_at desc limit 5) x), '[]'::jsonb));
  end if;
  if public.a_la_permission('providers.read') then
    res := res || jsonb_build_object('prestataires', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom_entreprise, 'ville', x.ville))
        from (select f.id, f.nom_entreprise, f.ville from public.prestataires f
               where f.nom_entreprise ilike motif escape '\'
               order by f.created_at desc limit 5) x), '[]'::jsonb));
  end if;
  if public.a_la_permission('bookings.read') then
    res := res || jsonb_build_object('reservations', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'date', x.date_evenement, 'statut', x.statut,
                         'prestataire', x.nom_entreprise))
        from (select r.id, r.date_evenement, r.statut, f.nom_entreprise
                from public.reservations r join public.prestataires f on f.id = r.prestataire_id
               where r.id::text ilike ltrim(motif, '%') escape '\'
                  or r.prestation_titre ilike motif escape '\'
               order by r.created_at desc limit 5) x), '[]'::jsonb));
  end if;
  return res;
end;
$$;

-- ─── Droits d'exécution ────────────────────────────────────────────────────
revoke all on function public.motif_contient(text) from public, anon;
revoke all on function public.montant_reservation(public.reservations) from public, anon;
grant execute on function public.montant_reservation(public.reservations) to authenticated;

do $$
declare
  f text;
begin
  foreach f in array array[
    'admin_moi()', 'admin_tableau_de_bord(date, date)', 'admin_actions_requises()',
    'admin_utilisateurs(text, text, text, text, integer, integer)', 'admin_utilisateur(uuid)', 'admin_contact(uuid)',
    'admin_changer_statut_compte(uuid, text, text)',
    'admin_prestataires(text, text, text, uuid, text, text, integer, integer)', 'admin_prestataire(uuid)',
    'admin_clients_du_prestataire(uuid, integer, integer)',
    'admin_reservations(text, text, date, date, uuid, uuid, uuid, text, integer, integer, boolean, text, integer, integer)',
    'admin_reservation(uuid)', 'admin_annuler_reservation(uuid, text)',
    'admin_roles_permissions()', 'admin_equipe()', 'admin_ajouter_membre(text, text)',
    'admin_changer_role(uuid, text)', 'admin_retirer_membre(uuid)',
    'admin_journal(text, text, text, text, uuid, date, date, integer, integer)',
    'admin_consulter_piece(uuid)', 'admin_recherche(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

revoke all on function public.admin_bloquer(uuid, uuid, boolean, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_bloquer(uuid, uuid, boolean, text, text, text) to service_role;
