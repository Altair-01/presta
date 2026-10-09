-- Coordonnées masquées tant qu'aucune réservation n'est confirmée (contre le
-- contournement), libres ensuite ; chaque masquage est noté pour la modération.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',   '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn',  '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000009', 'super@tests.sn', '{"nom_complet": "Super Test", "role": "client"}');
insert into public.admin_membres (profil_id, role_cle) values ('a0000000-0000-4000-8000-000000000009', 'super_admin');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
delete from public.coordonnees_masquees;

-- La demande d'Awa contient son numéro : il est masqué, dans la demande comme dans le fil.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement, message)
values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
        current_date + 10, 'Bonjour, appelez-moi au 77 123 45 67');
select is((select message from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'),
  'Bonjour, appelez-moi au [coordonnées masquées]', 'numéro masqué dans la demande');

-- Dans la conversation, avant confirmation.
insert into public.messages (conversation_id, auteur_id, contenu)
select conversation_id, 'a0000000-0000-4000-8000-000000000001', 'Mon WhatsApp : +221 77 765 43 21, mail awa@gmail.com'
  from public.reservations where id = 'c0000000-0000-4000-8000-000000000001';
select is((select contenu from public.messages where auteur_id = 'a0000000-0000-4000-8000-000000000001' and type = 'texte'),
  'Mon WhatsApp : [coordonnées masquées], mail [coordonnées masquées]', 'numéro et e-mail masqués avant confirmation');
insert into public.messages (conversation_id, auteur_id, contenu)
select conversation_id, 'a0000000-0000-4000-8000-000000000001', 'Budget 150 000 FCFA, le 12/10/2026 à 14h30'
  from public.reservations where id = 'c0000000-0000-4000-8000-000000000001';
select ok(exists (select 1 from public.messages where contenu = 'Budget 150 000 FCFA, le 12/10/2026 à 14h30'),
  'montants, dates et heures restent lisibles');

-- Réécrire un message ne fait pas revenir le numéro.
select throws_like($$ update public.messages set contenu = '77 765 43 21' where auteur_id = 'a0000000-0000-4000-8000-000000000001' $$,
  '%', 'un message déjà envoyé ne se réécrit pas') ;

-- Pape répond avec son Instagram : masqué aussi.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
insert into public.messages (conversation_id, auteur_id, contenu)
select conversation_id, 'a0000000-0000-4000-8000-000000000002', 'Écrivez-moi sur @atelier_pape ou wa.me/221771112233'
  from public.reservations where id = 'c0000000-0000-4000-8000-000000000001';
select is((select contenu from public.messages where auteur_id = 'a0000000-0000-4000-8000-000000000002' and type = 'texte'),
  'Écrivez-moi sur [coordonnées masquées] ou [coordonnées masquées]', 'compte et lien masqués');

-- Après confirmation, les coordonnées circulent.
update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000001';
select ok(public.coordonnees_autorisees((select conversation_id from public.reservations where id = 'c0000000-0000-4000-8000-000000000001')),
  'réservation confirmée : coordonnées autorisées');
insert into public.messages (conversation_id, auteur_id, contenu)
select conversation_id, 'a0000000-0000-4000-8000-000000000002', 'Mon numéro : 77 111 22 33'
  from public.reservations where id = 'c0000000-0000-4000-8000-000000000001';
select ok(exists (select 1 from public.messages where contenu = 'Mon numéro : 77 111 22 33'), 'après confirmation, le numéro passe');

-- Le journal des masquages : sans texte, illisible par l'API.
select throws_ok($$ select * from public.coordonnees_masquees $$, '42501', null, 'le journal ne se lit pas par l’API');
select throws_ok($$ select public.noter_masquage(auth.uid(), null, 'message') $$, '42501', null, 'personne n’y écrit directement');
reset role;
select is((select count(*)::int from public.coordonnees_masquees where auteur_id = 'a0000000-0000-4000-8000-000000000001'), 2,
  'deux masquages notés pour Awa (demande et message)');
select is((select count(*)::int from public.coordonnees_masquees where auteur_id = 'a0000000-0000-4000-8000-000000000002'), 1,
  'un pour Pape');

-- La modération voit qui tente le plus ; un utilisateur, non.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.admin_coordonnees_masquees(30) $$, '42501', null, 'un utilisateur ne voit pas les tentatives');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000009", "role": "authenticated", "aal": "aal2"}', true);
select is((public.admin_coordonnees_masquees(30) -> 'personnes' -> 0 ->> 'nom'), 'Awa Test', 'la modération voit Awa en tête');
reset role;

select * from finish();
rollback;
