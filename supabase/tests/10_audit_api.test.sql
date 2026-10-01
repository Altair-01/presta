-- Audit, phase 4 : compartiment public, signalements uniques, droits des
-- visiteurs. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000002', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
insert into storage.objects (bucket_id, name, owner) values
  ('fiches', 'a0000000-0000-4000-8000-000000000001/photo-non-publiee.jpg', 'a0000000-0000-4000-8000-000000000001');

set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'fiches'), 0, 'un visiteur ne liste pas le compartiment public');
select throws_ok($$ select 1 from public.reservations limit 1 $$, '42501', null, 'un visiteur n’a aucun droit sur les réservations');
select throws_ok($$ select 1 from public.profils limit 1 $$, '42501', null, 'ni sur les profils');
select lives_ok($$ select 1 from public.avis_publics limit 1 $$, 'les avis publics restent lisibles');
reset role;

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'fiches'), 1, 'le propriétaire voit son dossier');
reset role;

-- Awa signale deux fois la même fiche : un seul signalement ouvert.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select is(
  public.signaler('prestataire', 'b0000000-0000-4000-8000-000000000001', 'spam', 'Premier'),
  public.signaler('prestataire', 'b0000000-0000-4000-8000-000000000001', 'spam', 'Second'),
  'le second signalement reprend le premier'
);
reset role;
select throws_ok(
  $$ insert into public.signalements (auteur_id, cible_type, cible_id, cible_profil_id, motif)
     values ('a0000000-0000-4000-8000-000000000002', 'prestataire', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'spam') $$,
  '23505', null,
  'la base refuse un doublon ouvert, même hors de signaler()'
);

select * from finish();
rollback;
