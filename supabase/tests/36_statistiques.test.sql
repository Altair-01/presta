-- Lot P1-5 : statistiques du prestataire, sur ses seules données, avec les définitions annoncées.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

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

-- Quatre demandes chez Pape : deux confirmées par lui, une refusée, une annulée par le client.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 3),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 4);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
insert into public.reservations (id, prestataire_id, client_id, date_evenement) values
  ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 5),
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 6);
update public.reservations set statut = 'annulee' where id = 'c0000000-0000-4000-8000-000000000004';
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
update public.reservations set statut = 'confirmee' where id in ('c0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002');
update public.reservations set statut = 'refusee' where id = 'c0000000-0000-4000-8000-000000000003';
reset role;

-- Les deux confirmées d'Awa : terminées, l'une au prix convenu de 30 000 ; un avis de 4.
update public.reservations set statut = 'terminee', prix_convenu_fcfa = case when id = 'c0000000-0000-4000-8000-000000000001' then 30000 end
 where id in ('c0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002');
insert into public.avis (reservation_id, prestataire_id, client_id, note, commentaire)
values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 4, 'Bien');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
create temporary table s (j jsonb) on commit drop;
grant all on s to authenticated;
insert into s select public.mes_statistiques(current_date - 30, current_date + 30);

select is((select (j ->> 'demandes_recues')::int from s), 4, 'demandes reçues dans la période');
select is((select (j ->> 'confirmees')::int from s), 2, 'confirmées (ou terminées)');
select is((select (j ->> 'refusees')::int from s), 1, 'refusées');
select is((select (j ->> 'taux_acceptation')::int from s), 67, 'taux : 2 ÷ (2 + 1), l''annulation par le client n''y entre pas');
select is((select (j ->> 'reponses_mesurees')::int from s), 3, 'délai mesuré sur les trois réponses du prestataire');
select ok((select (j ->> 'delai_reponse_minutes') is not null from s), 'un délai médian est rendu');
select is((select (j ->> 'terminees')::int from s), 2, 'prestations terminées');
select is((select (j ->> 'clients_recurrents')::int from s), 1, 'Awa, deux prestations terminées : cliente récurrente');
select is((select (j ->> 'avis')::int || '/' || (j ->> 'note_moyenne') from s), '1/4.0', 'avis et note moyenne');
select is((select (j ->> 'montant_convenu_fcfa')::int || '/' || (j ->> 'sans_prix_convenu') from s), '30000/1',
  'montant convenu, et une prestation sans prix convenu');

-- Un autre prestataire ne voit rien de Pape ; un client n'a pas de statistiques ; période bornée.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000004", "role": "authenticated"}', true);
select is((public.mes_statistiques(current_date - 30, current_date + 30) ->> 'demandes_recues')::int, 0, 'un autre prestataire : rien');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(public.mes_statistiques(current_date - 30, current_date), null, 'un client : null');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok($$ select public.mes_statistiques(current_date - 1000, current_date) $$, 'P0001', 'Période invalide', 'période de deux ans au plus');

select * from finish();
rollback;
