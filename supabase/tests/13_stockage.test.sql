-- Stockage : retrait d'une pièce non publiée par son auteur, plafond de dépôts
-- par compte, noms bornés (ANO-019, ANO-020). Les dépôts réels sont éprouvés
-- par les tests de bout en bout (UPL-001 à UPL-010). Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn', '{"nom_complet": "Awa Test", "role": "client"}');

select policies_are('storage', 'objects', array[
  'depot_borne', 'fiches_ecriture_proprietaire', 'fiches_lecture_proprietaire', 'fiches_remplacement_proprietaire',
  'fiches_suppression_proprietaire', 'litiges_depot', 'litiges_lecture', 'litiges_retrait_non_publiee',
  'messages_media_envoi_participants', 'messages_media_lecture_participants', 'messages_media_retrait_non_publiee',
  'profils_depot_proprietaire', 'profils_lecture_proprietaire', 'profils_retrait_proprietaire',
  'session_ouverte', 'verifications_depot', 'verifications_lecture', 'verifications_retrait'
], 'règles du stockage attendues, et seulement elles');
select ok(
  (select permissive = 'RESTRICTIVE' and cmd = 'INSERT' and with_check like '%length(name) <= 300%' and with_check like '%depot_dans_le_quota()%'
     from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'depot_borne'),
  'le plafond et la longueur des noms s’imposent à tout dépôt'
);

-- Une pièce est « publiée » dès qu'un message la cite.
select ok(not public.piece_publiee('messages', 'conv/inconnue.jpg'), 'pièce sans message : non publiée');
select ok(public.piece_publiee('verifications', 'n/importe.pdf'), 'autres stockages : jamais retirables par cette règle');

-- Plafond : 300 fichiers ou 750 Mo sur 24 heures.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select ok(public.depot_dans_le_quota(), 'compte neuf : dans le plafond');
reset role;

insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
select 'messages', 'quota/' || i || '.jpg', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', '{"size": 1000}'
from generate_series(1, 300) i;
set local role authenticated;
select ok(not public.depot_dans_le_quota(), '300 fichiers dans la journée : plafond atteint');
reset role;

update storage.objects set created_at = now() - interval '25 hours' where name like 'quota/%';
set local role authenticated;
select ok(public.depot_dans_le_quota(), 'le lendemain : de nouveau possible');
reset role;

insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
values ('messages', 'quota/lourd.mp4', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', '{"size": 786432000}');
set local role authenticated;
select ok(not public.depot_dans_le_quota(), '750 Mo dans la journée : plafond atteint');
reset role;

select * from finish();
rollback;
