-- Vérification « vérifier, puis effacer » et NINEA / RCCM réservés à l'équipe.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn',  '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'awa@tests.sn',   '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000009', 'super@tests.sn', '{"nom_complet": "Super Test", "role": "client"}');
insert into public.admin_membres (profil_id, role_cle) values ('a0000000-0000-4000-8000-000000000009', 'super_admin');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar');

-- Pape dépose recto et verso, puis soumet : le selfie n'est plus exigé.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
insert into public.pieces_verification (prestataire_id, type, chemin) values
  ('b0000000-0000-4000-8000-000000000001', 'identite_recto', 'b0000000-0000-4000-8000-000000000001/recto.jpg'),
  ('b0000000-0000-4000-8000-000000000001', 'identite_verso', 'b0000000-0000-4000-8000-000000000001/verso.jpg'),
  ('b0000000-0000-4000-8000-000000000001', 'realisation',    'b0000000-0000-4000-8000-000000000001/travail.jpg');
select lives_ok($$ select public.soumettre_verification() $$, 'recto et verso suffisent pour soumettre');

-- NINEA déclaré : invisible pour lui comme pour les autres, sauf un indicateur.
select lives_ok($$ select public.declarer_entreprise('005123456 2G3', 'SN-DKR-2020-A-12345') $$, 'NINEA et RCCM déclarés');
select throws_ok($$ select public.declarer_entreprise('12AB', null) $$, 'P0001', 'NINEA invalide', 'un NINEA mal formé est refusé');
select throws_ok($$ select * from public.prestataires_entreprise $$, '42501', null, 'le prestataire ne relit pas ses numéros par l’API');
select is(public.mon_entreprise(), '{"verifie": false, "rccm_declare": true, "ninea_declare": true}'::jsonb,
  'il voit seulement ce qu’il a déclaré, sans les numéros');
select throws_ok($$ select public.admin_entreprise('b0000000-0000-4000-8000-000000000001') $$, '42501', null,
  'un utilisateur ne lit pas les numéros');

-- Un client non plus.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select throws_ok($$ select * from public.prestataires_entreprise $$, '42501', null, 'un client ne lit pas les numéros');
reset role;
set local role anon;
select throws_ok($$ select * from public.prestataires_entreprise $$, '42501', null, 'un visiteur non plus');
select throws_ok($$ select public.acompte_possible('b0000000-0000-4000-8000-000000000001') $$, '42501', null,
  'le droit à l’acompte reste interne au serveur');
reset role;

-- L'équipe (second facteur) lit les numéros, vérifie, et valide l'identité par téléphone.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000009", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select is(public.admin_entreprise('b0000000-0000-4000-8000-000000000001') ->> 'ninea', '005123456 2G3', 'l’équipe lit le NINEA');
select lives_ok($$ select public.admin_verifier_entreprise('b0000000-0000-4000-8000-000000000001', true) $$, 'l’équipe vérifie le NINEA');
select lives_ok($$ select public.examiner_verification('b0000000-0000-4000-8000-000000000001', true, null, 'telephone', 'cni') $$,
  'validation avec attestation (téléphone, CNI)');
reset role;

select ok(public.acompte_possible('b0000000-0000-4000-8000-000000000001'), 'NINEA vérifié : acompte possible');
select is((select count(*)::int from public.pieces_verification
            where prestataire_id = 'b0000000-0000-4000-8000-000000000001' and type in ('identite_recto', 'identite_verso')),
  0, 'les pièces d’identité sont effacées à la décision');
select is((select count(*)::int from public.pieces_verification
            where prestataire_id = 'b0000000-0000-4000-8000-000000000001' and type = 'realisation'),
  1, 'les réalisations restent');
select is((select count(*)::int from public.fichiers_a_effacer
            where chemin like 'b0000000-0000-4000-8000-000000000001/%'), 2, 'leurs fichiers attendent l’effacement du stockage');
select is((select identite_mode || '/' || identite_piece from public.verifications
            where prestataire_id = 'b0000000-0000-4000-8000-000000000001'), 'telephone/cni', 'l’attestation reste dans le dossier');
select ok(exists (select 1 from public.journal_admin where action = 'entreprise.consulter'), 'la lecture du NINEA est journalisée');

-- Changer de numéro annule la vérification.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select public.declarer_entreprise('005999999', null);
reset role;
select ok(not public.acompte_possible('b0000000-0000-4000-8000-000000000001'), 'un nouveau NINEA est à revérifier');

select * from finish();
rollback;
