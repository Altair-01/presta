-- D4 : l'adresse précise du client n'est lisible du prestataire qu'après confirmation, ou plus tôt si
-- le client l'a partagée ; ni dans `lieu`, ni dans les réponses du modèle, ni dans le premier message.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
insert into public.prestations (id, prestataire_id, titre, mecanique, forme, regle_prix, prix_fcfa, champs, accepte_recurrence) values
  ('e0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Décoration', 'demande', 'journee', 'fixe', 10000,
   '[{"cle": "lieu", "type": "lieu", "libelle": "Lieu de l''événement"}]', true);

-- ─── Nouvelle build : zone et adresse séparées ───────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id, reponses, zone) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
   current_date + 5, 'e0000000-0000-4000-8000-000000000001', '{"lieu": "Villa 12, rue des Tests, Mermoz"}', 'Mermoz');

select is((select lieu from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'), 'Mermoz',
  '`lieu` ne garde que la zone');
select ok((select not (reponses ? 'lieu') and reponses_libellees::text not like '%rue des Tests%'
             from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'),
  'la réponse « lieu » du modèle est retirée des réponses et des libellés');
select is(public.adresse_reservation('c0000000-0000-4000-8000-000000000001'), 'Villa 12, rue des Tests, Mermoz',
  'le client lit son adresse');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is((select count(*)::int from public.reservations_adresses), 0, 'avant confirmation, le prestataire ne lit pas l''adresse');
select is(public.adresse_reservation('c0000000-0000-4000-8000-000000000001'), null, 'ni par la fonction');
select ok(
  not exists (select 1 from public.messages m where m.reservation_id = 'c0000000-0000-4000-8000-000000000001' and m.contenu like '%rue des Tests%'),
  'ni dans le premier message du fil'
);
select ok(
  (select contenu from public.messages m where m.reservation_id = 'c0000000-0000-4000-8000-000000000001' and m.type = 'demande') is not null,
  'le premier message existe bien'
);

-- Confirmation : l'adresse s'ouvre, et `lieu` la reprend (builds distribuées).
update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000001';
select is(public.adresse_reservation('c0000000-0000-4000-8000-000000000001'), 'Villa 12, rue des Tests, Mermoz',
  'après confirmation, le prestataire lit l''adresse');
select is((select lieu from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'), 'Villa 12, rue des Tests, Mermoz',
  '`lieu` reprend l''adresse à la confirmation');

-- Un tiers, jamais.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is((select count(*)::int from public.reservations_adresses), 0, 'un tiers ne lit aucune adresse');

-- ─── Partage anticipé ─────────────────────────────────────────────────────────
insert into public.reservations (id, prestataire_id, client_id, date_evenement, lieu, zone, partage_adresse) values
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003',
   current_date + 6, '5 avenue du Dépannage', 'Ouakam', true);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is(public.adresse_reservation('c0000000-0000-4000-8000-000000000002'), '5 avenue du Dépannage',
  'partagée par le client : lisible dès la demande');

-- ─── Build distribuée : l'adresse dans `lieu`, sans zone ─────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
insert into public.reservations (id, prestataire_id, client_id, date_evenement, lieu) values
  ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003',
   current_date + 7, '8 impasse Ancienne-Build');
select is((select lieu from public.reservations where id = 'c0000000-0000-4000-8000-000000000003'), null,
  'build ≤ 27 : `lieu` vide avant confirmation');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is(public.adresse_reservation('c0000000-0000-4000-8000-000000000003'), null, 'et l''adresse reste privée');

-- ─── Série : la zone et l'adresse de la première date valent pour toutes ─────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id, reponses, zone, serie_frequence, serie_occurrences) values
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
   current_date + 14, 'e0000000-0000-4000-8000-000000000001', '{"lieu": "Résidence Série, Fann"}', 'Fann', 'hebdo', 2);
select is((select zone from public.reservations where serie_id = 'c0000000-0000-4000-8000-000000000004' and serie_rang = 2), 'Fann',
  'série : la deuxième date porte la zone');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000004';
select is(public.adresse_reservation((select id from public.reservations where serie_id = 'c0000000-0000-4000-8000-000000000004' and serie_rang = 2)),
  'Résidence Série, Fann', 'série confirmée : l''adresse se lit depuis chaque date');

-- ─── Droits ───────────────────────────────────────────────────────────────────
reset role;
select ok(not has_table_privilege('anon', 'public.reservations_adresses', 'select'), 'un visiteur ne lit pas la table');
select ok(not has_table_privilege('authenticated', 'public.reservations_adresses', 'insert'), 'personne n''y écrit par l''API');

select * from finish();
rollback;
