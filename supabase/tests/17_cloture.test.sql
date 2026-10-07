-- Clôture bilatérale (docs/cloture/analyse.md, lot A) : qui peut quoi, la
-- conversion des anciennes builds, la confirmation explicite ou tacite, le
-- litige qui bloque, la décision de l'équipe, un historique qu'on ne réécrit
-- pas sans que cela se voie. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'sam@tests.sn',  '{"nom_complet": "Sam Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000004', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}');
insert into public.admin_membres (profil_id, role_cle) values ('a0000000-0000-4000-8000-000000000003', 'support');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());

-- Réservations confirmées, dont la date est passée (le contrôle du créneau
-- refuserait une date passée : il est suspendu le temps de les poser).
alter table public.reservations disable trigger reservations_creneau;
insert into public.reservations (id, prestataire_id, client_id, date_evenement, statut) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date - 1, 'confirmee'),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date - 1, 'confirmee'),
  ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date - 5, 'confirmee'),
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date - 1, 'confirmee'),
  ('c0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 7, 'confirmee');
alter table public.reservations enable trigger reservations_creneau;

select is((select etat_prestation || '/' || etat_cloture from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'),
  'a_venir/ouverte', 'une réservation commence « à venir », clôture ouverte');
select is((select type from public.evenements_reservation where reservation_id = 'c0000000-0000-4000-8000-000000000001' and rang = 1),
  'creee', 'sa création ouvre son historique');

-- ── Ce que chacun peut faire ──
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ update public.reservations set etat_cloture = 'cloturee' where id = 'c0000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'le client ne pose pas un état de clôture');
select throws_ok(
  $$ select public.declarer_prestation_terminee('c0000000-0000-4000-8000-000000000001') $$,
  'P0002', null, 'le client ne déclare pas la prestation terminée');
select throws_ok(
  $$ select public.valider_prestation('c0000000-0000-4000-8000-000000000001') $$,
  'P0001', 'Rien à confirmer', 'rien à confirmer avant la déclaration');
select throws_ok(
  $$ select count(*) from public.evenements_reservation $$,
  '42501', null, 'l’historique ne se lit pas directement');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok(
  $$ select public.valider_prestation('c0000000-0000-4000-8000-000000000001') $$,
  'P0002', null, 'le prestataire ne confirme pas à la place du client');
select throws_ok(
  $$ select public.declarer_prestation_terminee('c0000000-0000-4000-8000-000000000005') $$,
  'P0001', 'La prestation n''a pas encore eu lieu', 'pas de déclaration avant le jour de la prestation');

-- ── Ancienne build : « marquer terminée » déclare ──
select lives_ok(
  $$ update public.reservations set statut = 'terminee' where id = 'c0000000-0000-4000-8000-000000000001' $$,
  'l’ancien « marquer terminée » passe sans erreur');
reset role;
select is(
  (select statut || '/' || etat_prestation || '/' || declaree_par from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'),
  'confirmee/declaree_terminee/prestataire', '… et devient une déclaration : la prestation reste à confirmer');
select ok(
  (select validation_echeance between now() + interval '71 hours' and now() + interval '73 hours'
     from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'),
  'le client a 72 heures pour confirmer');
select is(
  (select count(*)::int from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000001'
      and type = 'prestation_declaree' and reservation_id = 'c0000000-0000-4000-8000-000000000001'),
  1, 'le client est prévenu');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select is(public.declarer_prestation_terminee('c0000000-0000-4000-8000-000000000001') ->> 'etat_prestation',
  'declaree_terminee', 'déclarer de nouveau ne change rien');
reset role;
select is(
  (select count(*)::int from public.evenements_reservation
    where reservation_id = 'c0000000-0000-4000-8000-000000000001' and type = 'prestation_declaree'),
  1, '… pas de second événement');

-- ── Confirmation par le client ──
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000004", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select public.historique_reservation('c0000000-0000-4000-8000-000000000001') $$,
  'P0002', null, 'un autre client ne voit pas l’historique');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(public.valider_prestation('c0000000-0000-4000-8000-000000000001') ->> 'etat_cloture',
  'cloturee', 'le client confirme : la réservation est clôturée');
select is(public.valider_prestation('c0000000-0000-4000-8000-000000000001') ->> 'etat_prestation',
  'validee', 'confirmer de nouveau ne change rien');
select ok(not ((public.historique_reservation('c0000000-0000-4000-8000-000000000001') -> 0) ? 'ip'),
  'l’historique des parties ne montre ni adresse IP ni navigateur');
select ok((public.dossier_cloture('c0000000-0000-4000-8000-000000000001') -> 'verification' ->> 'intact')::boolean,
  'le dossier de clôture est intact');
select lives_ok(
  $$ insert into public.avis (reservation_id, prestataire_id, client_id, note)
     values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 5) $$,
  'l’avis s’ouvre à la confirmation');
reset role;
select is(
  (select statut || '/' || validation_methode || '/' || (select count(*) from public.clotures c where c.reservation_id = r.id)
     from public.reservations r where id = 'c0000000-0000-4000-8000-000000000001'),
  'terminee/explicite/1', 'une confirmation explicite, un seul dossier');

-- ── Un historique qu'on ne réécrit pas ──
select throws_ok(
  $$ update public.evenements_reservation set type = 'annulee' where reservation_id = 'c0000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'un événement ne se modifie pas');
select throws_ok(
  $$ delete from public.evenements_reservation where reservation_id = 'c0000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'ni ne se supprime');
select throws_ok(
  $$ update public.clotures set montant_final_fcfa = 1 where reservation_id = 'c0000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'le dossier de clôture est figé');
alter table public.evenements_reservation disable trigger evenements_reservation_immuables;
update public.evenements_reservation set donnees = '{"falsifie": true}'
 where reservation_id = 'c0000000-0000-4000-8000-000000000001' and type = 'prestation_declaree';
alter table public.evenements_reservation enable trigger evenements_reservation_immuables;
select ok(not (public.verifier_chaine_reservation('c0000000-0000-4000-8000-000000000001') ->> 'intacte')::boolean,
  'un événement retouché par-dessous rompt la chaîne');
select ok(not (public.verifier_cloture('c0000000-0000-4000-8000-000000000001') ->> 'intact')::boolean,
  '… et le dossier n’est plus réputé intact');

-- ── Sans réponse : confirmation tacite ; sans déclaration : le serveur constate ──
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select public.declarer_prestation_terminee('c0000000-0000-4000-8000-000000000002');
reset role;
select set_config('request.jwt.claims', '', true);
update public.reservations set validation_echeance = now() - interval '1 hour' where id = 'c0000000-0000-4000-8000-000000000002';
select public.cloturer_prestations();
select is(
  (select statut || '/' || validation_methode || '/' || etat_cloture from public.reservations where id = 'c0000000-0000-4000-8000-000000000002'),
  'terminee/tacite/cloturee', 'à l’échéance, la prestation est confirmée tacitement et clôturée');
select is(
  (select etat_prestation || '/' || declaree_par from public.reservations where id = 'c0000000-0000-4000-8000-000000000003'),
  'declaree_terminee/systeme', 'trois jours après le créneau, sans déclaration, le serveur la constate');
select ok(
  (select public.peut_cloturer('c0000000-0000-4000-8000-000000000003') -> 'raisons' ? 'VALIDATION_CLIENT_REQUISE'
     from (select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true)) x),
  'peut_cloturer dit ce qui manque');

-- ── Litige du client : la prestation est contestée, l'équipe tranche ──
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select public.declarer_prestation_terminee('c0000000-0000-4000-8000-000000000004');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select public.ouvrir_litige('c0000000-0000-4000-8000-000000000004', 'qualite', 'La prestation n''est pas conforme à la demande.');
select throws_ok(
  $$ select public.valider_prestation('c0000000-0000-4000-8000-000000000004') $$,
  'P0001', 'Rien à confirmer', 'une prestation contestée ne se confirme pas');
reset role;
select set_config('request.jwt.claims', '', true);
update public.reservations set validation_echeance = now() - interval '1 hour' where id = 'c0000000-0000-4000-8000-000000000004';
select public.cloturer_prestations();
select is(
  (select etat_prestation || '/' || etat_cloture from public.reservations where id = 'c0000000-0000-4000-8000-000000000004'),
  'contestee/contestee', 'l’échéance ne confirme pas une prestation contestée');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select throws_ok(
  $$ select public.admin_cloturer_reservation('c0000000-0000-4000-8000-000000000004', 'realisee', 'Décision après examen') $$,
  'P0001', null, 'l’équipe tranche le litige avant de clôturer');
reset role;
update public.litiges set statut = 'resolu' where reservation_id = 'c0000000-0000-4000-8000-000000000004';
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select is(
  public.admin_cloturer_reservation('c0000000-0000-4000-8000-000000000004', 'non_realisee', 'Prestation non conforme, constatée sur pièces') ->> 'etat_cloture',
  'cloturee_par_equipe', 'l’équipe clôt la réservation contestée');
reset role;
select is(
  (select count(*)::int from public.journal_admin
    where acteur_id = 'a0000000-0000-4000-8000-000000000003' and action = 'reservation.cloturer'
      and ressource_id = 'c0000000-0000-4000-8000-000000000004'),
  1, 'la décision de l’équipe est au journal');

select * from finish();
rollback;
