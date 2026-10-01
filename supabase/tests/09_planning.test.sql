-- Planning du prestataire : remplacé d'un bloc, jamais à moitié (ANO-003).
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000002', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
insert into public.disponibilites_hebdo (prestataire_id, jour_semaine, heure_debut, heure_fin)
select 'b0000000-0000-4000-8000-000000000001', j, '08:00', '20:00' from generate_series(1, 7) j;

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.enregistrer_semaine('[{"jour_semaine": 1, "heure_debut": "09:00", "heure_fin": "17:00"}, {"jour_semaine": 2, "heure_debut": "09:00", "heure_fin": "17:00"}]', 3) $$,
  'le prestataire remplace son planning'
);
select is((select count(*)::int from public.disponibilites_hebdo where prestataire_id = 'b0000000-0000-4000-8000-000000000001'), 2, 'le nouveau planning remplace l’ancien');
select is((select capacite::int from public.prestataires where id = 'b0000000-0000-4000-8000-000000000001'), 3, 'la capacité suit');

select throws_ok(
  $$ select public.enregistrer_semaine('[{"jour_semaine": 3, "heure_debut": "09:00", "heure_fin": "17:00"}, {"jour_semaine": 4, "heure_debut": "18:00", "heure_fin": "08:00"}]') $$,
  '23514', null,
  'une plage incohérente fait échouer tout l’enregistrement'
);
select is((select count(*)::int from public.disponibilites_hebdo where prestataire_id = 'b0000000-0000-4000-8000-000000000001'), 2, 'et le planning précédent reste intact');

select lives_ok($$ select public.definir_exception(current_date + 3, false) $$, 'un jour fermé');
reset role;

-- Une cliente n'a pas de fiche : rien à enregistrer, rien à effacer.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok($$ select public.enregistrer_semaine('[]') $$, 'PT404', null, 'sans fiche, refusé');
reset role;

set local role anon;
select throws_ok($$ select public.enregistrer_semaine('[]') $$, '42501', null, 'un visiteur ne peut pas l’appeler');
reset role;

select * from finish();
rollback;
