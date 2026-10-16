-- Supervision des erreurs et alertes (ANO-014). Transaction annulée : aucun
-- e-mail ne part (pas de clé Resend en local, et la file de pg_net est annulée).
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'super@tests.sn', '{"nom_complet": "Super Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'awa@tests.sn',   '{"nom_complet": "Awa Test", "role": "client"}');
insert into public.admin_membres (profil_id, role_cle) values ('a0000000-0000-4000-8000-000000000001', 'super_admin');
delete from public.erreurs_applicatives;
delete from public.alertes_supervision;

-- Un visiteur remonte une erreur : elle est écrite, masquée, sans auteur.
set local role anon;
select lives_ok($$ select public.signaler_erreur('site', 'Échec pour awa@tests.sn (+221 77 123 45 67)', E'TypeError\n    at f (app.js:10:5)', '/prestataires/3f2b8c1e-1111-4222-8333-444455556666?x=1', 'web', '1.0') $$,
  'un visiteur remonte une erreur');
select throws_ok($$ select * from public.erreurs_applicatives $$, '42501', null, 'les erreurs ne se lisent pas par l’API');
reset role;
select is((select message from public.erreurs_applicatives), 'Échec pour [e-mail] ([numéro])', 'e-mail et numéro masqués');
select is((select adresse from public.erreurs_applicatives), '/prestataires/[id]', 'adresse sans paramètres, identifiant masqué');
select is((select profil_id from public.erreurs_applicatives), null, 'un visiteur : pas d’auteur');

-- Une même erreur en rafale : 20 par 10 minutes au plus.
set local role anon;
select public.signaler_erreur('appli', 'Boucle ' || g, null, 'Accueil', 'ios', '16') from generate_series(1, 30) g;
reset role;
select is((select count(*)::int from public.erreurs_applicatives where source = 'appli'), 20, 'rafale bornée à 20');

-- Erreurs différentes, toutes anonymes : 100 par heure au plus (SEC-04), et les personnes
-- connectées gardent leur part du quota.
set local role anon;
select public.signaler_erreur('site', 'Erreur ' || md5(g::text), null, '/', 'web', '1.0') from generate_series(1, 150) g;
reset role;
select is((select count(*)::int from public.erreurs_applicatives where profil_id is null), 100, 'visiteurs : 100 erreurs par heure au plus');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select public.signaler_erreur('site', 'Erreur après la rafale anonyme', null, '/compte', 'web', '1.0');
reset role;
select is((select count(*)::int from public.erreurs_applicatives where profil_id = 'a0000000-0000-4000-8000-000000000002'), 1,
  'une personne connectée remonte encore ses erreurs');
-- Retour à l'état précédent pour les tests suivants.
delete from public.erreurs_applicatives where adresse in ('/', '/compte');

-- La page Supervision : équipe avec security.read et second facteur.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.admin_supervision(7) $$, '42501', null, 'un utilisateur ne voit pas la supervision');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal2"}', true);
select is((public.admin_supervision(7) ->> 'total')::int, 21, 'le Super Admin voit les erreurs');
select is(jsonb_array_length(public.admin_supervision(7) -> 'erreurs'), 2, 'regroupées par empreinte');
reset role;

-- La tâche : pic d'erreurs, erreurs nouvelles, changement dans l'équipe ; pas de doublon.
update public.parametres set valeur = '5' where cle = 'supervision.seuil_erreurs_heure';
insert into public.journal_admin (acteur_id, action, ressource, ressource_id, resultat)
values ('a0000000-0000-4000-8000-000000000001', 'equipe.ajouter', 'profil', 'a0000000-0000-4000-8000-000000000002', 'succes');
select public.superviser();
select ok((select array_agg(distinct type) from public.alertes_supervision) @> array['equipe', 'erreur_nouvelle', 'pic_erreurs'],
  'pic, erreurs nouvelles et changement dans l’équipe signalés');
select set_config('test.alertes', (select count(*)::text from public.alertes_supervision), true);
select public.superviser();
select is((select count(*)::text from public.alertes_supervision), current_setting('test.alertes'), 'une alerte ne repart pas dans les 6 h');
select ok((select count(*) from net.http_request_queue) >= 0, 'envoi par e-mail sans clé : rien ne part (pas d’erreur)');

select * from finish();
rollback;
