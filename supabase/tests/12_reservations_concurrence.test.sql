-- Réservations : verrou par prestataire, pas de réservation ni d'avis sur sa
-- propre fiche (ANO-016 à ANO-018). La concurrence elle-même est éprouvée par
-- les tests de bout en bout (FRAUD-001, FRAUD-002). Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());

select ok(
  (select pg_get_functiondef('public.reservations_verifier_creneau()'::regprocedure) like '%pg_advisory_xact_lock%'),
  'le contrôle du créneau prend le verrou du prestataire'
);
select ok(
  (select pg_get_functiondef('public.reservations_limiter_demandes()'::regprocedure) like '%pg_advisory_xact_lock%'),
  'la limite de demandes aussi'
);

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ insert into public.reservations (prestataire_id, client_id, date_evenement)
     values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 20) $$,
  'P0001', 'Vous ne pouvez pas réserver votre propre fiche',
  'un prestataire ne réserve pas sa propre fiche'
);
reset role;

-- Une réservation de sa propre fiche déjà en base : pas d'avis pour autant.
alter table public.reservations disable trigger reservations_pas_sa_fiche;
insert into public.reservations (id, prestataire_id, client_id, date_evenement, statut)
values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 21, 'en_attente');
alter table public.reservations enable trigger reservations_pas_sa_fiche;
update public.reservations set statut = 'terminee' where id = 'c0000000-0000-4000-8000-000000000001';
select throws_ok(
  $$ insert into public.avis (reservation_id, prestataire_id, client_id, note)
     values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 5) $$,
  'P0001', 'Pas d''avis sur sa propre fiche',
  'ni d’avis sur sa propre fiche'
);

select * from finish();
rollback;
