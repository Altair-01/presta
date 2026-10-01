-- Profils et fiches : ce qu'un utilisateur ne peut pas se donner à lui-même.
-- Scénarios tirés de l'audit du 23/09/2026 (M2, M3, M4, L7) et des règles de
-- l'espace d'administration. Transaction annulée : rien ne reste en base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- ─── Données de test ──────────────────────────────────────────────────────
-- Awa (cliente), Pape (prestataire vérifié), Ibou (tiers), Nafi (prestataire
-- pas encore vérifiée).
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client", "conditions": "0.2"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000004', 'nafi@tests.sn', '{"nom_complet": "Nafi Test", "role": "prestataire"}');
insert into public.profils_contact (profil_id, telephone) values ('a0000000-0000-4000-8000-000000000001', '+221 77 000 00 01');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now()),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000004',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Nafi', 'dakar', false, null);

-- ─── Profils ──────────────────────────────────────────────────────────────
select is(
  (select conditions_version from public.profils where id = 'a0000000-0000-4000-8000-000000000001'),
  '0.2',
  'la version des conditions acceptée à l''inscription est gardée'
);

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$ update public.profils set role = 'prestataire' where id = 'a0000000-0000-4000-8000-000000000001' $$,
  null,
  'un utilisateur ne change pas son propre rôle'
);
select throws_ok(
  $$ update public.profils set statut_compte = 'actif', statut_motif = 'moi' where id = 'a0000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'un utilisateur ne touche pas au statut de son compte'
);
select throws_ok(
  $$ update public.profils set conditions_version = '9.9' where id = 'a0000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'un utilisateur ne réécrit pas la version des conditions acceptée'
);
select lives_ok(
  $$ update public.profils set nom_complet = 'Awa Diop' where id = 'a0000000-0000-4000-8000-000000000001' $$,
  'un utilisateur change son nom'
);
select is_empty(
  $$ select id from public.profils where id = 'a0000000-0000-4000-8000-000000000003' $$,
  'un utilisateur ne lit pas le profil d''un inconnu'
);

-- Ibou n'a aucun lien avec Awa : ni profil, ni téléphone.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is_empty(
  $$ select telephone from public.profils_contact where profil_id = 'a0000000-0000-4000-8000-000000000001' $$,
  'le téléphone d''un utilisateur reste privé'
);
select throws_ok(
  $$ insert into public.profils (id, role, nom_complet) values ('a0000000-0000-4000-8000-000000000009', 'client', 'Faux') $$,
  null,
  'on ne crée pas de profil pour quelqu''un d''autre'
);

-- ─── Fiches ───────────────────────────────────────────────────────────────
-- Nafi, prestataire non vérifiée.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000004", "role": "authenticated"}', true);
select throws_ok(
  $$ update public.prestataires set verifie = true, verifie_at = now() where id = 'b0000000-0000-4000-8000-000000000002' $$,
  null,
  'un prestataire ne s''attribue pas le badge vérifié'
);
select throws_ok(
  $$ update public.prestataires
        set photos = array['https://autreprojet.supabase.co/storage/v1/object/public/fiches/a0000000-0000-4000-8000-000000000004/x.jpg']
      where id = 'b0000000-0000-4000-8000-000000000002' $$,
  '23514', null,
  'une photo hébergée ailleurs que dans notre stockage est refusée'
);
select throws_ok(
  $$ update public.prestataires
        set photos = array['http://127.0.0.1:54321/storage/v1/object/public/fiches/a0000000-0000-4000-8000-000000000002/x.jpg']
      where id = 'b0000000-0000-4000-8000-000000000002' $$,
  '23514', null,
  'une photo du dossier d''un autre prestataire est refusée'
);
select lives_ok(
  $$ update public.prestataires
        set photos = array['http://127.0.0.1:54321/storage/v1/object/public/fiches/a0000000-0000-4000-8000-000000000004/x.jpg']
      where id = 'b0000000-0000-4000-8000-000000000002' $$,
  'une photo de son propre dossier est acceptée'
);

-- Pape, prestataire vérifié, change de nom : le badge retombe.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
update public.prestataires set nom_entreprise = 'Tout autre chose' where id = 'b0000000-0000-4000-8000-000000000001';
select is(
  (select verifie from public.prestataires where id = 'b0000000-0000-4000-8000-000000000001'),
  false,
  'le badge vérifié retombe quand le nom de la fiche change'
);

-- Un visiteur anonyme ne voit que les fiches vérifiées.
reset role;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select is_empty(
  $$ select id from public.prestataires where id in ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002') $$,
  'un visiteur ne voit pas une fiche non vérifiée'
);
select throws_ok(
  $$ insert into public.favoris (profil_id, prestataire_id) values ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'un visiteur n''écrit rien'
);
-- Depuis l'audit (ANO-008), un visiteur n'a même plus le droit de lire la table.
select throws_ok(
  $$ select id from public.profils $$,
  '42501', null,
  'un visiteur ne lit aucun profil'
);

reset role;
select * from finish();
rollback;
