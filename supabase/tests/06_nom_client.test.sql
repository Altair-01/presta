-- Le client est nommé dans les notifications : son nom, sinon « Client #XXXX »
-- (début de son identifiant), comme dans les listes des applications.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',     '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn',    '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('d4c30000-0000-4000-8000-000000000003', 'sansnom@tests.sn', '{"role": "client"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());

select is(public.nom_client('a0000000-0000-4000-8000-000000000001'), 'Awa Test', 'un client nommé : son nom');
select is(public.nom_client('d4c30000-0000-4000-8000-000000000003'), 'Client #D4C3',
          'un client sans nom : « Client » et le début de son identifiant');

-- Un client sans nom fait une demande : le prestataire sait de qui elle vient.
select set_config('request.jwt.claims', '{"sub": "d4c30000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement)
values ('c0000000-0000-4000-8000-000000000009', 'b0000000-0000-4000-8000-000000000001',
        'd4c30000-0000-4000-8000-000000000003', current_date + 10);
select throws_ok($$ select public.nom_client('a0000000-0000-4000-8000-000000000001') $$, '42501', null,
                 'les applications n''appellent pas cette fonction (elles ont nomClient)');
reset role;
select matches(
  (select corps from public.notifications where reservation_id = 'c0000000-0000-4000-8000-000000000009' and type = 'nouvelle_demande'),
  '^Client #D4C3 · ',
  'la notification de demande nomme le client'
);

-- Il retire sa demande : la notification d'annulation le nomme aussi.
select set_config('request.jwt.claims', '{"sub": "d4c30000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
set local role authenticated;
update public.reservations set statut = 'annulee' where id = 'c0000000-0000-4000-8000-000000000009';
reset role;
select matches(
  (select corps from public.notifications where reservation_id = 'c0000000-0000-4000-8000-000000000009' and type = 'reservation_annulee'),
  '^Client #D4C3 a annulé sa demande',
  'la notification d''annulation nomme le client'
);

select * from finish();
rollback;
