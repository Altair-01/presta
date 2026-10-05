-- Revue technique du 05/10/2026 : deux écarts de confidentialité.
-- Appliquée en production le 05/10/2026, les deux parties ensemble (ce fichier
-- décrit exactement ce qui a été appliqué).
--
-- 1. Pièces d'identité (KYC) : consultation toujours journalisée. La règle
--    `verifications_lecture` admettait tout membre ayant `providers.read` : il
--    pouvait lister et signer les pièces sans passer par `admin_consulter_piece`,
--    donc sans trace. Désormais le stockage ne signe une pièce pour l'équipe que
--    si sa consultation vient d'être journalisée (deux minutes), et le journal
--    nomme le fichier consulté. Le site passait déjà par la consultation ;
--    l'écran d'examen de l'appli y passe à partir de la build 13 — jusque-là, ses
--    builds n'affichent plus les pièces à l'équipe (consulter sur le site).
-- 2. Motif de suspension ou de blocage : lisible par les contreparties de la
--    personne par un appel direct à l'API (règle `profils_select_contreparties`).
--    Il est rangé dans `profils_moderation`, sans accès direct ; un déclencheur
--    l'y range, les fonctions de l'administration le lisent là.
-- Tests : supabase/tests/15_motif_prive.test.sql, 16_pieces_identite.test.sql.

-- ─── 1. Pièces d'identité : journal d'abord, signature ensuite ──────────────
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
    raise exception 'Introuvable' using errcode = 'PT404', hint = 'introuvable';
  end if;
  -- Le chemin relie l'entrée du journal au fichier que le stockage signera.
  perform public.journaliser('document.consulter', 'prestataire', pv.prestataire_id::text, null,
    jsonb_build_object('piece', pv.type, 'chemin', pv.chemin));
  return pv.chemin;
end;
$$;

-- Vrai si la personne connectée vient de consulter ce fichier (journal, deux minutes).
create or replace function public.piece_consultee(objet text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.journal_admin j
    where j.acteur_id = auth.uid()
      and j.action = 'document.consulter'
      and j.apres ->> 'chemin' = objet
      and j.created_at > now() - interval '2 minutes'
  );
$$;
revoke all on function public.piece_consultee(text) from public, anon;
grant execute on function public.piece_consultee(text) to authenticated;

drop policy if exists verifications_lecture on storage.objects;
create policy verifications_lecture on storage.objects for select to authenticated using (
  bucket_id = 'verifications'
  and (
    (storage.foldername(name))[1] = (public.ma_fiche())::text
    or (public.a_la_permission('providers.read') and public.piece_consultee(name))
  )
);

-- ─── 2. Motif de suspension : hors de portée des contreparties ─────────────
create table public.profils_moderation (
  profil_id uuid primary key references public.profils (id) on delete cascade,
  motif text not null check (char_length(motif) <= 1000),
  depuis timestamptz not null default now()
);
comment on table public.profils_moderation is
  'Motif de la suspension ou du blocage d''un compte. Sans règle d''accès : seules les fonctions de l''administration le lisent.';
alter table public.profils_moderation enable row level security;
revoke all on public.profils_moderation from anon, authenticated;

insert into public.profils_moderation (profil_id, motif, depuis)
select id, statut_motif, coalesce(statut_depuis, now()) from public.profils where statut_motif is not null;
update public.profils set statut_motif = null where statut_motif is not null;

-- L'équipe écrit toujours `profils.statut_motif` (admin_changer_statut_compte,
-- admin_bloquer) : le motif est aussitôt rangé à part, et la colonne reste vide.
-- Côté serveur seulement : une écriture venue d'un client garde sa valeur, et
-- `profils_statut_serveur` la refuse.
create or replace function public.profils_motif_prive()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    return new;
  end if;
  if new.statut_motif is not null then
    insert into public.profils_moderation (profil_id, motif, depuis)
    values (new.id, new.statut_motif, coalesce(new.statut_depuis, now()))
    on conflict (profil_id) do update set motif = excluded.motif, depuis = excluded.depuis;
    new.statut_motif := null;
  elsif tg_op = 'UPDATE'
     and (new.statut_compte = 'actif' or new.statut_compte is distinct from old.statut_compte) then
    -- Sanction levée, ou statut changé sans motif : l'ancien motif ne vaut plus.
    delete from public.profils_moderation where profil_id = new.id;
  end if;
  return new;
end;
$$;
create trigger profils_motif_prive
  before insert or update on public.profils
  for each row execute function public.profils_motif_prive();

-- Les fonctions de l'administration lisent le motif à sa nouvelle place.
CREATE OR REPLACE FUNCTION public.admin_prestataire(fiche uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  res jsonb;
begin
  perform public.exiger('providers.read');
  select jsonb_build_object(
    'fiche', to_jsonb(f) - 'recherche_texte' - 'recherche_zone',
    'metier', m.label, 'famille', fam.label, 'region_nom', rg.nom,
    'titulaire', jsonb_build_object('id', p.id, 'nom', p.nom_complet, 'email', u.email, 'statut', p.statut_compte,
                   'statut_motif', (select m.motif from public.profils_moderation m where m.profil_id = p.id), 'statut_depuis', p.statut_depuis, 'inscrit_le', p.created_at,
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
    raise exception 'Introuvable' using errcode = 'PT404', hint = 'introuvable';
  end if;
  return res;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_utilisateur(personne uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  res jsonb;
begin
  perform public.exiger('users.read');
  select jsonb_build_object(
    'id', p.id, 'nom', p.nom_complet, 'role', p.role, 'statut', p.statut_compte,
    'statut_motif', (select m.motif from public.profils_moderation m where m.profil_id = p.id), 'statut_depuis', p.statut_depuis, 'inscrit_le', p.created_at,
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
    raise exception 'Introuvable' using errcode = 'PT404', hint = 'introuvable';
  end if;
  return res;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_securite(du date, au date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  debut timestamptz := least(du, au);
  fin timestamptz := greatest(du, au) + 1;
begin
  perform public.exiger('security.read');
  return jsonb_build_object(
    'evenements', coalesce((select jsonb_object_agg(x.action, x.nombre) from (
        select e.payload ->> 'action' as action, count(*) as nombre
          from auth.audit_log_entries e
         where e.created_at >= debut and e.created_at < fin
           and e.payload ->> 'action' in ('login', 'logout', 'user_signedup', 'user_recovery_requested',
                                          'user_updated_password', 'user_deleted', 'token_revoked')
         group by 1) x), '{}'::jsonb),
    'recuperations_repetees', coalesce((select jsonb_agg(jsonb_build_object('email', x.email, 'nombre', x.nombre) order by x.nombre desc) from (
        select e.payload -> 'traits' ->> 'user_email' as email, count(*) as nombre
          from auth.audit_log_entries e
         where e.created_at > now() - interval '24 hours' and e.payload ->> 'action' = 'user_recovery_requested'
         group by 1 having count(*) >= 5) x), '[]'::jsonb),
    'adresses_multi_comptes', coalesce((select jsonb_agg(jsonb_build_object('ip', x.ip, 'comptes', x.comptes) order by x.comptes desc) from (
        select e.ip_address as ip, count(distinct e.payload ->> 'actor_id') as comptes
          from auth.audit_log_entries e
         where e.created_at > now() - interval '24 hours' and e.payload ->> 'action' = 'login' and e.ip_address <> ''
         group by 1 having count(distinct e.payload ->> 'actor_id') >= 5) x), '[]'::jsonb),
    'comptes_sanctionnes', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.nom_complet, 'statut', p.statut_compte,
                                       'depuis', p.statut_depuis, 'motif', (select m.motif from public.profils_moderation m where m.profil_id = p.id)) order by p.statut_depuis desc)
                                     from public.profils p where p.statut_compte <> 'actif'), '[]'::jsonb),
    'journal_sensible', coalesce((select jsonb_agg(jsonb_build_object('id', j.id, 'le', j.created_at, 'action', j.action,
                                    'acteur', a.nom_complet, 'ressource', j.ressource, 'ressource_id', j.ressource_id, 'resultat', j.resultat,
                                    'raison', j.raison) order by j.created_at desc)
                                  from (select * from public.journal_admin
                                         where created_at >= debut and created_at < fin
                                           and (action like 'equipe.%' or action like 'compte.%' or action = 'sessions.revoquer'
                                                or action = 'parametre.modifier' or resultat <> 'succes')
                                         order by created_at desc limit 50) j
                                  left join public.profils a on a.id = j.acteur_id), '[]'::jsonb),
    'sessions_actives', (select count(*) from auth.sessions s where coalesce(s.not_after, now() + interval '1 day') > now()),
    'comptes_equipe', (select count(*) from public.admin_membres)
  );
end;
$function$;
