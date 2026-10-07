-- Débit des messages (ANO-009) et appareils liés à leur session (ANO-033).
-- Transaction annulée : rien ne part (la file de pg_net est annulée).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
update public.parametres set valeur = '5' where cle = 'messagerie.messages_par_minute';

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement)
values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 10);

-- ── ANO-009 ──
select lives_ok(
  $$ insert into public.messages (reservation_id, auteur_id, contenu)
     select 'c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Message ' || g from generate_series(1, 5) g $$,
  'jusqu’à la limite, les messages passent (le récapitulatif de la demande ne compte pas)');
select throws_ok(
  $$ insert into public.messages (reservation_id, auteur_id, contenu)
     values ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Un de trop') $$,
  'P0001', 'Trop de messages en peu de temps', 'au-delà, refusé');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select lives_ok(
  $$ insert into public.messages (reservation_id, auteur_id, contenu)
     values ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'Bonjour Awa') $$,
  'l’autre personne écrit normalement');
reset role;

-- ── ANO-033 ──
insert into auth.sessions (id, user_id, created_at, updated_at, aal)
values ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', now(), now(), 'aal1');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated", "session_id": "d0000000-0000-4000-8000-000000000001"}', true);
set local role authenticated;
insert into public.appareils (jeton, profil_id, plateforme, session_id)
values ('ExponentPushToken[test-awa]', 'a0000000-0000-4000-8000-000000000001', 'ios', 'd0000000-0000-4000-8000-000000000099');
reset role;
select is((select session_id from public.appareils where jeton = 'ExponentPushToken[test-awa]'),
  'd0000000-0000-4000-8000-000000000001'::uuid, 'la session vient du jeton d’accès, pas du client');
select is(public.appareil_actif('d0000000-0000-4000-8000-000000000001'), true, 'session ouverte : l’appareil reçoit');
select is(public.appareil_actif(null), true, 'appareil d’avant (session inconnue) : il reçoit encore');
delete from auth.sessions where id = 'd0000000-0000-4000-8000-000000000001';
select is(public.appareil_actif('d0000000-0000-4000-8000-000000000001'), false, 'session fermée : plus rien');
select throws_ok($$ set local role authenticated; select public.appareil_actif(null) $$, '42501', null, 'fonction interne au serveur');

select * from finish();
rollback;
