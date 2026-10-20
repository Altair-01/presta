-- Numéro obligatoire et connexion par numéro (20261017100000) : format, unicité, inscription avec
-- un numéro déjà pris, numéro vérifié qui reprend sa place, adresse réservée à la clé de service.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('b0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Diop", "role": "client", "telephone": "+221771112233"}'),
  ('b0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Fall", "role": "client", "telephone": "+221771112233"}'),
  ('b0000000-0000-4000-8000-000000000003', 'modou@tests.sn', '{"nom_complet": "Modou Sy", "role": "prestataire"}');

select is((select telephone from public.profils_contact where profil_id = 'b0000000-0000-4000-8000-000000000001'), '+221771112233',
  'le numéro donné à l’inscription est gardé');
select is((select count(*)::int from public.profils_contact where profil_id = 'b0000000-0000-4000-8000-000000000002' and telephone is not null), 0,
  'un numéro déjà pris n’empêche pas l’inscription : il est ignoré');

-- Pape déclare son numéro depuis l'API.
select set_config('request.jwt.claims', '{"sub": "b0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok($$ insert into public.profils_contact (profil_id, telephone) values ('b0000000-0000-4000-8000-000000000002', '+221771112233') $$,
  '23505', null, 'un numéro appartient à un seul compte');
select throws_ok($$ insert into public.profils_contact (profil_id, telephone) values ('b0000000-0000-4000-8000-000000000002', '77 444 55 66') $$,
  '23514', null, 'le numéro est au format international');
select lives_ok($$ insert into public.profils_contact (profil_id, telephone) values ('b0000000-0000-4000-8000-000000000002', '+221774445566') $$,
  'un numéro libre et bien formé est accepté');
select is((select telephone_verifie_le from public.profils_contact where profil_id = 'b0000000-0000-4000-8000-000000000002'), null,
  'déclaré depuis l’API, il n’est pas vérifié');

-- L'adresse d'un compte ne se lit pas par son numéro depuis l'API publique.
select throws_ok($$ select public.email_par_telephone('+221771112233') $$, '42501', null,
  'email_par_telephone refusée à un utilisateur connecté');
reset role;
set local role anon;
select throws_ok($$ select public.email_par_telephone('+221771112233') $$, '42501', null,
  'email_par_telephone refusée à un visiteur');
reset role;

set local role service_role;
select is(public.email_par_telephone('+221771112233'), 'awa@tests.sn', 'la clé de service retrouve le compte par son numéro');
select is(public.email_par_telephone('+221700000000'), null, 'numéro inconnu : rien');
reset role;

-- Modou prouve par SMS le numéro qu'Awa avait déclaré : il le reprend.
update auth.users set phone = '221771112233', phone_confirmed_at = now() where id = 'b0000000-0000-4000-8000-000000000003';
select is(
  (select string_agg(profil_id::text || '=' || coalesce(telephone, '∅'), ',' order by profil_id) from public.profils_contact
    where profil_id in ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000003')),
  'b0000000-0000-4000-8000-000000000001=∅,b0000000-0000-4000-8000-000000000003=+221771112233',
  'un numéro vérifié par SMS est retiré de la déclaration non vérifiée d’un autre compte');

-- Traçabilité (20261020100000) : historique masqué et notifications.
select is((select source || ' ' || nouveau from public.historique_telephone where profil_id = 'b0000000-0000-4000-8000-000000000001'
            order by id limit 1), 'inscription +2217••••••33', 'l’inscription ouvre l’historique, numéro masqué');
select is((select source || ' ' || nouveau from public.historique_telephone where profil_id = 'b0000000-0000-4000-8000-000000000002'),
  'declaration +2217••••••66', 'une déclaration sans SMS est consignée');
select is((select titre from public.notifications where destinataire_id = 'b0000000-0000-4000-8000-000000000002' and type = 'securite'),
  'Numéro de téléphone enregistré', 'la personne est prévenue de la déclaration');
select is((select string_agg(source, ',' order by id) from public.historique_telephone where profil_id = 'b0000000-0000-4000-8000-000000000001'),
  'inscription,retrait', 'le retrait par une vérification ailleurs est consigné');
select is((select titre from public.notifications where destinataire_id = 'b0000000-0000-4000-8000-000000000001' and type = 'securite'),
  'Numéro de téléphone retiré', 'et le titulaire précédent en est prévenu');

select set_config('request.jwt.claims', '{"sub": "b0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.historique_telephone), 1, 'chacun ne lit que son propre historique');
reset role;

select * from finish();
rollback;
