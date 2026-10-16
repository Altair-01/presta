-- Audit de performance de l'espace administrateur — base LOCALE uniquement.
--
--   docker exec -i supabase_db_presta psql -U supabase_admin -d postgres -At < scripts/perf-admin.sql
--
-- Charge un volume réaliste (50 000 comptes, 5 000 fiches, 200 000
-- réservations, 80 000 conversations, 600 000 messages, 300 000
-- notifications, 100 000 entrées de journal, 1 000 000 d'événements
-- d'authentification), puis chronomètre chaque lecture d'administration en
-- Super Admin. Tout se passe dans une transaction annulée à la fin : rien
-- n'est conservé. Compter quelques minutes ; pendant ce temps, le service
-- temps réel local attend la fin de la transaction pour recréer son slot de
-- réplication (sans conséquence).
\set ON_ERROR_STOP on
begin;
set local session_replication_role = replica;  -- ni déclencheurs (notifications, push), ni effets de bord
set local statement_timeout = 0;

create temp table g_u on commit drop as
select gen_random_uuid() as id, i, case when i <= 5000 then 'prestataire' else 'client' end as role,
       now() - (i % 400) * interval '1 day' - random() * interval '1 day' as cree
  from generate_series(1, 50000) i;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, last_sign_in_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'charge' || i || '@exemple.sn', '',
       cree, cree, cree, '{}', '{}', false, false, cree + interval '2 days' from g_u;
insert into public.profils (id, role, nom_complet, created_at, updated_at, statut_compte)
select id, role, (array['Awa','Moussa','Fatou','Ibrahima','Aminata','Cheikh','Mariama','Ousmane','Khady','Mamadou'])[1 + i % 10]
       || ' ' || (array['Diop','Ndiaye','Fall','Sow','Ba','Gueye','Faye','Sy','Diallo','Cisse'])[1 + (i / 10) % 10] || ' ' || i,
       cree, cree, case when i % 400 = 0 then 'suspendu' else 'actif' end from g_u;

-- Super Admin de la charge
create temp table g_super on commit drop as select gen_random_uuid() as id;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'super-charge@exemple.sn', '', now(), now(), '{}', '{}', false, false from g_super;
insert into public.profils (id, role, nom_complet) select id, 'client', 'Super Charge' from g_super;
insert into public.admin_membres (profil_id, role_cle) select id, 'super_admin' from g_super;

create temp table g_p on commit drop as select gen_random_uuid() as id, u.id as profil_id, u.i, u.cree from g_u u where u.role = 'prestataire';
create temp table g_ids on commit drop as
select (select array_agg(id order by i) from g_p) as fiches,
       (select array_agg(profil_id order by i) from g_p) as profils_p,
       (select array_agg(id order by i) from g_u where role = 'client') as clients,
       (select array_agg(id) from public.categories where parent_id is not null) as metiers,
       (select array_agg(code) from public.regions) as regions;

-- Le slug est donné ici : les déclencheurs sont coupés (session_replication_role), il ne serait pas calculé.
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, slug, ville, region, verifie, created_at, updated_at, a_partir_de_fcfa, capacite, recherche_texte, recherche_zone)
select p.id, p.profil_id, g.metiers[1 + p.i % array_length(g.metiers, 1)], 'Atelier ' || p.i, 'atelier-perf-' || p.i, 'Dakar', g.regions[1 + p.i % 14],
       p.i % 3 <> 0, p.cree, p.cree, 10000 + (p.i % 50) * 1000, 1, 'atelier ' || p.i, 'dakar'
  from g_p p cross join g_ids g;
insert into public.verifications (prestataire_id, statut, soumise_le, created_at)
select id, case when i % 3 <> 0 then 'validee' when i % 2 = 0 then 'soumise' else 'brouillon' end, cree + interval '1 day', cree from g_p;

insert into public.reservations (id, prestataire_id, client_id, date_evenement, statut, acompte_statut, created_at, updated_at,
                                 type_creneau, prestation_titre, estimation_fcfa, prix_convenu_fcfa, reponse_attendue_avant, reponses, reponses_libellees, options_choisies)
select gen_random_uuid(), g.fiches[1 + (i * 7) % 5000], g.clients[1 + (i * 13) % 45000],
       (current_date - 300 + i % 400),
       (array['en_attente','confirmee','refusee','annulee','terminee','terminee','confirmee'])[1 + i % 7],
       case when i % 5 = 0 then 'paye' else 'non_paye' end,
       now() - (i % 400) * interval '1 day', now() - (i % 400) * interval '1 day',
       'journee', 'Prestation ' || (i % 90), 15000 + (i % 40) * 2500, case when i % 3 = 0 then 20000 + (i % 30) * 1000 end,
       now() - (i % 400) * interval '1 day' + interval '48 hours', '{}', '[]', '[]'
  from generate_series(1, 200000) i cross join g_ids g;

insert into public.conversations (id, client_id, prestataire_id, prestataire_profil_id, created_at, dernier_message_at, activite_at)
select gen_random_uuid(), g.clients[1 + i % 45000], g.fiches[1 + (i * 7 + i / 45000) % 5000], g.profils_p[1 + (i * 7 + i / 45000) % 5000],
       now() - (i % 400) * interval '1 day', now() - (i % 300) * interval '1 day', now() - (i % 300) * interval '1 day'
  from generate_series(1, 80000) i cross join g_ids g;
create temp table g_c on commit drop as select id, client_id, prestataire_profil_id, row_number() over () as n from public.conversations;
insert into public.messages (conversation_id, auteur_id, contenu, type, created_at)
select c.id, case when j % 2 = 0 then c.client_id else c.prestataire_profil_id end, 'Bonjour, message de charge ' || j, 'texte',
       now() - (j % 400) * interval '1 day'
  from generate_series(1, 600000) j join g_c c on c.n = 1 + j % (select count(*) from g_c);

insert into public.avis (reservation_id, prestataire_id, client_id, note, commentaire, created_at)
select r.id, r.prestataire_id, r.client_id, 1 + (row_number() over ()) % 5, 'Avis de charge', r.created_at + interval '3 days'
  from (select id, prestataire_id, client_id, created_at from public.reservations r0 where statut = 'terminee' and not exists (select 1 from public.avis a where a.reservation_id = r0.id) limit 40000) r;
insert into public.prestataires_stats (prestataire_id, nb_avis, note_moyenne)
select prestataire_id, count(*), round(avg(note), 2) from public.avis group by 1
on conflict (prestataire_id) do update set nb_avis = excluded.nb_avis, note_moyenne = excluded.note_moyenne;

insert into public.notifications (destinataire_id, type, titre, corps, created_at, lue_le)
select g.clients[1 + i % 45000], 'nouvelle_demande', 'Nouvelle demande', 'Corps de charge', now() - (i % 400) * interval '1 day',
       case when i % 3 = 0 then now() end
  from generate_series(1, 300000) i cross join g_ids g;

insert into public.envois_push (destinataire_id, origine, titre, nb_appareils, statut, created_at)
select g.clients[1 + i % 45000], 'notification', 'Titre', 1, (array['envoye','accepte','erreur'])[1 + i % 3], now() - (i % 400) * interval '1 day'
  from generate_series(1, 100000) i cross join g_ids g;

insert into public.journal_admin (created_at, acteur_id, acteur_role, action, ressource, ressource_id, raison, resultat)
select now() - (i % 400) * interval '1 day', (select id from g_super), 'super_admin',
       (array['compte.suspendre','prestataire.valider','reservation.annuler','contact.consulter','signalement.consulter'])[1 + i % 5],
       'profil', g.clients[1 + i % 45000]::text, 'Raison de charge ' || i, case when i % 50 = 0 then 'refus' else 'succes' end
  from generate_series(1, 100000) i cross join g_ids g;

insert into public.signalements (auteur_id, cible_type, cible_id, cible_profil_id, motif, gravite, statut, created_at)
select g.clients[1 + i % 45000], 'prestataire', g.fiches[1 + i % 5000], g.profils_p[1 + i % 5000],
       (array['arnaque','harcelement','contenu_inapproprie','faux_profil','spam','autre'])[1 + i % 6],
       (array['faible','moyenne','haute','critique'])[1 + i % 4], case when i % 20 = 0 then 'ouvert' else 'traite' end,
       now() - (i % 400) * interval '1 day'
  from generate_series(1, 10000) i cross join g_ids g;

insert into public.litiges (reservation_id, ouvert_par, partie_adverse, motif, description, statut, created_at, maj_le)
select r.id, r.client_id, f.profil_id, 'qualite', 'Description de charge du litige ' || r.n,
       case when r.n % 15 = 0 then 'ouvert' else 'clos' end, r.created_at + interval '5 days', r.created_at + interval '6 days'
  from (select id, client_id, prestataire_id, created_at, row_number() over () as n from public.reservations where statut = 'terminee' offset 40000 limit 3000) r
  join public.prestataires f on f.id = r.prestataire_id;
insert into public.litige_messages (litige_id, auteur_id, auteur_role, contenu, created_at)
select l.id, l.ouvert_par, 'client', 'Message de litige ' || k, l.created_at + k * interval '1 hour'
  from public.litiges l cross join generate_series(1, 5) k;

insert into public.demandes_donnees (email, type, origine, statut, echeance, created_at)
select 'demande' || i || '@exemple.sn', (array['acces','export','suppression','rectification'])[1 + i % 4], 'email',
       case when i % 10 = 0 then 'recue' else 'traitee' end, current_date + (i % 60) - 30, now() - (i % 400) * interval '1 day'
  from generate_series(1, 500) i;

insert into auth.audit_log_entries (instance_id, id, payload, created_at, ip_address)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(),
       json_build_object('action', (array['login','token_refreshed','token_refreshed','token_refreshed','logout','user_recovery_requested','user_signedup'])[1 + i % 7],
                         'actor_id', g.clients[1 + i % 45000], 'traits', json_build_object('user_email', 'charge' || (i % 45000) || '@exemple.sn')),
       now() - (i % 400) * interval '1 day' - random() * interval '1 day', '10.0.' || (i % 250) || '.' || (i % 200)
  from generate_series(1, 1000000) i cross join g_ids g;

insert into auth.sessions (id, user_id, created_at, updated_at, user_agent, ip, aal)
select gen_random_uuid(), g.clients[1 + i % 45000], now() - (i % 30) * interval '1 day', now() - (i % 30) * interval '1 day',
       'Mozilla/5.0 charge', ('10.1.' || (i % 250) || '.' || (i % 200))::inet, 'aal1'
  from generate_series(1, 30000) i cross join g_ids g;

analyze auth.users; analyze auth.audit_log_entries; analyze auth.sessions;
analyze public.profils; analyze public.prestataires; analyze public.verifications; analyze public.reservations;
analyze public.conversations; analyze public.messages; analyze public.avis; analyze public.prestataires_stats; analyze public.notifications;
analyze public.envois_push; analyze public.journal_admin; analyze public.signalements; analyze public.litiges; analyze public.litige_messages;
analyze public.demandes_donnees;

select id as super from g_super \gset
select id as un_client from g_u where role = 'client' and i = 30000 \gset
select id as une_fiche from g_p where i = 1234 \gset
select id as une_resa from public.reservations order by created_at desc limit 1 \gset
select count(*) as nb_audit from auth.audit_log_entries \gset
\echo Volumes : 50 000 comptes, 5 000 fiches, 200 000 réservations, 80 000 conversations, 600 000 messages, 1 000 000 événements d'authentification

set local session_replication_role = origin;
-- « aal2 » : l'équipe agit avec son second facteur (ANO-010).
select set_config('request.jwt.claims', json_build_object('sub', :'super', 'role', 'authenticated', 'aal', 'aal2')::text, true) \g /dev/null
set local role authenticated;
\timing on
\echo --- tableau de bord (30 j)
select length(public.admin_tableau_de_bord(current_date - 30, current_date)::text);
\echo --- actions requises
select length(public.admin_actions_requises()::text);
\echo --- indicateurs de contenu (30 j)
select length(public.admin_indicateurs_contenu(current_date - 30, current_date)::text);
\echo --- utilisateurs : page 1
select length(public.admin_utilisateurs()::text);
\echo --- utilisateurs : recherche « Diallo 3 »
select length(public.admin_utilisateurs('Diallo 3')::text);
\echo --- utilisateurs : page 1000
select length(public.admin_utilisateurs(page => 1000)::text);
\echo --- utilisateurs : sanctionnés
select length(public.admin_utilisateurs(filtre_statut => 'sanctionne')::text);
\echo --- fiche utilisateur
select length(public.admin_utilisateur(:'un_client')::text);
\echo --- prestataires : page 1
select length(public.admin_prestataires()::text);
\echo --- prestataires : dossiers soumis
select length(public.admin_prestataires(verification => 'soumise', tri => 'soumission')::text);
\echo --- fiche prestataire
select length(public.admin_prestataire(:'une_fiche')::text);
\echo --- clients du prestataire
select length(public.admin_clients_du_prestataire(:'une_fiche')::text);
\echo --- réservations : page 1
select length(public.admin_reservations()::text);
\echo --- réservations : recherche « Atelier 12 »
select length(public.admin_reservations('Atelier 12')::text);
\echo --- réservations : sans réponse
select length(public.admin_reservations(sans_reponse => true)::text);
\echo --- réservations : acompte payé, 90 jours
select length(public.admin_reservations(acompte => 'paye', du => current_date - 90, au => current_date)::text);
\echo --- fiche réservation
select length(public.admin_reservation(:'une_resa')::text);
\echo --- journal : page 1
select length(public.admin_journal()::text);
\echo --- journal : recherche « charge 4242 »
select length(public.admin_journal('charge 4242')::text);
\echo --- recherche globale « Awa »
select length(public.admin_recherche('Awa')::text);
\echo --- signalements
select length(public.admin_signalements()::text);
\echo --- avis
select length(public.admin_avis()::text);
\echo --- catalogue
select length(public.admin_catalogue()::text);
\echo --- zones
select length(public.admin_zones()::text);
\echo --- notifications
select length(public.admin_notifications()::text);
\echo --- envois push
select length(public.admin_envois_push()::text);
\echo --- litiges
select length(public.admin_litiges()::text);
\echo --- demandes sur les données
select length(public.admin_demandes_donnees()::text);
\echo --- sécurité (30 j)
select length(public.admin_securite(current_date - 30, current_date)::text);
\echo --- sessions d'un compte
select length(public.admin_sessions(:'un_client')::text);
\echo --- statistiques (30 j)
select length(public.admin_statistiques(current_date - 30, current_date)::text);
\echo --- statistiques (365 j)
select length(public.admin_statistiques(current_date - 365, current_date)::text);
\echo --- export des réservations (30 j)
select length(public.admin_exporter('reservations', current_date - 30, current_date)::text);
\timing off
rollback;
