-- Lot P1-2 : « Mon activité » rend les vraies données du seul prestataire connecté, sans adresse ni
-- contact, et rien à un client. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000004', 'fatou@tests.sn', '{"nom_complet": "Fatou Test", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now()),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000004',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Fatou', 'dakar', true, now());

-- Six réservations chez Pape (écrites par le serveur, statuts posés directement).
insert into public.reservations (id, prestataire_id, client_id, date_evenement, statut, lieu) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 4, 'en_attente', '12 rue des Tests'),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 5, 'en_attente', null),
  ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date, 'confirmee', null),
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 3, 'confirmee', null),
  ('c0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 6, 'en_attente', null),
  ('c0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 8, 'confirmee', null);
-- La 5 recule à hier (demande dépassée), la 6 aussi (prestation passée, à déclarer).
set local session_replication_role = replica;
update public.reservations set date_evenement = current_date - 1
 where id in ('c0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000006');
set local session_replication_role = origin;
-- La 2 a un devis envoyé.
insert into public.propositions (reservation_id, lignes, total_fcfa, valable_jusqu_au)
values ('c0000000-0000-4000-8000-000000000002', '[{"libelle": "Prestation", "montant_fcfa": 40000}]', 40000, now() + interval '5 days');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
create temporary table a (j jsonb) on commit drop;
insert into a select public.mon_activite();

select is((select (j -> 'a_repondre' ->> 'nombre')::int from a), 1, 'à répondre : la demande à venir, ni la chiffrée ni la dépassée');
select is((select j -> 'a_repondre' -> 'elements' -> 0 ->> 'id' from a), 'c0000000-0000-4000-8000-000000000001', 'c''est la bonne');
select is((select j -> 'a_repondre' -> 'elements' -> 0 ->> 'client' from a), 'Awa Test', 'le client est nommé');
select is((select (j -> 'devis' ->> 'nombre')::int from a), 1, 'devis envoyés : un');
select is((select (j -> 'devis' -> 'elements' -> 0 ->> 'total_fcfa')::int from a), 40000, 'avec son montant');
select is((select (j -> 'aujourdhui' ->> 'nombre')::int from a), 1, 'aujourd''hui : la confirmée du jour');
select is((select (j -> 'a_venir' ->> 'nombre')::int from a), 1, 'prochains rendez-vous : la confirmée dans 3 jours');
select is((select (j -> 'clotures' ->> 'nombre')::int from a), 2, 'clôtures : la passée et celle du jour, à déclarer');
select ok((select j::text not like '%12 rue des Tests%' from a), 'aucune adresse dans le tableau de bord');

-- Fatou ne voit rien de Pape ; un client n'a pas de tableau de bord.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000004", "role": "authenticated"}', true);
select is((public.mon_activite() -> 'a_repondre' ->> 'nombre')::int, 0, 'un autre prestataire ne voit rien');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(public.mon_activite(), null, 'un client : null');

select * from finish();
rollback;
