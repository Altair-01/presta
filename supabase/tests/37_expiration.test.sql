-- D2 : expiration des demandes dépassées — inactive par défaut, puis selon le type de créneau, en
-- série (dates passées seulement, la suivante devient la tête), historique et notifications.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
insert into public.prestations (id, prestataire_id, titre, mecanique, forme, regle_prix, prix_fcfa, accepte_recurrence) values
  ('e0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Ménage', 'demande', 'journee', 'fixe', 8000, true);

-- Demandes en attente : une journée, un horaire du jour, une à venir, une série de trois.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 2),
  ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 9);
insert into public.reservations (id, prestataire_id, client_id, date_evenement, type_creneau, heure_debut, duree_heures) values
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 3, 'horaire', '00:00', 1);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id, serie_frequence, serie_occurrences, zone, lieu) values
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 4, 'e0000000-0000-4000-8000-000000000001', 'hebdo', 3, 'Fann', '5 rue Z');
reset role;
-- Reculées dans le temps (une demande ne se crée pas dans le passé) : la journée à hier, l'horaire à
-- ce matin minuit, la première date de la série à hier (les suivantes restent à venir).
set local session_replication_role = replica;
update public.reservations set date_evenement = current_date - 1 where id in ('c0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000004');
update public.reservations set date_evenement = current_date where id = 'c0000000-0000-4000-8000-000000000002';
set local session_replication_role = origin;

-- ─── Inactive par défaut ──────────────────────────────────────────────────────
select is(public.expirer_demandes(), 0, 'paramètre à 0 : rien n''expire');
select is((select statut from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'), 'en_attente', 'la demande reste en attente');

-- ─── Activée ──────────────────────────────────────────────────────────────────
update public.parametres set valeur = '1' where cle = 'reservation.expiration_active';
select ok(public.expirer_demandes() >= 3, 'les demandes dépassées expirent (celles de l''essai, et d''autres de la base locale)');
select is((select statut || '/' || etat_prestation || '/' || etat_cloture from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'),
  'expiree/annulee/annulee', 'journée d''hier : expirée, prestation et clôture annulées');
select is((select statut from public.reservations where id = 'c0000000-0000-4000-8000-000000000002'), 'expiree', 'horaire commencé ce matin : expiré');
select is((select statut from public.reservations where id = 'c0000000-0000-4000-8000-000000000003'), 'en_attente', 'demande à venir : intacte');
select is((select array_agg(statut order by serie_rang) from public.reservations where serie_id = 'c0000000-0000-4000-8000-000000000004'),
  array['expiree', 'en_attente', 'en_attente'], 'série : seule la date passée expire');
select is((select count(*)::int from public.notifications where type = 'demande_expiree' and reservation_id = 'c0000000-0000-4000-8000-000000000001'),
  2, 'le client et le prestataire sont prévenus');
select ok(exists (select 1 from public.evenements_reservation where reservation_id = 'c0000000-0000-4000-8000-000000000001' and type = 'expiree'),
  'l''expiration est dans l''historique certifié');
select is((public.verifier_chaine_reservation('c0000000-0000-4000-8000-000000000001') ->> 'intacte')::boolean, true, 'chaîne intacte');
select is(public.expirer_demandes(), 0, 'rejouée : rien de plus');

-- ─── La deuxième date devient la tête ─────────────────────────────────────────
select ok(public.tete_de_serie((select r from public.reservations r where serie_id = 'c0000000-0000-4000-8000-000000000004' and serie_rang = 2)),
  'la deuxième date est la tête de la série');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
update public.reservations set statut = 'confirmee' where serie_id = 'c0000000-0000-4000-8000-000000000004' and serie_rang = 2;
select is((select array_agg(statut order by serie_rang) from public.reservations where serie_id = 'c0000000-0000-4000-8000-000000000004'),
  array['expiree', 'confirmee', 'confirmee'], 'la confirmer confirme la date suivante');
-- PK-10 (revue du 28/10/2026) : 1re date expirée, la suivante confirmée — son adresse se lit.
select is(public.adresse_reservation((select id from public.reservations where serie_id = 'c0000000-0000-4000-8000-000000000004' and serie_rang = 2)),
  '5 rue Z', 'PK-10 : le prestataire lit l''adresse d''une date confirmée après l''expiration de la 1re');
select is(public.adresse_reservation('c0000000-0000-4000-8000-000000000004'), null, 'PK-10 : pas celle de la date expirée');
select throws_ok($$ update public.reservations set statut = 'expiree' where id = 'c0000000-0000-4000-8000-000000000003' $$,
  null, null, 'l''API ne peut pas écrire ce statut');
select is(public.fil_ouvert('c0000000-0000-4000-8000-000000000001'), false, 'le fil d''une demande expirée est en lecture seule');

select * from finish();
rollback;
