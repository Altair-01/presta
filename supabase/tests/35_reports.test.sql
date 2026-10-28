-- Lot P1-3 (D5) : report bilatéral. Rien ne bouge sans l'accord de l'autre partie ; le créneau est
-- revérifié à l'acceptation ; historique, limite, litige, préavis, expiration, série. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());

-- Réservations confirmées (écrites par le serveur).
insert into public.reservations (id, prestataire_id, client_id, date_evenement, statut) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 10, 'confirmee'),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 20, 'confirmee'),
  ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 1, 'confirmee');

-- ─── Proposer, accepter ───────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
create temporary table r1 (id uuid) on commit drop;
grant all on r1 to authenticated;
insert into r1 select public.proposer_report('c0000000-0000-4000-8000-000000000001', current_date + 12, null, 'occurrence', 'Un empêchement');
select is((select statut from public.reports where id = (select id from r1)), 'proposee', 'le client propose un autre jour');
select is((select date_evenement from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'), current_date + 10,
  'rien ne bouge avant l''accord de l''autre partie');
select throws_ok($$ select public.proposer_report('c0000000-0000-4000-8000-000000000001', current_date + 13) $$,
  'P0001', 'Une proposition de report est déjà en cours', 'une seule proposition à la fois');
select throws_ok($$ select public.repondre_report((select id from r1), true) $$,
  'P0001', 'C''est l''autre partie qui répond', 'l''auteur ne répond pas à sa propre proposition');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is((select count(*)::int from public.notifications where type = 'report'), 1, 'le prestataire est prévenu');
select lives_ok($$ select public.repondre_report((select id from r1), true) $$, 'le prestataire accepte');
select is((select date_evenement from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'), current_date + 12,
  'la réservation est déplacée');
select is(
  (select array_agg(e ->> 'type' order by (e ->> 'rang')::int)
     from jsonb_array_elements(public.historique_reservation('c0000000-0000-4000-8000-000000000001')) e
    where e ->> 'type' like 'report_%'),
  array['report_propose', 'report_accepte'], 'proposition et acceptation dans l''historique certifié'
);

-- ─── Créneau pris entre-temps ─────────────────────────────────────────────────
select public.proposer_report('c0000000-0000-4000-8000-000000000002', current_date + 12);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
create temporary table motifs (motif text) on commit drop;
grant all on motifs to authenticated;
do $$
begin
  perform public.repondre_report((select id from public.reports where reservation_id = 'c0000000-0000-4000-8000-000000000002' and statut = 'proposee'), true);
exception when others then
  declare d text; h text;
  begin
    get stacked diagnostics d = pg_exception_detail, h = pg_exception_hint;
    insert into motifs values (h || '/' || d);
  end;
end;
$$;
select is((select motif from motifs), 'creneau_indisponible/pris', 'accepter un jour déjà pris : refusé, motif « pris »');
select is((select date_evenement from public.reservations where id = 'c0000000-0000-4000-8000-000000000002'), current_date + 20,
  'la réservation reste à sa date');

-- Refuser.
select lives_ok($$ select public.repondre_report((select id from public.reports where reservation_id = 'c0000000-0000-4000-8000-000000000002' and statut = 'proposee'), false) $$,
  'le client refuse');
select is((select count(*)::int from public.reports where reservation_id = 'c0000000-0000-4000-8000-000000000002' and statut = 'refusee'), 1, 'proposition refusée');

-- ─── Limite de reports ────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select public.proposer_report('c0000000-0000-4000-8000-000000000001', current_date + 14);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select public.repondre_report((select id from public.reports where reservation_id = 'c0000000-0000-4000-8000-000000000001' and statut = 'proposee'), true);
select throws_ok($$ select public.proposer_report('c0000000-0000-4000-8000-000000000001', current_date + 15) $$,
  'P0001', 'Le nombre de reports est atteint', 'deux reports acceptés : plus de troisième');

-- ─── Préavis : tardif ─────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select public.proposer_report('c0000000-0000-4000-8000-000000000003', current_date + 30);
select is((select tardif from public.reports where reservation_id = 'c0000000-0000-4000-8000-000000000003'), true,
  'demain, sous le préavis de 24 h : marquée tardive');
select ok((select valable_jusqu_au <= (current_date + 1)::timestamp at time zone 'Africa/Dakar'
             from public.reports where reservation_id = 'c0000000-0000-4000-8000-000000000003'),
  'elle expire au plus tard au début du créneau d''origine');
select lives_ok($$ select public.retirer_report((select id from public.reports where reservation_id = 'c0000000-0000-4000-8000-000000000003' and statut = 'proposee')) $$,
  'l''auteur la retire');

-- ─── Litige en cours ──────────────────────────────────────────────────────────
reset role;
insert into public.litiges (reservation_id, ouvert_par, partie_adverse, motif, description)
values ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002', 'autre', 'Litige de test pour le report');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok($$ select public.proposer_report('c0000000-0000-4000-8000-000000000002', current_date + 25) $$,
  'P0001', 'Un litige est en cours', 'pas de report pendant un litige');

-- ─── Expiration ───────────────────────────────────────────────────────────────
select public.proposer_report('c0000000-0000-4000-8000-000000000003', current_date + 31);
reset role;
update public.reports set valable_jusqu_au = now() - interval '1 minute' where reservation_id = 'c0000000-0000-4000-8000-000000000003' and statut = 'proposee';
select public.expirer_reports();
select is((select count(*)::int from public.reports where reservation_id = 'c0000000-0000-4000-8000-000000000003' and statut = 'expiree'), 1,
  'une proposition échue expire');

-- ─── Série : cette date et les suivantes ──────────────────────────────────────
insert into public.prestations (id, prestataire_id, titre, mecanique, forme, regle_prix, prix_fcfa, accepte_recurrence) values
  ('e0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Ménage', 'demande', 'journee', 'fixe', 8000, true);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id, serie_frequence, serie_occurrences) values
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 40, 'e0000000-0000-4000-8000-000000000001', 'hebdo', 3);
select public.proposer_report('c0000000-0000-4000-8000-000000000004', current_date + 41, null, 'suivantes');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select public.repondre_report((select id from public.reports where reservation_id = 'c0000000-0000-4000-8000-000000000004' and statut = 'proposee'), true);
select is((select array_agg(date_evenement - current_date order by serie_rang) from public.reservations where serie_id = 'c0000000-0000-4000-8000-000000000004'),
  array[41, 48, 55], 'série : chaque date suivante décalée d''un jour');

-- ─── Droits ───────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is((select count(*)::int from public.reports where reservation_id = 'c0000000-0000-4000-8000-000000000001'), 0,
  'un tiers ne lit pas les reports d''une autre réservation');
select throws_ok($$ select public.proposer_report('c0000000-0000-4000-8000-000000000001', current_date + 16) $$,
  'P0002', null, 'ni n''en propose');
reset role;
select ok(not has_table_privilege('authenticated', 'public.reports', 'insert'), 'aucune écriture directe par l''API');

select * from finish();
rollback;
