-- Paramètres : seul le Super Admin les modifie ; l'Admin les lit (07/10/2026).
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'super@tests.sn', '{"nom_complet": "Super Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'admin@tests.sn', '{"nom_complet": "Admin Test", "role": "client"}');
insert into public.admin_membres (profil_id, role_cle) values
  ('a0000000-0000-4000-8000-000000000001', 'super_admin'),
  ('a0000000-0000-4000-8000-000000000002', 'admin');
create temp table avant as select valeur from public.parametres where cle = 'reservation.delai_reponse_heures';

select is((select array_agg(role_cle order by role_cle) from public.admin_role_permissions where permission_cle = 'settings.write'),
  array['super_admin'], 'seul le rôle Super Admin porte settings.write');
select throws_ok($$ insert into public.admin_role_permissions (role_cle, permission_cle) values ('admin', 'settings.write') $$,
  '23514', null, 'la base refuse de rendre settings.write à un autre rôle');

-- L'Admin lit les paramètres, ne les modifie pas.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select ok(jsonb_array_length(public.admin_parametres()) > 0, 'l’Admin lit les paramètres');
select throws_ok($$ select public.admin_modifier_parametre('reservation.delai_reponse_heures', 24, 'Essai par un Admin') $$,
  '42501', null, 'l’Admin ne modifie pas un paramètre');
reset role;
select is((select valeur from public.parametres where cle = 'reservation.delai_reponse_heures'), (select valeur from avant),
  'le paramètre n’a pas bougé');

-- Le Super Admin les modifie.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select lives_ok($$ select public.admin_modifier_parametre('reservation.delai_reponse_heures', 24, 'Essai par le Super Admin') $$,
  'le Super Admin modifie un paramètre');
reset role;
select is((select valeur from public.parametres where cle = 'reservation.delai_reponse_heures'), '24'::jsonb,
  'la nouvelle valeur est enregistrée');

select * from finish();
rollback;
