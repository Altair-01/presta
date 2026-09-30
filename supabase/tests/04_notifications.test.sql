-- Notifications : chacun choisit ce qui part sur son téléphone, le serveur
-- s'y tient, et rien ne se perd dans l'application. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- ─── Données de test ──────────────────────────────────────────────────────
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
-- Le téléphone d'Awa est enregistré pour les notifications.
insert into public.appareils (jeton, profil_id, plateforme)
values ('ExponentPushToken[tests-awa]', 'a0000000-0000-4000-8000-000000000001', 'ios');

-- ─── Préférences : chacun les siennes ─────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$ insert into public.preferences_notifications (profil_id, messages, reservations)
     values ('a0000000-0000-4000-8000-000000000001', false, false) $$,
  'une utilisatrice règle ses notifications'
);
select throws_ok(
  $$ insert into public.preferences_notifications (profil_id) values ('a0000000-0000-4000-8000-000000000003') $$,
  '42501', null,
  'on ne règle pas les notifications de quelqu''un d''autre'
);
-- Demande d'Awa : elle ouvre la conversation avec Pape.
insert into public.reservations (id, prestataire_id, client_id, date_evenement)
values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000001', current_date + 10);

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is_empty(
  $$ select profil_id from public.preferences_notifications $$,
  'on ne lit pas les réglages des autres'
);
update public.preferences_notifications set messages = true where profil_id = 'a0000000-0000-4000-8000-000000000001';
reset role;
select is(
  (select messages from public.preferences_notifications where profil_id = 'a0000000-0000-4000-8000-000000000001'),
  false,
  'on ne modifie pas les réglages des autres'
);

-- ─── Le serveur s'y tient ─────────────────────────────────────────────────
-- Pape répond : Awa a coupé les messages, rien ne part sur son téléphone.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
insert into public.messages (conversation_id, auteur_id, contenu)
select conversation_id, 'a0000000-0000-4000-8000-000000000002', 'Bonjour Awa'
  from public.reservations where id = 'c0000000-0000-4000-8000-000000000001';
-- Pape confirme : Awa a coupé les réservations.
update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000001';
reset role;

select is(
  (select count(*)::int from public.envois_push where destinataire_id = 'a0000000-0000-4000-8000-000000000001'),
  0,
  'rien ne part sur le téléphone pour une catégorie coupée'
);
select is(
  (select count(*)::int from public.notifications
    where destinataire_id = 'a0000000-0000-4000-8000-000000000001' and type = 'reservation_confirmee'),
  1,
  'la notification reste consultable dans l''application'
);

-- Awa rétablit les messages : le suivant part.
update public.preferences_notifications set messages = true where profil_id = 'a0000000-0000-4000-8000-000000000001';
update public.messages set lu_le = now() where auteur_id = 'a0000000-0000-4000-8000-000000000002';
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
insert into public.messages (conversation_id, auteur_id, contenu)
select conversation_id, 'a0000000-0000-4000-8000-000000000002', 'À samedi'
  from public.reservations where id = 'c0000000-0000-4000-8000-000000000001';
reset role;
select is(
  (select count(*)::int from public.envois_push
    where destinataire_id = 'a0000000-0000-4000-8000-000000000001' and origine = 'message'),
  1,
  'une catégorie rétablie repart sur le téléphone'
);
select is(
  public.push_souhaite('a0000000-0000-4000-8000-000000000003', 'litiges'),
  true,
  'sans réglage, tout est reçu'
);

select * from finish();
rollback;
