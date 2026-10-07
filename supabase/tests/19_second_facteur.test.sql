-- Second facteur de l'équipe (ANO-010) : sans session aal2, aucune permission
-- d'équipe. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'super@tests.sn', '{"nom_complet": "Super Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'modo@tests.sn',  '{"nom_complet": "Modo Test", "role": "client"}');
insert into public.admin_membres (profil_id, role_cle) values
  ('a0000000-0000-4000-8000-000000000001', 'super_admin'),
  ('a0000000-0000-4000-8000-000000000002', 'moderation');

-- Session sans second facteur (aal1).
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated", "aal": "aal1"}', true);
set local role authenticated;
select is(public.a_la_permission('users.read'), false, 'aal1 : aucune permission d’équipe');
select is(public.is_admin(), false, 'aal1 : pas reconnu comme membre de l’équipe');
select throws_ok($$ select public.admin_utilisateurs() $$, '42501', null, 'aal1 : les fonctions admin_* refusent');
select is(public.admin_moi() ->> 'second_facteur', 'a_configurer', 'sans facteur : à configurer');
select is(public.admin_moi() -> 'permissions', '[]'::jsonb, 'aal1 : aucune permission annoncée');
reset role;

-- Un facteur TOTP vérifié, session encore aal1 : à vérifier.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values (gen_random_uuid(), 'a0000000-0000-4000-8000-000000000002', 'Test', 'totp', 'verified', now(), now(), 'JBSWY3DPEHPK3PXP');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated", "aal": "aal1"}', true);
set local role authenticated;
select is(public.admin_moi() ->> 'second_facteur', 'a_verifier', 'facteur configuré, session aal1 : à vérifier');
reset role;

-- Session validée (aal2) : les permissions du rôle, et elles seules.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select is(public.admin_moi() ->> 'second_facteur', 'valide', 'aal2 : validé');
select is(public.a_la_permission('users.read'), true, 'aal2 : la permission du rôle');
select is(public.a_la_permission('admins.manage'), false, 'aal2 : pas une permission hors du rôle');
select is(public.is_admin(), true, 'aal2 : membre de l’équipe');
select throws_ok($$ select public.admin_retirer_facteur('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Essai direct') $$,
  '42501', null, 'retirer un facteur : réservé à la clé de service');
reset role;

-- Retirer le facteur d'un membre (fonction admin-actions, clé de service).
select is(public.admin_retirer_facteur('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Téléphone perdu') ->> 'erreur',
  'permission_refusee', 'Modération ne retire pas un facteur');
select is(public.admin_retirer_facteur('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'abc') ->> 'erreur',
  'raison_requise', 'une raison est exigée');
select is(public.admin_retirer_facteur('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'Téléphone perdu') ->> 'resultat',
  'ok', 'le Super Admin retire le facteur d’un membre (journalisé)');

select * from finish();
rollback;
