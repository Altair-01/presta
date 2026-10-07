-- Revue technique du 05/10/2026 : une pièce d'identité ne se lit, pour
-- l'équipe, qu'après une consultation inscrite au journal. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'modo@tests.sn', '{"nom_complet": "Modo Test", "role": "client"}');
insert into public.admin_membres (profil_id, role_cle) values ('a0000000-0000-4000-8000-000000000003', 'moderation');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
-- Pape a déposé le recto de sa pièce d'identité.
insert into storage.objects (bucket_id, name, owner, owner_id) values
  ('verifications', 'b0000000-0000-4000-8000-000000000001/identite_recto-1-test.jpg',
   'a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002');
insert into public.pieces_verification (id, prestataire_id, type, chemin) values
  ('d0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'identite_recto',
   'b0000000-0000-4000-8000-000000000001/identite_recto-1-test.jpg');

-- Awa a une demande chez Pape : ils sont contreparties l'un de l'autre.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement)
values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 10);

-- ── Pièces d'identité ──
-- (Le stockage signe une URL si la règle de lecture de storage.objects l'admet :
-- compter les lignes visibles, c'est savoir ce qui se signe et se liste.)
select is((select count(*)::int from storage.objects where bucket_id = 'verifications'), 0,
  'une cliente ne voit aucune pièce d’identité');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'verifications'), 1,
  'le prestataire voit sa propre pièce');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated", "aal": "aal2"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'verifications'), 0,
  'l’équipe ne lit ni ne liste une pièce sans consultation journalisée');
select is(public.admin_consulter_piece('d0000000-0000-4000-8000-000000000001'),
  'b0000000-0000-4000-8000-000000000001/identite_recto-1-test.jpg', 'la consultation rend le chemin de la pièce');
select is((select count(*)::int from storage.objects where bucket_id = 'verifications'), 1,
  'consultation journalisée : cette pièce se signe');
select ok(not public.piece_consultee('b0000000-0000-4000-8000-000000000001/identite_verso-2-test.jpg'),
  'une autre pièce, non consultée, reste fermée');
reset role;
select is(
  (select count(*)::int from public.journal_admin
    where acteur_id = 'a0000000-0000-4000-8000-000000000003' and action = 'document.consulter'
      and apres ->> 'chemin' = 'b0000000-0000-4000-8000-000000000001/identite_recto-1-test.jpg'),
  1, 'le journal nomme le membre de l’équipe et la pièce consultée');

select * from finish();
rollback;
