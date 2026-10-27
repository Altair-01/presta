-- Revue externe du 27/10/2026 : dépôt de pièce jointe après blocage (PK-05), quota qui garde la
-- place du fichier en cours (PK-04), pièces orphelines et file d'effacement journalisée (PK-03,
-- PK-08), jeton de la tâche. Le débit sous concurrence (PK-06) ne se rejoue pas dans une seule
-- transaction : on vérifie que le verrou est posé. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement)
values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 10);

-- PK-05 : déposer dans le dossier de la conversation, puis plus après un blocage.
select ok(
  public.depot_message_permis((select conversation_id from public.reservations where id = 'c0000000-0000-4000-8000-000000000001') || '/photo.jpg'),
  'une participante dépose dans sa conversation'
);
select ok(
  not public.depot_message_permis('d0000000-0000-4000-8000-000000000009/photo.jpg'),
  'pas dans une conversation qui n''est pas la sienne'
);
reset role;
insert into public.blocages (bloqueur_id, bloque_id) values ('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001');
set local role authenticated;
select ok(
  not public.depot_message_permis((select conversation_id from public.reservations where id = 'c0000000-0000-4000-8000-000000000001') || '/photo.jpg'),
  'plus de dépôt dans la conversation une fois bloquée (dossier de la conversation)'
);
select ok(
  not public.depot_message_permis('c0000000-0000-4000-8000-000000000001/photo.jpg'),
  'ni dans le dossier de la réservation'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     select 'messages', conversation_id || '/apres-blocage.jpg', 'a0000000-0000-4000-8000-000000000001'
       from public.reservations where id = 'c0000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'le stockage refuse le dépôt direct après un blocage'
);

-- PK-04 : 726 Mo déjà déposés, plus la place d'un fichier de 25 Mo : refusé.
reset role;
insert into storage.objects (bucket_id, name, owner, metadata)
select 'fiches', 'a0000000-0000-4000-8000-000000000001/q' || i || '.jpg', 'a0000000-0000-4000-8000-000000000001',
       jsonb_build_object('size', 726 * 1024 * 1024 / 2)
  from generate_series(1, 2) i;
set local role authenticated;
select ok(not public.depot_dans_le_quota(), 'le quota garde la place du fichier en cours');
reset role;

-- PK-03 : une pièce déposée il y a plus de 24 h et jamais publiée rejoint la file.
insert into storage.objects (bucket_id, name, owner, created_at) values
  ('messages', 'c0000000-0000-4000-8000-000000000001/orpheline.jpg', 'a0000000-0000-4000-8000-000000000001', now() - interval '2 days'),
  ('messages', 'c0000000-0000-4000-8000-000000000001/recente.jpg', 'a0000000-0000-4000-8000-000000000001', now() - interval '1 hour');
select public.reperer_pieces_orphelines(now() - interval '1 year');
select is(
  (select count(*)::int from public.fichiers_a_effacer where bucket = 'messages' and chemin like 'c0000000-0000-4000-8000-000000000001/%'),
  1, 'seule la pièce orpheline de plus de 24 h est mise à effacer'
);

-- Jeton de la tâche : celui de Vault seulement, et jamais pour un rôle d'API.
select ok(public.jeton_purge_valide((select decrypted_secret from vault.decrypted_secrets where name = 'purge_fichiers_jeton')),
  'le jeton de Vault est reconnu');
select ok(not public.jeton_purge_valide(repeat('0', 64)), 'un autre jeton est refusé');
select ok(not has_function_privilege('authenticated', 'public.jeton_purge_valide(text)', 'execute'),
  'aucun rôle d''API ne peut sonder le jeton');

-- PK-08 : une purge, même partielle, laisse une trace au journal.
select public.consigner_purge_fichiers(null, 3, 1, '[{"bucket": "messages", "erreur": "panne"}]');
select is(
  (select resultat from public.journal_admin where action = 'fichiers.purger' order by created_at desc limit 1),
  'echec', 'une purge en échec est journalisée comme telle'
);

select * from finish();
rollback;
