-- Espace administrateur — socle : rôles, permissions, journal d'audit,
-- statut des comptes.
--
-- Jusqu'ici, un seul drapeau (`profils.role = 'admin'`) ouvrait tout ce qui
-- était réservé à l'équipe. Désormais :
--   - l'appartenance à l'équipe est dans `admin_membres`, avec un rôle ;
--   - chaque rôle porte des permissions (`users.read`, `providers.validate`…) ;
--   - toute règle d'accès ou fonction réservée vérifie UNE permission, par
--     `a_la_permission()` : refus par défaut ;
--   - toute action d'administration laisse une trace dans `journal_admin`,
--     que personne — pas même un administrateur — ne peut modifier.
--
-- `profils.role` reste le rôle sur la place de marché (client, prestataire) ;
-- la valeur 'admin' est conservée pour les versions installées des apps.

-- ─── Rôles et permissions ──────────────────────────────────────────────────
create table public.admin_permissions (
  cle text primary key,
  groupe text not null,
  libelle text not null
);

create table public.admin_roles (
  cle text primary key,
  libelle text not null,
  description text not null,
  ordre smallint not null
);

create table public.admin_role_permissions (
  role_cle text not null references public.admin_roles (cle) on delete cascade,
  permission_cle text not null references public.admin_permissions (cle) on delete cascade,
  primary key (role_cle, permission_cle)
);

create table public.admin_membres (
  profil_id uuid primary key references public.profils (id) on delete cascade,
  role_cle text not null references public.admin_roles (cle),
  ajoute_par uuid references public.profils (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Aucune règle d'accès : ces tables ne se lisent et ne s'écrivent que par les
-- fonctions ci-dessous.
alter table public.admin_permissions enable row level security;
alter table public.admin_roles enable row level security;
alter table public.admin_role_permissions enable row level security;
alter table public.admin_membres enable row level security;
revoke all on public.admin_permissions, public.admin_roles, public.admin_role_permissions, public.admin_membres
  from anon, authenticated;

insert into public.admin_permissions (cle, groupe, libelle) values
  ('dashboard.read',     'activite',      'Voir le tableau de bord'),
  ('analytics.read',     'activite',      'Voir les statistiques'),
  ('users.read',         'utilisateurs',  'Voir les utilisateurs'),
  ('users.write',        'utilisateurs',  'Suspendre, bloquer, réactiver un utilisateur'),
  ('providers.read',     'utilisateurs',  'Voir les prestataires et leurs dossiers'),
  ('providers.validate', 'utilisateurs',  'Valider ou refuser un dossier de vérification'),
  ('providers.suspend',  'utilisateurs',  'Suspendre, bloquer, réactiver un prestataire'),
  ('bookings.read',      'activite',      'Voir les réservations'),
  ('bookings.manage',    'activite',      'Annuler une réservation'),
  ('payments.read',      'activite',      'Voir les acomptes et paiements'),
  ('payments.refund',    'activite',      'Rembourser'),
  ('catalog.read',       'contenu',       'Voir le catalogue'),
  ('catalog.write',      'contenu',       'Modifier le catalogue'),
  ('zones.write',        'contenu',       'Modifier les zones'),
  ('reviews.read',       'contenu',       'Voir les avis'),
  ('reviews.manage',     'contenu',       'Masquer ou restaurer un avis'),
  ('moderation.read',    'controle',      'Voir les signalements'),
  ('moderation.manage',  'controle',      'Traiter les signalements'),
  ('disputes.read',      'controle',      'Voir les litiges'),
  ('disputes.manage',    'controle',      'Traiter les litiges'),
  ('notifications.read', 'communication', 'Superviser les notifications'),
  ('privacy.read',       'controle',      'Voir les demandes relatives aux données'),
  ('privacy.manage',     'controle',      'Traiter les demandes relatives aux données'),
  ('security.read',      'controle',      'Voir la sécurité et les sessions'),
  ('sessions.revoke',    'controle',      'Révoquer les sessions d''un compte'),
  ('audit.read',         'controle',      'Consulter le journal d''audit'),
  ('exports.run',        'controle',      'Exporter des données'),
  ('admins.manage',      'configuration', 'Gérer l''équipe et ses rôles'),
  ('settings.read',      'configuration', 'Voir les paramètres'),
  ('settings.write',     'configuration', 'Modifier les paramètres');

insert into public.admin_roles (cle, libelle, description, ordre) values
  ('super_admin', 'Super Admin', 'Toutes les permissions, dont la gestion de l''équipe.', 1),
  ('admin',       'Admin',       'Toutes les permissions, sauf la gestion de l''équipe.', 2),
  ('moderation',  'Modération',  'Signalements, avis, contenus ; lecture des comptes et des litiges.', 3),
  ('support',     'Support',     'Comptes, réservations, litiges et demandes relatives aux données.', 4),
  ('finance',     'Finance',     'Réservations, acomptes et paiements, statistiques, exports.', 5),
  ('operations',  'Opérations',  'Validation des prestataires, catalogue, zones, notifications.', 6);

insert into public.admin_role_permissions (role_cle, permission_cle)
select 'super_admin', cle from public.admin_permissions
union all
select 'admin', cle from public.admin_permissions where cle <> 'admins.manage'
union all
select 'moderation', unnest(array['dashboard.read', 'users.read', 'providers.read', 'bookings.read',
  'reviews.read', 'reviews.manage', 'moderation.read', 'moderation.manage', 'disputes.read'])
union all
select 'support', unnest(array['dashboard.read', 'users.read', 'users.write', 'providers.read',
  'bookings.read', 'bookings.manage', 'disputes.read', 'disputes.manage', 'notifications.read',
  'privacy.read', 'privacy.manage', 'security.read'])
union all
select 'finance', unnest(array['dashboard.read', 'analytics.read', 'bookings.read', 'payments.read',
  'payments.refund', 'exports.run'])
union all
select 'operations', unnest(array['dashboard.read', 'analytics.read', 'providers.read', 'providers.validate',
  'catalog.read', 'catalog.write', 'zones.write', 'bookings.read', 'reviews.read', 'notifications.read']);

-- Les administrateurs d'avant gardent leurs droits, avec le rôle « Admin ».
insert into public.admin_membres (profil_id, role_cle)
select id, 'admin' from public.profils where role = 'admin'
on conflict do nothing;

-- Super Admin désigné par le propriétaire ; sans effet si le compte n'existe pas.
insert into public.admin_membres (profil_id, role_cle)
select u.id, 'super_admin'
  from auth.users u
  join public.profils p on p.id = u.id
 where lower(u.email) = 'omzosonko@gmail.com'
on conflict (profil_id) do update set role_cle = 'super_admin';

/** La permission, pour une personne donnée (usage interne et fonctions serveur). */
create or replace function public.permission_de(personne uuid, permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.admin_membres m
      join public.admin_role_permissions rp on rp.role_cle = m.role_cle
     where m.profil_id = personne and rp.permission_cle = permission
  );
$$;

/** La personne connectée a-t-elle cette permission ? Refus par défaut. */
create or replace function public.a_la_permission(permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and public.permission_de(auth.uid(), permission);
$$;

/** Lève une erreur « permission_refusee » si la permission manque. */
create or replace function public.exiger(permission text)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.a_la_permission(permission) then
    raise exception 'Permission refusée : %', permission
      using errcode = '42501', hint = 'permission_refusee';
  end if;
end;
$$;

-- Membre de l'équipe, quel que soit le rôle (compatibilité : écrans mobiles).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_membres where profil_id = auth.uid());
$$;

revoke all on function public.permission_de(uuid, text) from public, anon, authenticated;
grant execute on function public.permission_de(uuid, text) to service_role;
revoke all on function public.a_la_permission(text) from public, anon;
grant execute on function public.a_la_permission(text) to authenticated;
revoke all on function public.exiger(text) from public, anon, authenticated;

-- ─── Journal d'audit ───────────────────────────────────────────────────────
create table public.journal_admin (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- Sans clé étrangère : supprimer un compte ne doit ni échouer ni réécrire le
  -- journal. L'identifiant reste, le rôle de l'époque aussi.
  acteur_id uuid,
  acteur_role text,
  action text not null,
  ressource text not null,
  ressource_id text,
  ip text,
  agent text,
  avant jsonb,
  apres jsonb,
  raison text,
  resultat text not null default 'succes' check (resultat in ('succes', 'refus', 'echec'))
);

create index journal_admin_date_idx on public.journal_admin (created_at desc);
create index journal_admin_ressource_idx on public.journal_admin (ressource, ressource_id, created_at desc);
create index journal_admin_acteur_idx on public.journal_admin (acteur_id, created_at desc);

alter table public.journal_admin enable row level security;
revoke all on public.journal_admin from anon, authenticated;

-- Inaltérable : ni modification, ni suppression, ni vidage — pour personne.
create or replace function public.journal_admin_immuable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Le journal d''audit ne se modifie pas' using errcode = '42501', hint = 'journal_immuable';
end;
$$;

create trigger journal_admin_immuable
  before update or delete on public.journal_admin
  for each row execute function public.journal_admin_immuable();
create trigger journal_admin_non_vidable
  before truncate on public.journal_admin
  for each statement execute function public.journal_admin_immuable();

/**
 * Écrit une ligne du journal. L'auteur, son rôle, son adresse IP et son
 * navigateur viennent de la requête ; une fonction serveur (Edge Function)
 * peut les fournir quand elle agit pour le compte d'un administrateur.
 */
create or replace function public.journaliser(
  action text, ressource text, ressource_id text,
  avant jsonb default null, apres jsonb default null, raison text default null,
  resultat text default 'succes', acteur uuid default null, ip text default null, agent text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  entetes jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  qui uuid := coalesce(acteur, auth.uid());
begin
  insert into public.journal_admin (acteur_id, acteur_role, action, ressource, ressource_id, ip, agent,
                                    avant, apres, raison, resultat)
  values (
    qui,
    (select role_cle from public.admin_membres where profil_id = qui),
    action, ressource, ressource_id,
    left(coalesce(ip, entetes ->> 'cf-connecting-ip', entetes ->> 'x-real-ip',
                  split_part(entetes ->> 'x-forwarded-for', ',', 1)), 64),
    left(coalesce(agent, entetes ->> 'user-agent'), 300),
    avant, apres, left(raison, 1000), resultat
  );
end;
$$;

revoke all on function public.journaliser(text, text, text, jsonb, jsonb, text, text, uuid, text, text)
  from public, anon, authenticated;

-- ─── Statut des comptes ────────────────────────────────────────────────────
-- suspendu : la fiche disparaît de la recherche, plus de nouvelle demande ni
--            de nouvelle conversation ; la personne peut encore se connecter.
-- bloque   : en plus, connexion refusée (appliquée par la fonction
--            `admin-actions`, qui bloque le compte côté authentification).
alter table public.profils
  add column statut_compte text not null default 'actif' check (statut_compte in ('actif', 'suspendu', 'bloque')),
  add column statut_motif text check (statut_motif is null or char_length(statut_motif) <= 1000),
  add column statut_depuis timestamptz;

-- Seul le serveur (fonctions d'administration) change ce statut.
create or replace function public.profils_statut_serveur()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (new.statut_compte is distinct from old.statut_compte
      or new.statut_motif is distinct from old.statut_motif
      or new.statut_depuis is distinct from old.statut_depuis)
     and current_user in ('authenticated', 'anon') then
    raise exception 'Statut du compte réservé à l''équipe' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profils_statut_serveur
  before update on public.profils
  for each row execute function public.profils_statut_serveur();

create or replace function public.compte_actif(personne uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select statut_compte = 'actif' from public.profils where id = personne), false);
$$;

revoke all on function public.compte_actif(uuid) from public;
grant execute on function public.compte_actif(uuid) to anon, authenticated;

-- Une fiche suspendue n'est plus visible (sauf de son titulaire et de l'équipe).
drop policy if exists prestataires_select_verifies on public.prestataires;
create policy prestataires_select_verifies on public.prestataires
  for select to authenticated using (
    (verifie = true and public.compte_actif(profil_id))
    or profil_id = auth.uid()
    or public.a_la_permission('providers.read')
  );

drop policy if exists prestataires_select_anon on public.prestataires;
create policy prestataires_select_anon on public.prestataires
  for select to anon using (verifie = true and public.compte_actif(profil_id));

-- Pas de nouvelle demande vers ou depuis un compte suspendu.
drop policy if exists reservations_insert_client on public.reservations;
create policy reservations_insert_client on public.reservations
  for insert to authenticated
  with check (
    client_id = auth.uid()
    and statut = 'en_attente'
    and acompte_statut = 'non_paye'
    and public.compte_actif(auth.uid())
    and exists (
      select 1 from public.prestataires p
       where p.id = reservations.prestataire_id and p.verifie and public.compte_actif(p.profil_id)
    )
  );

-- Ni nouvelle conversation.
create or replace function public.conversations_renseigner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select p.profil_id into new.prestataire_profil_id
    from public.prestataires p
   where p.id = new.prestataire_id;
  if not public.compte_actif(new.client_id) or not public.compte_actif(new.prestataire_profil_id) then
    raise exception 'Compte suspendu' using errcode = 'P0001', hint = 'prestataire_indisponible';
  end if;
  return new;
end;
$$;

-- ─── Règles existantes : de « is_admin » à une permission précise ─────────
drop policy if exists categories_insert_admin on public.categories;
drop policy if exists categories_update_admin on public.categories;
drop policy if exists categories_delete_admin on public.categories;
create policy categories_insert_admin on public.categories
  for insert to authenticated with check (public.a_la_permission('catalog.write'));
create policy categories_update_admin on public.categories
  for update to authenticated using (public.a_la_permission('catalog.write'))
  with check (public.a_la_permission('catalog.write'));
create policy categories_delete_admin on public.categories
  for delete to authenticated using (public.a_la_permission('catalog.write'));

drop policy if exists avis_delete_admin on public.avis;
create policy avis_delete_admin on public.avis
  for delete to authenticated using (public.a_la_permission('reviews.manage'));

drop policy if exists verifications_select_proprietaire_admin on public.verifications;
create policy verifications_select_proprietaire_admin on public.verifications
  for select to authenticated using (prestataire_id = public.ma_fiche() or public.a_la_permission('providers.read'));

drop policy if exists pieces_select_proprietaire_admin on public.pieces_verification;
create policy pieces_select_proprietaire_admin on public.pieces_verification
  for select to authenticated using (prestataire_id = public.ma_fiche() or public.a_la_permission('providers.read'));

drop policy if exists verifications_lecture on storage.objects;
create policy verifications_lecture on storage.objects
  for select to authenticated using (
    bucket_id = 'verifications'
    and ((storage.foldername(name))[1] = public.ma_fiche()::text or public.a_la_permission('providers.read'))
  );

create or replace function public.prestataires_prevent_self_verification()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon')
     or public.a_la_permission('providers.validate') then
    return new;
  end if;
  -- Retirer soi-même son badge après un changement d'identité est permis ;
  -- se l'attribuer ou le conserver indûment ne l'est pas.
  if new.verifie is not true
     and (new.nom_entreprise is distinct from old.nom_entreprise
          or new.category_id is distinct from old.category_id
          or new.region      is distinct from old.region) then
    return new;
  end if;
  if new.verifie is distinct from old.verifie
     or new.verifie_at is distinct from old.verifie_at then
    raise exception 'Seule l''équipe Presta peut modifier le badge vérifié';
  end if;
  return new;
end;
$$;

create or replace function public.prestataires_revalider_si_identite_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon')
     or public.a_la_permission('providers.validate') then
    return new;
  end if;
  if old.verifie and (
       new.nom_entreprise is distinct from old.nom_entreprise
    or new.category_id    is distinct from old.category_id
    or new.region         is distinct from old.region
  ) then
    new.verifie := false;
    new.verifie_at := null;
  end if;
  return new;
end;
$$;

create or replace function public.profils_prevent_role_escalation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and auth.role() <> 'service_role'
     and current_user in ('authenticated', 'anon')
     and not public.a_la_permission('users.write') then
    raise exception 'Seul un administrateur peut modifier le rôle du profil';
  end if;
  return new;
end;
$$;

create or replace function public.dossiers_a_examiner()
returns table (prestataire_id uuid, nom_entreprise text, categorie text, ville text,
               soumise_le timestamptz, nb_pieces bigint)
language sql
stable
security definer
set search_path = public
as $$
  select v.prestataire_id, p.nom_entreprise, c.label, coalesce(p.quartier, p.ville), v.soumise_le,
         (select count(*) from public.pieces_verification pv where pv.prestataire_id = v.prestataire_id)
    from public.verifications v
    join public.prestataires p on p.id = v.prestataire_id
    left join public.categories c on c.id = p.category_id
   where v.statut = 'soumise' and public.a_la_permission('providers.read')
   order by v.soumise_le;
$$;

-- Validation d'un dossier : permission précise, et trace dans le journal
-- (y compris depuis l'écran d'examen de l'app mobile).
create or replace function public.examiner_verification(prestataire uuid, valider boolean, motif text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fiche public.prestataires;
begin
  if not public.a_la_permission('providers.validate') then
    raise exception 'Non autorisé' using errcode = 'P0001', hint = 'non_autorise';
  end if;
  select * into fiche from public.prestataires where id = prestataire;
  if not exists (select 1 from public.verifications where prestataire_id = prestataire and statut = 'soumise') then
    raise exception 'Aucun dossier en attente d''examen' using errcode = 'P0001', hint = 'rien_a_examiner';
  end if;

  if valider then
    update public.verifications
       set statut = 'validee', examinee_le = now(), examinee_par = auth.uid(), motif_refus = null
     where prestataire_id = prestataire;
    update public.prestataires set verifie = true, verifie_at = now() where id = prestataire;
    perform public.pousser(fiche.profil_id, 'Votre fiche est vérifiée',
      fiche.nom_entreprise || ' est désormais visible des clients.',
      jsonb_build_object('type', 'verification'));
    perform public.journaliser('prestataire.valider', 'prestataire', prestataire::text,
      jsonb_build_object('verifie', fiche.verifie), jsonb_build_object('verifie', true));
  else
    motif := nullif(left(btrim(coalesce(motif, '')), 500), '');
    if motif is null then
      raise exception 'Indiquez au prestataire ce qu''il doit corriger' using errcode = 'P0001', hint = 'motif_requis';
    end if;
    update public.verifications
       set statut = 'refusee', examinee_le = now(), examinee_par = auth.uid(), motif_refus = motif
     where prestataire_id = prestataire;
    perform public.pousser(fiche.profil_id, 'Dossier à compléter', motif,
      jsonb_build_object('type', 'verification'));
    perform public.journaliser('prestataire.demander_correction', 'prestataire', prestataire::text,
      jsonb_build_object('verification', 'soumise'), jsonb_build_object('verification', 'refusee'), motif);
  end if;
end;
$$;

-- ─── Recherche : les fiches suspendues n'y figurent plus ───────────────────
create or replace function public.rechercher_prestataires(
  terme text default null, zone text default null, region text default null, jour date default null,
  budget_max integer default null, note_min numeric default null, dispo_seulement boolean default false,
  limite integer default 20, urgence boolean default false
)
returns table (id uuid, nom_entreprise text, quartier text, ville text, a_partir_de_fcfa integer, metier text,
               note_moyenne numeric, nb_avis bigint, etat_jour text, photo text, region text)
language sql
stable
security definer
set search_path = public
as $$
  with criteres as (
    -- Les jokers du motif LIKE sont échappés : ils appartiennent à la requête,
    -- pas à la saisie de l'utilisateur.
    select nullif(replace(replace(replace(public.sans_accent(trim(rechercher_prestataires.terme)), '\', '\\'), '%', '\%'), '_', '\_'), '') as t,
           nullif(replace(replace(replace(public.sans_accent(trim(rechercher_prestataires.zone)),  '\', '\\'), '%', '\%'), '_', '\_'), '') as z
  ),
  candidats as (
    select p.id, p.nom_entreprise, p.quartier, p.ville, p.a_partir_de_fcfa, p.verifie_at,
           p.photos[1] as photo, p.region, m.label as metier,
           s.note_moyenne::numeric as note_moyenne, coalesce(s.nb_avis, 0)::bigint as nb_avis
    from public.prestataires p
    join public.profils titulaire on titulaire.id = p.profil_id and titulaire.statut_compte = 'actif'
    join public.categories m on m.id = p.category_id
    left join public.prestataires_stats s on s.prestataire_id = p.id
    cross join criteres c
    where p.verifie
      and (rechercher_prestataires.region is null or p.region = rechercher_prestataires.region)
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
      end as etat_jour
    from candidats k
  )
  select e.id, e.nom_entreprise, e.quartier, e.ville, e.a_partir_de_fcfa, e.metier,
         e.note_moyenne, e.nb_avis, e.etat_jour, e.photo, e.region
  from evalues e
  where (not coalesce(rechercher_prestataires.dispo_seulement, false) or e.etat_jour = 'libre')
  order by (e.etat_jour is null or e.etat_jour = 'libre') desc,
           e.note_moyenne desc nulls last,
           e.nb_avis desc,
           e.verifie_at asc
  limit least(greatest(coalesce(rechercher_prestataires.limite, 20), 1), 50);
$$;

-- Notification d'annulation par l'équipe.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type = any (array['nouvelle_demande', 'reservation_confirmee', 'reservation_refusee',
                           'demande_sans_reponse', 'prestation_terminee', 'reservation_annulee']));
