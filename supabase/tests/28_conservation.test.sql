-- Durées de conservation et supervision des tâches (20261017120000) : la purge ne touche que ce
-- qui a dépassé sa durée et qui est terminé ; une tâche planifiée en échec donne une alerte.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, raw_user_meta_data) values
  ('d0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client", "telephone": "+221770001001"}'),
  ('d0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire", "telephone": "+221770001002"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('e0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
alter table public.reservations disable trigger reservations_creneau;
insert into public.reservations (id, prestataire_id, client_id, date_evenement, statut) values
  ('f0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', current_date - 1, 'confirmee');
alter table public.reservations enable trigger reservations_creneau;

-- Notifications : une de 13 mois, une récente.
insert into public.notifications (destinataire_id, type, titre, corps, created_at) values
  ('d0000000-0000-4000-8000-000000000001', 'rappel', 'Ancienne', 'x', now() - interval '13 months'),
  ('d0000000-0000-4000-8000-000000000001', 'rappel', 'Récente', 'x', now() - interval '2 months');

-- Signalements : traité il y a 4 ans, ouvert il y a 4 ans (encore à traiter), traité récemment.
insert into public.signalements (auteur_id, cible_type, cible_id, cible_profil_id, motif, statut, traite_le, created_at) values
  ('d0000000-0000-4000-8000-000000000001', 'profil', 'd0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002', 'autre', 'traite', now() - interval '4 years', now() - interval '4 years'),
  ('d0000000-0000-4000-8000-000000000001', 'profil', 'd0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002', 'autre', 'ouvert', null, now() - interval '4 years'),
  ('d0000000-0000-4000-8000-000000000001', 'profil', 'd0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002', 'autre', 'rejete', now() - interval '1 year', now() - interval '1 year');

-- Litiges : clos il y a 4 ans (avec une pièce), clos récemment.
insert into public.litiges (id, reservation_id, ouvert_par, partie_adverse, motif, description, statut, traite_le, created_at) values
  ('a1000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   'd0000000-0000-4000-8000-000000000002', 'autre', 'Ancien litige', 'clos', now() - interval '4 years', now() - interval '4 years'),
  ('a1000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   'd0000000-0000-4000-8000-000000000002', 'autre', 'Litige récent', 'clos', now() - interval '1 month', now() - interval '1 month');
insert into public.litige_messages (litige_id, auteur_id, auteur_role, contenu, piece_chemin) values
  ('a1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'client', 'Preuve',
   'a1000000-0000-4000-8000-000000000001/preuve.jpg');

-- Demandes sur les données : traitée il y a 4 ans, reçue il y a 4 ans (encore à traiter).
insert into public.demandes_donnees (profil_id, email, type, statut, echeance, traite_le, created_at) values
  ('d0000000-0000-4000-8000-000000000001', 'awa@tests.sn', 'acces', 'traitee', current_date, now() - interval '4 years', now() - interval '4 years'),
  ('d0000000-0000-4000-8000-000000000001', 'awa@tests.sn', 'export', 'recue', current_date, null, now() - interval '4 years');

select is(public.purger_donnees_conservees(),
  '{"litiges": 1, "notifications": 1, "signalements": 1, "demandes_donnees": 1, "historique_telephone": 0}'::jsonb,
  'la purge supprime ce qui a dépassé sa durée');
select is((select titre from public.notifications where destinataire_id = 'd0000000-0000-4000-8000-000000000001'), 'Récente',
  'une notification récente reste');
select is((select count(*)::int from public.signalements where auteur_id = 'd0000000-0000-4000-8000-000000000001'), 2,
  'un signalement encore ouvert ou traité récemment reste');
select is((select description from public.litiges where reservation_id = 'f0000000-0000-4000-8000-000000000001'), 'Litige récent',
  'un litige clos récemment reste');
select is((select count(*)::int from public.litige_messages where litige_id = 'a1000000-0000-4000-8000-000000000001'), 0,
  'les messages du litige purgé partent avec lui');
select is((select count(*)::int from public.fichiers_a_effacer where bucket = 'litiges' and chemin = 'a1000000-0000-4000-8000-000000000001/preuve.jpg'), 1,
  'sa pièce rejoint la file des fichiers à effacer du stockage');
select is((select statut from public.demandes_donnees where profil_id = 'd0000000-0000-4000-8000-000000000001'), 'recue',
  'une demande non traitée reste, quel que soit son âge');
select is(public.purger_donnees_conservees(),
  '{"litiges": 0, "notifications": 0, "signalements": 0, "demandes_donnees": 0, "historique_telephone": 0}'::jsonb,
  'rejouée, la purge ne fait plus rien');
select is((select count(*)::int from cron.job where jobname = 'conservation'), 1, 'la purge est planifiée chaque jour');

-- Durée réglable : à 1 mois, la notification de 2 mois part aussi.
update public.parametres set valeur = '1' where cle = 'conservation.notifications_mois';
-- (Compté sur la seule personne de l'essai : la base peut avoir d'autres notifications de plus d'un mois.)
select public.purger_donnees_conservees();
select is((select count(*)::int from public.notifications where destinataire_id = 'd0000000-0000-4000-8000-000000000001'), 0,
  'la durée suit le paramètre');

-- Une tâche planifiée en échec donne une alerte.
insert into cron.job_run_details (jobid, runid, job_pid, database, username, command, status, return_message, start_time, end_time)
select jobid, 999999, 0, 'postgres', 'postgres', 'select 1', 'failed', 'ERROR: essai', now() - interval '1 hour', now() - interval '1 hour'
  from cron.job where jobname = 'rappels-veille';
select public.superviser();
select is((select count(*)::int from public.alertes_supervision where type = 'tache' and cle = 'tache:rappels-veille'), 1,
  'une tâche en échec est signalée aux Super Admins');

select * from finish();
rollback;
