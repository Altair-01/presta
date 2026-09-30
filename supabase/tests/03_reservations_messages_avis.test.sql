-- Réservations, conversations et avis : les règles que le serveur tient seul.
-- Scénarios tirés de l'audit du 23/09/2026 (H2, M1, M6, M7) et des règles
-- métier. Transaction annulée : rien ne reste en base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- ─── Données de test ──────────────────────────────────────────────────────
-- Awa (cliente), Pape (prestataire vérifié, sans horaires : toujours
-- disponible), Ibou (tiers), Nafi (prestataire pas encore vérifiée).
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000004', 'nafi@tests.sn', '{"nom_complet": "Nafi Test", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now()),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000004',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Nafi', 'dakar', false, null);

-- ─── Demandes (Awa) ───────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ insert into public.reservations (id, prestataire_id, client_id, date_evenement, reponse_attendue_avant, statut)
     values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001',
             'a0000000-0000-4000-8000-000000000001', current_date + 10, now() + interval '60 days', 'en_attente') $$,
  'une cliente envoie une demande'
);
select ok(
  (select reponse_attendue_avant < now() + interval '49 hours'
     from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'),
  'le délai de réponse est fixé par le serveur, pas par la cliente (H2)'
);
select throws_ok(
  $$ insert into public.reservations (prestataire_id, client_id, date_evenement)
     values ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', current_date + 10) $$,
  '42501', null,
  'on ne réserve pas chez un prestataire non publié (M1)'
);
select throws_ok(
  $$ insert into public.reservations (prestataire_id, client_id, date_evenement, statut)
     values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 11, 'confirmee') $$,
  '42501', null,
  'une demande ne naît pas confirmée'
);
select throws_ok(
  $$ insert into public.reservations (prestataire_id, client_id, date_evenement)
     values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 11) $$,
  '42501', null,
  'on ne fait pas de demande au nom de quelqu''un d''autre'
);

-- Limite de demandes en attente chez un même prestataire (M7).
insert into public.reservations (prestataire_id, client_id, date_evenement)
values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 12),
       ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 13);
select throws_ok(
  $$ insert into public.reservations (prestataire_id, client_id, date_evenement)
     values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 14) $$,
  null,
  'au-delà de trois demandes en attente chez un même prestataire, refus (M7)'
);

select throws_ok(
  $$ update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000001' $$,
  null,
  'une cliente ne confirme pas sa propre demande'
);

-- ─── Conversation liée ────────────────────────────────────────────────────
select isnt(
  (select conversation_id from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'),
  null,
  'la demande ouvre une conversation'
);
select lives_ok(
  $$ insert into public.messages (id, conversation_id, auteur_id, contenu)
     select 'd0000000-0000-4000-8000-000000000001', conversation_id, 'a0000000-0000-4000-8000-000000000001', 'Bonjour'
       from public.reservations where id = 'c0000000-0000-4000-8000-000000000001' $$,
  'une participante écrit dans sa conversation'
);
select throws_ok(
  $$ update public.messages set contenu = 'Réécrit' where id = 'd0000000-0000-4000-8000-000000000001' $$,
  null,
  'un message envoyé ne se réécrit pas'
);
select throws_ok(
  $$ update public.messages set lu_le = now() where id = 'd0000000-0000-4000-8000-000000000001' $$,
  null,
  'on ne marque pas comme lu son propre message'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, auteur_id, contenu)
     select conversation_id, 'a0000000-0000-4000-8000-000000000001', repeat('x', 2001)
       from public.reservations where id = 'c0000000-0000-4000-8000-000000000001' $$,
  '23514', null,
  'un message trop long est refusé par la base (M6)'
);

-- ─── Ibou, étranger à la conversation ─────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is_empty(
  $$ select id from public.reservations where id = 'c0000000-0000-4000-8000-000000000001' $$,
  'un tiers ne voit pas la réservation'
);
select is_empty(
  $$ select id from public.messages where id = 'd0000000-0000-4000-8000-000000000001' $$,
  'un tiers ne lit pas la conversation'
);
reset role;
select throws_ok(
  format($$ set local role authenticated;
            insert into public.messages (conversation_id, auteur_id, contenu)
            values (%L, 'a0000000-0000-4000-8000-000000000003', 'Intrusion') $$,
         (select conversation_id from public.reservations where id = 'c0000000-0000-4000-8000-000000000001')),
  '42501', null,
  'un tiers n''écrit pas dans la conversation'
);
reset role;

-- ─── Pape, le prestataire ─────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$ update public.messages set lu_le = now() where id = 'd0000000-0000-4000-8000-000000000001' $$,
  'le destinataire marque le message comme lu'
);
select lives_ok(
  $$ update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000001' $$,
  'le prestataire confirme la demande'
);
select throws_ok(
  $$ update public.reservations set statut = 'terminee' where id = 'c0000000-0000-4000-8000-000000000001' $$,
  'P0001', null,
  'une prestation à venir ne se clôt pas'
);
select throws_ok(
  $$ update public.reservations set acompte_statut = 'paye' where id = 'c0000000-0000-4000-8000-000000000001' $$,
  null,
  'le statut de paiement ne s''écrit pas depuis l''API'
);

-- ─── Awa annule : seulement ce qui attend une réponse ─────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select throws_ok(
  $$ update public.reservations set statut = 'annulee' where id = 'c0000000-0000-4000-8000-000000000001' $$,
  null,
  'une réservation confirmée ne s''annule pas depuis l''application'
);
select lives_ok(
  $$ update public.reservations set statut = 'annulee'
      where client_id = 'a0000000-0000-4000-8000-000000000001' and date_evenement = current_date + 12 $$,
  'une demande en attente s''annule'
);
reset role;
select is(
  (select count(*)::int from public.notifications
    where destinataire_id = 'a0000000-0000-4000-8000-000000000002' and type = 'reservation_annulee'),
  1,
  'le prestataire est prévenu de l''annulation'
);

-- ─── Avis : après la prestation, une fois, par la cliente ─────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ insert into public.avis (reservation_id, prestataire_id, client_id, note)
     values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 5) $$,
  '42501', null,
  'pas d''avis avant la fin de la prestation'
);
reset role;
update public.reservations set statut = 'terminee' where id = 'c0000000-0000-4000-8000-000000000001';
set local role authenticated;
select lives_ok(
  $$ insert into public.avis (reservation_id, prestataire_id, client_id, note)
     values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 5) $$,
  'la cliente laisse un avis une fois la prestation terminée'
);
select throws_ok(
  $$ insert into public.avis (reservation_id, prestataire_id, client_id, note)
     values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 1) $$,
  null,
  'un seul avis par réservation'
);

reset role;
select * from finish();
rollback;
