-- Bloquer une personne : plus d'échange dans un sens comme dans l'autre, le
-- blocage reste privé, et se lève. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());

-- Awa et Ibou ont chacun une demande, donc une conversation, avec Pape.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement)
values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 10);
insert into public.reservations (id, prestataire_id, client_id, date_evenement)
values ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 15);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
insert into public.reservations (id, prestataire_id, client_id, date_evenement)
values ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 12);

-- Pape bloque Awa.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select lives_ok(
  $$ insert into public.blocages (bloqueur_id, bloque_id) values ('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001') $$,
  'un prestataire bloque une cliente'
);
select is(
  (select nom from public.mes_blocages()),
  'Awa Test',
  'il la retrouve dans ses blocages, sous son nom'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, auteur_id, contenu)
     select conversation_id, 'a0000000-0000-4000-8000-000000000002', 'Bonjour' from public.reservations where id = 'c0000000-0000-4000-8000-000000000001' $$,
  'P0001', 'Vous ne pouvez plus écrire dans cette conversation',
  'lui-même ne peut plus lui écrire'
);
select throws_ok(
  $$ select public.proposer_devis('c0000000-0000-4000-8000-000000000001', '[{"libelle": "Prestation", "montant_fcfa": 50000}]') $$,
  'P0001', 'Vous ne pouvez plus écrire dans cette conversation',
  'ni lui envoyer un devis'
);
select lives_ok(
  $$ update public.reservations set statut = 'refusee' where id = 'c0000000-0000-4000-8000-000000000004' $$,
  'il peut encore refuser une demande en cours : bloquer n''empêche pas de clore'
);
select is(
  (select statut::text from public.reservations where id = 'c0000000-0000-4000-8000-000000000004'),
  'refusee',
  'la demande est bien refusée'
);

-- Awa, bloquée.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select throws_ok(
  $$ insert into public.messages (conversation_id, auteur_id, contenu)
     select conversation_id, 'a0000000-0000-4000-8000-000000000001', 'Bonjour ?' from public.reservations where id = 'c0000000-0000-4000-8000-000000000001' $$,
  'P0001', 'Vous ne pouvez plus écrire dans cette conversation',
  'la personne bloquée ne peut plus écrire'
);
select throws_ok(
  $$ insert into public.messages (reservation_id, auteur_id, contenu)
     values ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Bonjour ?') $$,
  'P0001', 'Vous ne pouvez plus écrire dans cette conversation',
  'pas même en visant la réservation plutôt que la conversation'
);
select throws_ok(
  $$ insert into public.reservations (prestataire_id, client_id, date_evenement)
     values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 20) $$,
  'P0001', 'Ce prestataire n''est pas joignable',
  'ni lui envoyer une nouvelle demande'
);
select is_empty(
  $$ select 1 from public.blocages $$,
  'elle ne voit pas qu''elle est bloquée, ni par qui'
);
select throws_ok(
  $$ insert into public.blocages (bloqueur_id, bloque_id) values ('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003') $$,
  '42501', null,
  'on ne bloque pas au nom de quelqu''un d''autre'
);
select throws_ok(
  $$ insert into public.blocages (bloqueur_id, bloque_id) values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001') $$,
  '23514', null,
  'on ne se bloque pas soi-même'
);

-- Ibou n'est pas concerné.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select lives_ok(
  $$ insert into public.messages (conversation_id, auteur_id, contenu)
     select conversation_id, 'a0000000-0000-4000-8000-000000000003', 'Bonjour Pape' from public.reservations where id = 'c0000000-0000-4000-8000-000000000003' $$,
  'les autres clients écrivent normalement'
);

-- Pape lève le blocage : l'échange reprend.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
delete from public.blocages where bloque_id = 'a0000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select lives_ok(
  $$ insert into public.messages (conversation_id, auteur_id, contenu)
     select conversation_id, 'a0000000-0000-4000-8000-000000000001', 'Merci' from public.reservations where id = 'c0000000-0000-4000-8000-000000000001' $$,
  'débloquée, elle écrit de nouveau'
);
select throws_ok(
  $$ select public.bloque_entre('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002') $$,
  '42501', null,
  'personne ne demande au serveur qui a bloqué qui'
);
reset role;

set local role anon;
select throws_ok($$ select * from public.mes_blocages() $$, '42501', null, 'un visiteur n''a pas de blocages');
reset role;

select * from finish();
rollback;
