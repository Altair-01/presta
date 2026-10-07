-- Revue technique du 05/10/2026 : le motif d'une suspension reste hors de
-- portée des contreparties ; l'équipe le lit par l'administration, il s'efface
-- à la réactivation. Transaction annulée.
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

reset role;

-- ── Motif de suspension ──
-- L'équipe suspend Pape avec un motif (écriture côté serveur, comme
-- admin_changer_statut_compte).
update public.profils set statut_compte = 'suspendu', statut_motif = 'Motif interne de test', statut_depuis = now()
where id = 'a0000000-0000-4000-8000-000000000002';
select is((select statut_motif from public.profils where id = 'a0000000-0000-4000-8000-000000000002'), null,
  'le motif ne reste pas dans profils');
select is((select motif from public.profils_moderation where profil_id = 'a0000000-0000-4000-8000-000000000002'),
  'Motif interne de test', 'il est rangé à part');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select is((select statut_motif from public.profils where id = 'a0000000-0000-4000-8000-000000000002'), null,
  'la cliente, contrepartie de Pape, ne lit pas son motif');
select throws_ok($$ select motif from public.profils_moderation $$, '42501', null,
  'la table des motifs est fermée aux utilisateurs');
select throws_ok($$ update public.profils set statut_motif = 'Écrit par moi' where id = 'a0000000-0000-4000-8000-000000000001' $$,
  '42501', 'Statut du compte réservé à l''équipe', 'personne n’écrit son propre motif');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated", "aal": "aal2"}', true);
select is(public.admin_utilisateur('a0000000-0000-4000-8000-000000000002') ->> 'statut_motif', 'Motif interne de test',
  'l’équipe lit le motif par l’administration');
reset role;

-- Réactivation : le motif s'efface avec la sanction.
update public.profils set statut_compte = 'actif', statut_motif = null, statut_depuis = now()
where id = 'a0000000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.profils_moderation where profil_id = 'a0000000-0000-4000-8000-000000000002'), 0,
  'compte réactivé : plus de motif');

select * from finish();
rollback;
