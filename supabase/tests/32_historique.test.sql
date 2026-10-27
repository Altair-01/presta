-- Lot P1-1 (docs/product/06) : historique certifié lisible des deux parties, devis envoyé et refusé
-- consignés, détails sans donnée personnelle, refus pour un tiers. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
insert into public.prestations (id, prestataire_id, titre, mecanique, forme, regle_prix) values
  ('e0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Sur devis', 'devis', 'journee', 'devis');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id, lieu) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 9, 'e0000000-0000-4000-8000-000000000001', '12 rue des Tests');

-- Un premier devis, refusé ; un second, accepté.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select public.proposer_devis('c0000000-0000-4000-8000-000000000001', '[{"libelle": "Prestation", "montant_fcfa": 30000}]'::jsonb, null, 7);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select public.repondre_devis((select id from public.propositions where reservation_id = 'c0000000-0000-4000-8000-000000000001' and statut = 'envoyee'), false);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select public.proposer_devis('c0000000-0000-4000-8000-000000000001', '[{"libelle": "Prestation", "montant_fcfa": 25000}]'::jsonb, null, 7);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select public.repondre_devis((select id from public.propositions where reservation_id = 'c0000000-0000-4000-8000-000000000001' and statut = 'envoyee'), true);

-- Le client lit l'historique.
select is(
  (select array_agg(e ->> 'type' order by (e ->> 'rang')::int)
     from jsonb_array_elements(public.historique_reservation('c0000000-0000-4000-8000-000000000001')) e),
  array['creee', 'devis_envoye', 'devis_refuse', 'devis_envoye', 'devis_accepte', 'confirmee'],
  'le client lit chaque étape : demande, devis envoyé, refusé, renvoyé, accepté, confirmation'
);
select is(
  (select (e -> 'details' ->> 'total_fcfa')::int from jsonb_array_elements(public.historique_reservation('c0000000-0000-4000-8000-000000000001')) e
    where e ->> 'type' = 'devis_accepte'),
  25000, 'le montant du devis est dans les détails'
);
select is(
  (select e ->> 'role' from jsonb_array_elements(public.historique_reservation('c0000000-0000-4000-8000-000000000001')) e
    where e ->> 'type' = 'devis_refuse'),
  'client', 'l''auteur est désigné par son rôle'
);
select ok(
  not exists (select 1 from jsonb_array_elements(public.historique_reservation('c0000000-0000-4000-8000-000000000001')) e
               where e ? 'ip' or e ? 'agent' or e ? 'acteur_id' or e::text like '%12 rue des Tests%'),
  'ni IP, ni navigateur, ni identité, ni adresse'
);

-- Le prestataire aussi ; un tiers non.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is(jsonb_array_length(public.historique_reservation('c0000000-0000-4000-8000-000000000001')), 6, 'le prestataire lit le même historique');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select throws_ok($$ select public.historique_reservation('c0000000-0000-4000-8000-000000000001') $$, 'P0002', null, 'un tiers ne lit rien');
reset role;

-- La chaîne reste intacte avec les nouveaux événements.
select is((public.verifier_chaine_reservation('c0000000-0000-4000-8000-000000000001') ->> 'intacte')::boolean, true, 'chaîne intacte');
select ok(not has_function_privilege('anon', 'public.historique_reservation(uuid)', 'execute'), 'un visiteur ne lit aucun historique');

select * from finish();
rollback;
