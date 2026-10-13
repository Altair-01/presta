-- Vérification « vérifier, puis effacer » et NINEA / RCCM réservés à l'équipe.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn',  '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'awa@tests.sn',   '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000009', 'super@tests.sn', '{"nom_complet": "Super Test", "role": "client"}');
insert into public.admin_membres (profil_id, role_cle) values ('a0000000-0000-4000-8000-000000000009', 'super_admin');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar');

-- Pape dépose recto et verso : sans selfie, le dossier ne part pas.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
insert into public.pieces_verification (prestataire_id, type, chemin) values
  ('b0000000-0000-4000-8000-000000000001', 'identite_recto', 'b0000000-0000-4000-8000-000000000001/recto.jpg'),
  ('b0000000-0000-4000-8000-000000000001', 'identite_verso', 'b0000000-0000-4000-8000-000000000001/verso.jpg'),
  ('b0000000-0000-4000-8000-000000000001', 'realisation',    'b0000000-0000-4000-8000-000000000001/travail.jpg');
select throws_ok($$ select public.soumettre_verification('cni') $$, 'P0001', null, 'le selfie est obligatoire');
insert into public.pieces_verification (prestataire_id, type, chemin) values
  ('b0000000-0000-4000-8000-000000000001', 'selfie', 'b0000000-0000-4000-8000-000000000001/selfie.jpg');
select throws_ok($$ select public.soumettre_verification('carte_vitale') $$, 'P0001', null, 'une nature de pièce inconnue est refusée');
select lives_ok($$ select public.soumettre_verification('passeport') $$, 'dossier complet, nature de la pièce indiquée');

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

-- Une correction demandée ne supprime rien : le prestataire complète son dossier.
select lives_ok($$ select public.examiner_verification('b0000000-0000-4000-8000-000000000001', false, 'Selfie flou') $$,
  'correction demandée');
select is((select count(*)::int from public.pieces_verification where prestataire_id = 'b0000000-0000-4000-8000-000000000001'),
  4, 'les pièces restent après une demande de correction');
reset role;
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select lives_ok($$ select public.soumettre_verification('passeport') $$, 'renvoyé tel quel, sans redéposer');
reset role;
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000009", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select lives_ok($$ select public.examiner_verification('b0000000-0000-4000-8000-000000000001', true, null, 'telephone') $$,
  'validation par téléphone, nature de la pièce reprise du dépôt');
reset role;

select ok(public.acompte_possible('b0000000-0000-4000-8000-000000000001'), 'NINEA vérifié : acompte possible');
select is((select count(*)::int from public.pieces_verification
            where prestataire_id = 'b0000000-0000-4000-8000-000000000001' and type in ('identite_recto', 'identite_verso', 'selfie')),
  0, 'les pièces d’identité et le selfie sont effacés à la validation');
select is((select count(*)::int from public.pieces_verification
            where prestataire_id = 'b0000000-0000-4000-8000-000000000001' and type = 'realisation'),
  1, 'les réalisations restent');
select is((select count(*)::int from public.fichiers_a_effacer
            where chemin like 'b0000000-0000-4000-8000-000000000001/%'), 3, 'leurs fichiers attendent l’effacement du stockage');
select is((select identite_mode || '/' || identite_piece from public.verifications
            where prestataire_id = 'b0000000-0000-4000-8000-000000000001'), 'telephone/passeport', 'l’attestation reste dans le dossier');
select ok(exists (select 1 from public.journal_admin where action = 'entreprise.consulter'), 'la lecture du NINEA est journalisée');

-- Changer de numéro annule la vérification.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select public.declarer_entreprise('005999999', null);
reset role;
select ok(not public.acompte_possible('b0000000-0000-4000-8000-000000000001'), 'un nouveau NINEA est à revérifier');

-- Métier libre : « Autre métier » exige un nom, cherchable ; le changer retire le badge.
update public.prestataires
   set category_id = (select id from public.categories where slug = 'autre-mode-couture'), metier_libre = 'Designeur de chaussures'
 where id = 'b0000000-0000-4000-8000-000000000001';
select ok((select recherche_texte like '%designeur de chaussures%' from public.prestataires where id = 'b0000000-0000-4000-8000-000000000001'),
  'le métier libre est cherchable');
select throws_ok($$ update public.prestataires set metier_libre = null where id = 'b0000000-0000-4000-8000-000000000001' $$,
  'P0001', 'Nommez votre métier', 'Autre métier sans nom refusé');
select is((select metier from public.rechercher_prestataires(terme => 'chaussures') limit 1), 'Designeur de chaussures',
  'la recherche affiche le métier libre');

-- Le portable donné à l'inscription est gardé, en privé.
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000004', 'moussa@tests.sn', '{"nom_complet": "Moussa Test", "role": "client", "telephone": "+221 77 123 45 67"}');
select is((select telephone from public.profils_contact where profil_id = 'a0000000-0000-4000-8000-000000000004'), '+221771234567',
  'téléphone d’inscription enregistré');

select * from finish();
rollback;
