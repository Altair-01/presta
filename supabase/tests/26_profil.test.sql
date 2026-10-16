-- Module de profil : identité, photos, téléphone vérifié, préférence e-mail, mes données.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Diop", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Fall", "role": "client"}');

select is((select prenom || '|' || nom from public.profils where id = 'a0000000-0000-4000-8000-000000000001'), 'Awa|Diop',
  'prénom et nom tirés du nom donné à l’inscription');

-- Awa modifie son profil.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
update public.profils set prenom = 'Aïssatou', nom = 'Diop Ndiaye', nom_affichage = 'Awa', bio = 'Cliente fidèle', ville = 'Dakar', region = 'dakar'
 where id = 'a0000000-0000-4000-8000-000000000001';
select is((select nom_complet from public.profils where id = 'a0000000-0000-4000-8000-000000000001'), 'Aïssatou Diop Ndiaye',
  'le nom complet suit le prénom et le nom');
-- Version ancienne de l'appli : écrit nom_complet seul.
update public.profils set nom_complet = 'Awa Sarr' where id = 'a0000000-0000-4000-8000-000000000001';
select is((select prenom || '|' || nom from public.profils where id = 'a0000000-0000-4000-8000-000000000001'), 'Awa|Sarr',
  'un nom complet écrit seul redonne ses parties');
select throws_ok($$ update public.profils set bio = repeat('x', 501) where id = 'a0000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'biographie bornée en base');

-- Pas d'élévation ni d'écriture chez un autre.
update public.profils set nom_affichage = 'Pirate' where id = 'a0000000-0000-4000-8000-000000000002';
select is((select nom_affichage from public.profils where id = 'a0000000-0000-4000-8000-000000000002'), null,
  'aucune écriture sur le profil d’un autre');
select throws_ok($$ update public.profils set role = 'admin' where id = 'a0000000-0000-4000-8000-000000000001' $$,
  null, null, 'le rôle ne se change pas soi-même');

-- Photos : seulement un fichier de son propre dossier du bucket profils.
select throws_ok($$ update public.profils set avatar_url = 'https://exemple.com/pixel.png' where id = 'a0000000-0000-4000-8000-000000000001' $$,
  'P0001', 'Photo de profil invalide', 'une URL extérieure est refusée');
select throws_ok($$ update public.profils set banniere_url = 'http://127.0.0.1:54321/storage/v1/object/public/profils/a0000000-0000-4000-8000-000000000002/abcdefabcdefabcdef.jpg'
                    where id = 'a0000000-0000-4000-8000-000000000001' $$,
  'P0001', 'Bannière invalide', 'le dossier d’un autre est refusé');
select lives_ok($$ update public.profils set avatar_url = 'http://127.0.0.1:54321/storage/v1/object/public/profils/a0000000-0000-4000-8000-000000000001/abcdefabcdefabcdef.jpg'
                   where id = 'a0000000-0000-4000-8000-000000000001' $$,
  'sa propre photo est admise');

-- Stockage : dépôt dans son dossier sous un nom aléatoire, jamais ailleurs.
select lives_ok($$ insert into storage.objects (bucket_id, name, owner, owner_id)
                   values ('profils', 'a0000000-0000-4000-8000-000000000001/k3J9x_ZqP2mN8vB4.jpg', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001') $$,
  'dépôt dans son dossier');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner, owner_id)
                    values ('profils', 'a0000000-0000-4000-8000-000000000002/k3J9x_ZqP2mN8vB4.jpg', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'dépôt dans le dossier d’un autre refusé');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner, owner_id)
                    values ('profils', 'a0000000-0000-4000-8000-000000000001/avatar.jpg', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'un nom prévisible est refusé');

-- Téléphone : écrit par l'API, il n'est jamais vérifié.
insert into public.profils_contact (profil_id, telephone, telephone_verifie_le) values ('a0000000-0000-4000-8000-000000000001', '+221771112233', now());
select is((select telephone_verifie_le from public.profils_contact where profil_id = 'a0000000-0000-4000-8000-000000000001'), null,
  'la vérification ne se pose pas par l’API');

-- Préférence e-mail.
insert into public.preferences_notifications (profil_id, emails_reservations) values ('a0000000-0000-4000-8000-000000000001', false);

-- Mes données : une demande ouverte par type, visible de soi seul.
select isnt(public.demander_mes_donnees('export', 'Tout ce que vous avez'), null, 'demande d’export créée');
select is(public.demander_mes_donnees('export'), (select id from public.mes_demandes_donnees() where type = 'export'),
  'une seconde demande réutilise la première');
select throws_ok($$ select public.demander_mes_donnees('tout_effacer') $$, 'P0001', null, 'type inconnu refusé');
select is((select count(*)::int from public.mes_demandes_donnees()), 1, 'Awa voit sa demande');
reset role;

select ok(not public.email_souhaite('a0000000-0000-4000-8000-000000000001'), 'e-mails de réservation désactivés');
select ok(public.email_souhaite('a0000000-0000-4000-8000-000000000002'), 'par défaut, tout est reçu');

-- Confirmation du numéro par Supabase Auth : recopié, vérifié, la personne est prévenue.
update auth.users set phone = '221771234567', phone_confirmed_at = now() where id = 'a0000000-0000-4000-8000-000000000001';
select is((select telephone || '|' || (telephone_verifie_le is not null) from public.profils_contact
            where profil_id = 'a0000000-0000-4000-8000-000000000001'), '+221771234567|true',
  'numéro confirmé recopié et marqué vérifié');
select ok(exists (select 1 from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000001' and type = 'securite'),
  'notification de sécurité');

-- Anonymisation : prénom, nom vidés et nom complet « Compte supprimé » dans la même écriture (ANO-048).
select public.anonymiser_compte('a0000000-0000-4000-8000-000000000002');
select is((select coalesce(nom_complet, '∅') || '|' || coalesce(prenom, '∅') || '|' || coalesce(nom, '∅') from public.profils
            where id = 'a0000000-0000-4000-8000-000000000002'), 'Compte supprimé|∅|∅',
  'un compte anonymisé s’affiche « Compte supprimé », sans prénom ni nom');
-- Écriture conjointe par l'équipe : chacun garde ce qui a été écrit.
update public.profils set prenom = 'Awa', nom = 'Ba', nom_complet = 'Awa B.' where id = 'a0000000-0000-4000-8000-000000000001';
select is((select nom_complet from public.profils where id = 'a0000000-0000-4000-8000-000000000001'), 'Awa B.',
  'prénom, nom et nom complet écrits ensemble : rien n’est recalculé');

select * from finish();
rollback;
