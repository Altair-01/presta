-- Référencement : adresses des fiches et du catalogue, lectures publiques.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000002', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "prestataire"}');

-- Le slug est posé par le serveur : celui que le client envoie est ignoré.
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at, slug) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
   (select id from public.categories where slug = 'photographe'), 'Studio Ténéré', 'dakar', true, now(), 'mon-choix');
select is((select slug from public.prestataires where id = 'b0000000-0000-4000-8000-000000000001'), 'studio-tenere-dakar',
  'slug tiré du nom et de la région, sans accent ; celui du client est ignoré');

-- Une région déjà dans le nom n'est pas répétée.
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where slug = 'plombier'), 'Plomberie de Thiès', 'thies', false, null);
select is((select slug from public.prestataires where id = 'b0000000-0000-4000-8000-000000000002'), 'plomberie-de-thies',
  'pas de région répétée');

-- Une mise à jour sans changement de nom ni de région garde l'adresse.
update public.prestataires set description = 'Portraits', slug = 'autre' where id = 'b0000000-0000-4000-8000-000000000001';
select is((select slug from public.prestataires where id = 'b0000000-0000-4000-8000-000000000001'), 'studio-tenere-dakar',
  'le slug ne se réécrit pas');

-- Un nouveau nom donne une nouvelle adresse ; l'ancienne reste à la fiche.
update public.prestataires set nom_entreprise = 'Studio Lumière' where id = 'b0000000-0000-4000-8000-000000000001';
select is((select slug from public.prestataires where id = 'b0000000-0000-4000-8000-000000000001'), 'studio-lumiere-dakar',
  'nouveau nom, nouvelle adresse');
select is((select count(*)::int from public.slugs_prestataires where prestataire_id = 'b0000000-0000-4000-8000-000000000001'), 2,
  'l’ancienne adresse est gardée');

-- Une autre fiche ne reprend jamais une adresse déjà servie.
update public.prestataires set nom_entreprise = 'Studio Ténéré', region = 'dakar' where id = 'b0000000-0000-4000-8000-000000000002';
select is((select slug from public.prestataires where id = 'b0000000-0000-4000-8000-000000000002'), 'studio-tenere-dakar-2',
  'une adresse servie ne passe pas à une autre fiche');

-- Lectures publiques : seulement ce qu'un visiteur voit déjà.
set local role anon;
select is((select prestataire_id from public.slugs_prestataires where slug = 'studio-tenere-dakar'),
  'b0000000-0000-4000-8000-000000000001'::uuid, 'un visiteur suit l’ancienne adresse d’une fiche publiée');
select is((select count(*)::int from public.slugs_prestataires where prestataire_id = 'b0000000-0000-4000-8000-000000000002'), 0,
  'l’adresse d’une fiche non publiée ne se lit pas');
select throws_ok($$ insert into public.slugs_prestataires values ('vol', 'b0000000-0000-4000-8000-000000000001') $$, '42501', null,
  'personne n’écrit dans le registre des adresses');
select ok(exists (select 1 from public.seo_fiches() where slug = 'studio-lumiere-dakar'), 'seo_fiches : la fiche publiée');
select ok(not exists (select 1 from public.seo_fiches() where slug like 'studio-tenere-dakar-2'), 'seo_fiches : pas la fiche non publiée');
select is((select slug from public.rechercher_prestataires(categorie => (select id from public.categories where slug = 'photographe'))
            where id = 'b0000000-0000-4000-8000-000000000001'), 'studio-lumiere-dakar', 'la recherche rend le slug');
select ok(exists (select 1 from public.rechercher_prestataires(categorie => (select id from public.categories where slug = 'photo-video'))
            where id = 'b0000000-0000-4000-8000-000000000001'), 'filtre par famille');
select ok(not exists (select 1 from public.rechercher_prestataires(categorie => (select id from public.categories where slug = 'plombier'))
            where id = 'b0000000-0000-4000-8000-000000000001'), 'filtre par métier');
reset role;

-- Le catalogue : adresse stable, et tirée du libellé pour un nouveau métier.
update public.categories set label = 'Photographe professionnel', slug = 'pro' where slug = 'photographe';
select ok(exists (select 1 from public.categories where slug = 'photographe' and label = 'Photographe professionnel'),
  'un libellé corrigé ne change pas l’adresse du métier');
insert into public.categories (key, label, parent_id) values ('test_seo', 'Écrivain public', (select id from public.categories where slug = 'cours-services-pros'));
select is((select slug from public.categories where key = 'test_seo'), 'ecrivain-public', 'nouveau métier : slug tiré du libellé');

select * from finish();
rollback;
