-- Revue externe du 28/10/2026 (hotfix) : PK-10, PK-11, PK-12, PK-14, PK-15, PK-16, fuseau, droits.
-- Les accès concurrents (PK-13) se testent avec plusieurs connexions : scripts/test-concurrence-reports.mjs.
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(52);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',   '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn',  '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ibou@tests.sn',  '{"nom_complet": "Ibou Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000004', 'fatou@tests.sn', '{"nom_complet": "Fatou Test", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now()),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000004',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Fatou', 'dakar', true, now());
insert into public.prestations (id, prestataire_id, titre, mecanique, forme, regle_prix, prix_fcfa, accepte_recurrence) values
  ('e0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Ménage', 'demande', 'journee', 'fixe', 8000, true),
  ('e0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'Robe', 'demande', 'delai', 'fixe', 8000, false);

create temporary table motifs (cas text, motif text) on commit drop;
grant all on motifs to authenticated;
-- Essaie une acceptation ; garde « hint/detail » de l'erreur, ou « ok ».
create function pg_temp.accepter(cas text, rapport uuid) returns void language plpgsql as $$
begin
  perform public.repondre_report(rapport, true);
  insert into motifs values (cas, 'ok');
exception when others then
  declare h text; d text;
  begin
    get stacked diagnostics h = pg_exception_hint, d = pg_exception_detail;
    insert into motifs values (cas, h || coalesce('/' || nullif(d, ''), ''));
  end;
end;
$$;
create function pg_temp.proposition(res uuid) returns uuid language sql as $$
  select id from public.reports where reservation_id = res and statut = 'proposee';
$$;
create function pg_temp.dates(serie uuid) returns int[] language sql as $$
  select array_agg(date_evenement - current_date order by serie_rang) from public.reservations where serie_id = serie;
$$;

update public.parametres set valeur = '50' where cle = 'reservation.demandes_en_attente_max';
-- Séries hebdomadaires de trois dates, confirmées par Pape ; adresse « 12 rue X », zone « Mermoz ».
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id, serie_frequence, serie_occurrences, zone, lieu) values
  ('c1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 40, 'e0000000-0000-4000-8000-000000000001', 'hebdo', 3, 'Mermoz', '12 rue X'),
  ('c2000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 100, 'e0000000-0000-4000-8000-000000000001', 'hebdo', 3, 'Mermoz', '12 rue X'),
  ('c3000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 160, 'e0000000-0000-4000-8000-000000000001', 'hebdo', 3, 'Mermoz', '12 rue X'),
  ('c4000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 220, 'e0000000-0000-4000-8000-000000000001', 'hebdo', 3, 'Mermoz', '12 rue X');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
update public.reservations set statut = 'confirmee'
 where id in ('c1000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001',
              'c3000000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000001');
reset role;

-- ─── PK-14 : une seule adresse par série, jamais la zone ─────────────────────
select is((select count(*)::int from public.reservations_adresses a join public.reservations r on r.id = a.reservation_id
            where r.serie_id = 'c1000000-0000-4000-8000-000000000001'), 1, 'PK-14 : une seule ligne d''adresse pour la série');
select is((select adresse from public.reservations_adresses where reservation_id = 'c1000000-0000-4000-8000-000000000001'), '12 rue X',
  'PK-14 : celle de la première date, l''adresse réelle');
select ok(not exists (select 1 from public.reservations_adresses where adresse = 'Mermoz'), 'PK-14 : la zone n''est jamais rangée comme adresse');
select is((select array_agg(lieu order by serie_rang) from public.reservations where serie_id = 'c1000000-0000-4000-8000-000000000001'),
  array['12 rue X', '12 rue X', '12 rue X'], 'PK-14 : confirmées, les trois dates montrent l''adresse (builds ≤ 27)');

-- ─── PK-11 : report global d'une série ────────────────────────────────────────
-- Décalage de 7 jours de toute la série confirmée : chaque date tombe sur l'ancienne suivante.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select public.proposer_report('c1000000-0000-4000-8000-000000000001', current_date + 47, null, 'suivantes');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select pg_temp.accepter('7 jours', pg_temp.proposition('c1000000-0000-4000-8000-000000000001'));
select is((select motif from motifs where cas = '7 jours'), 'ok', 'PK-11 : décalage de 7 jours d''une série confirmée accepté');
select is(pg_temp.dates('c1000000-0000-4000-8000-000000000001'), array[47, 54, 61], 'PK-11 : 40/47/54 → 47/54/61');
reset role;
select is((select count(*)::int from public.evenements_reservation e join public.reservations r on r.id = e.reservation_id
            where r.serie_id = 'c1000000-0000-4000-8000-000000000001' and e.type = 'report_accepte'), 3,
  'PK-11 : chaque date déplacée a son événement certifié');
select ok(bool_and((public.verifier_chaine_reservation(id) ->> 'intacte')::boolean), 'PK-11 : chaînes intactes')
  from public.reservations where serie_id = 'c1000000-0000-4000-8000-000000000001';
set local role authenticated;

-- Décalage d'un jour, cette date et les suivantes (à partir de la 2e).
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select public.proposer_report((select id from public.reservations where serie_id = 'c2000000-0000-4000-8000-000000000001' and serie_rang = 2),
  current_date + 108, null, 'suivantes');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select pg_temp.accepter('1 jour', pg_temp.proposition((select id from public.reservations where serie_id = 'c2000000-0000-4000-8000-000000000001' and serie_rang = 2)));
select is(pg_temp.dates('c2000000-0000-4000-8000-000000000001'), array[100, 108, 115], 'PK-11 : un jour, la 2e et la 3e ; la 1re ne bouge pas');

-- Une seule date, déplacée sur la date suivante de sa série (encore là) : conflit réel.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select public.proposer_report('c2000000-0000-4000-8000-000000000001', current_date + 108, null, 'occurrence');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select pg_temp.accepter('sur une autre date', pg_temp.proposition('c2000000-0000-4000-8000-000000000001'));
select is((select motif from motifs where cas = 'sur une autre date'), 'creneau_indisponible/pris',
  'PK-11 : une date ne prend pas la place d''une autre date de la série qui reste');
select is(pg_temp.dates('c2000000-0000-4000-8000-000000000001'), array[100, 108, 115], 'PK-11 : rien n''a bougé');
select public.repondre_report(pg_temp.proposition('c2000000-0000-4000-8000-000000000001'), false);

-- Une seule date, ailleurs : les autres ne bougent pas.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select public.proposer_report('c2000000-0000-4000-8000-000000000001', current_date + 102, null, 'occurrence');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select pg_temp.accepter('une date', pg_temp.proposition('c2000000-0000-4000-8000-000000000001'));
select is(pg_temp.dates('c2000000-0000-4000-8000-000000000001'), array[102, 108, 115], 'PK-11 : une seule date déplacée');

-- Échec au milieu : une réservation extérieure confirmée occupe la nouvelle 3e date.
reset role;
insert into public.reservations (id, prestataire_id, client_id, date_evenement, statut) values
  ('c9000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 177, 'confirmee');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select public.proposer_report('c3000000-0000-4000-8000-000000000001', current_date + 163, null, 'suivantes');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select pg_temp.accepter('extérieure', pg_temp.proposition('c3000000-0000-4000-8000-000000000001'));
select is((select motif from motifs where cas = 'extérieure'), 'creneau_indisponible/pris', 'PK-11 : collision avec une réservation extérieure');
select is(pg_temp.dates('c3000000-0000-4000-8000-000000000001'), array[160, 167, 174], 'PK-11 : aucune date déplacée à moitié');
select is((select statut from public.reports where reservation_id = 'c3000000-0000-4000-8000-000000000001' order by cree_le desc limit 1),
  'proposee', 'PK-11 : la proposition reste ouverte');
reset role;
select is((select count(*)::int from public.evenements_reservation e join public.reservations r on r.id = e.reservation_id
            where r.serie_id = 'c3000000-0000-4000-8000-000000000001' and e.type = 'report_accepte'), 0, 'PK-11 : aucun événement écrit');
set local role authenticated;

-- ─── PK-12 : ce qui a changé depuis la proposition ───────────────────────────
reset role;
insert into public.reservations (id, prestataire_id, client_id, date_evenement, statut) values
  ('c5000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 30, 'confirmee'),
  ('c5000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 31, 'confirmee'),
  ('c5000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 32, 'confirmee'),
  ('c5000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 33, 'confirmee'),
  ('c5000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 34, 'confirmee'),
  ('c5000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 35, 'confirmee');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
set local role authenticated;
select public.proposer_report(('c5000000-0000-4000-8000-00000000000' || n)::uuid, current_date + 50 + n) from generate_series(1, 6) n;
reset role;
-- 1 : Ibou bloque Pape. 2 : litige. 3 : annulée. 4 : fin déclarée. 5 : date d'origine changée. 6 : créneau commencé.
insert into public.blocages (bloqueur_id, bloque_id) values ('a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select pg_temp.accepter('pk12-1', pg_temp.proposition('c5000000-0000-4000-8000-000000000001'));
select lives_ok($$ select public.repondre_report(pg_temp.proposition('c5000000-0000-4000-8000-000000000001'), false) $$,
  'PK-12 : refuser reste possible malgré le blocage');
reset role;
delete from public.blocages where bloqueur_id = 'a0000000-0000-4000-8000-000000000003';
insert into public.litiges (reservation_id, ouvert_par, motif, description)
values ('c5000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003', 'autre', 'Un problème à régler avant tout report.');
alter table public.reservations disable trigger user;
update public.reservations set statut = 'annulee' where id = 'c5000000-0000-4000-8000-000000000003';
update public.reservations set etat_prestation = 'declaree_terminee' where id = 'c5000000-0000-4000-8000-000000000004';
update public.reservations set date_evenement = current_date + 40 where id = 'c5000000-0000-4000-8000-000000000005';
update public.reservations set date_evenement = current_date - 1 where id = 'c5000000-0000-4000-8000-000000000006';
alter table public.reservations enable trigger user;
update public.reports set ancienne_date = current_date - 1 where reservation_id = 'c5000000-0000-4000-8000-000000000006';
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select pg_temp.accepter('pk12-' || n, pg_temp.proposition(('c5000000-0000-4000-8000-00000000000' || n)::uuid)) from generate_series(2, 6) n;
select is((select motif from motifs where cas = 'pk12-1'), 'bloque', 'PK-12 : blocage survenu après la proposition');
select is((select motif from motifs where cas = 'pk12-2'), 'report_impossible', 'PK-12 : litige ouvert entre-temps');
select is((select motif from motifs where cas = 'pk12-3'), 'report_impossible', 'PK-12 : réservation annulée entre-temps');
select is((select motif from motifs where cas = 'pk12-4'), 'report_impossible', 'PK-12 : prestation déclarée terminée entre-temps');
select is((select motif from motifs where cas = 'pk12-5'), 'report_impossible', 'PK-12 : date d''origine changée entre-temps');
select is((select motif from motifs where cas = 'pk12-6'), 'report_trop_tard', 'PK-12 : créneau d''origine commencé');
select is((select date_evenement - current_date from public.reservations where id = 'c5000000-0000-4000-8000-000000000001'), 30,
  'PK-12 : rien n''a bougé');

-- ─── PK-10 : l'adresse se juge sur la date consultée ─────────────────────────
-- Série c4 : 1re date annulée par l'équipe, 2e confirmée, 3e remise en attente.
reset role;
alter table public.reservations disable trigger user;
update public.reservations set statut = 'annulee' where id = 'c4000000-0000-4000-8000-000000000001';
update public.reservations set statut = 'en_attente' where serie_id = 'c4000000-0000-4000-8000-000000000001' and serie_rang = 3;
alter table public.reservations enable trigger user;
create temporary table occ (rang int, id uuid) on commit drop;
grant all on occ to authenticated;
insert into occ select serie_rang, id from public.reservations where serie_id = 'c4000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select is(public.adresse_reservation((select id from occ where rang = 2)), '12 rue X', 'PK-10 : prestataire, date suivante confirmée, 1re annulée');
select is(public.adresse_reservation((select id from occ where rang = 3)), null, 'PK-10 : prestataire, date en attente : rien');
select is(public.adresse_reservation((select id from occ where rang = 1)), null, 'PK-10 : prestataire, date annulée : rien');
select is((select count(*)::int from public.reservations_adresses where reservation_id = 'c4000000-0000-4000-8000-000000000001'), 1,
  'PK-10 : lecture directe de la ligne de la série (une date confirmée)');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(public.adresse_reservation((select id from occ where rang = 3)), '12 rue X', 'PK-10 : le client lit toujours son adresse');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000004", "role": "authenticated"}', true);
select is(public.adresse_reservation((select id from occ where rang = 2)), null, 'PK-10 : un prestataire tiers : rien');
select is((select count(*)::int from public.reservations_adresses), 0, 'PK-10 : ni en lecture directe');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is(public.adresse_reservation((select id from occ where rang = 2)), null, 'PK-10 : un client tiers : rien');

-- Partage anticipé : demande en attente, adresse partagée dès l'envoi ; et sans partage.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id, serie_frequence, serie_occurrences, zone, lieu, partage_adresse) values
  ('c6000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 250, 'e0000000-0000-4000-8000-000000000001', 'hebdo', 2, 'Fann', '3 avenue Y', true),
  ('c7000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 270, 'e0000000-0000-4000-8000-000000000001', 'hebdo', 2, 'Fann', '3 avenue Y', false);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is(public.adresse_reservation((select id from public.reservations where serie_id = 'c6000000-0000-4000-8000-000000000001' and serie_rang = 2)),
  '3 avenue Y', 'PK-10 : partage anticipé, date suivante en attente : lisible');
select is(public.adresse_reservation((select id from public.reservations where serie_id = 'c7000000-0000-4000-8000-000000000001' and serie_rang = 2)),
  null, 'PK-10 : sans partage, en attente : rien');

-- ─── PK-15 : confirmer une demande hors calendrier passée ────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id) values
  ('c8000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 5, 'e0000000-0000-4000-8000-000000000002'),
  ('c8000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 6, 'e0000000-0000-4000-8000-000000000002');
reset role;
select ok((select bool_and(hors_calendrier) from public.reservations where id::text like 'c8000000%'), 'PK-15 : des livraisons (hors calendrier)');
alter table public.reservations disable trigger user;
update public.reservations set date_evenement = current_date - 1 where id = 'c8000000-0000-4000-8000-000000000001';
update public.reservations set date_evenement = current_date where id = 'c8000000-0000-4000-8000-000000000002';
alter table public.reservations enable trigger user;
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok($$ update public.reservations set statut = 'confirmee' where id = 'c8000000-0000-4000-8000-000000000001' $$,
  'P0001', 'La date de cette demande est passée', 'PK-15 : la veille, plus de confirmation');
select lives_ok($$ update public.reservations set statut = 'confirmee' where id = 'c8000000-0000-4000-8000-000000000002' $$,
  'PK-15 : le jour même, confirmable');

-- ─── Fuseau : le jour de Dakar, quelle que soit la session ───────────────────
reset role;
select ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('reservations_verifier_creneau', 'calendrier_prestataire', 'rechercher_prestataires',
                       'reservations_guard_update', 'reservations_cloture_etats', 'declarer_prestation_terminee',
                       'ouvrir_litige', 'creneau_disponible', 'proposer_report', 'repondre_report')
     and not coalesce(p.proconfig, '{}') @> array['TimeZone=Africa/Dakar']), 'fuseau : fixé sur les fonctions métier');
-- Une session à UTC+14 : son « aujourd'hui » est souvent demain à Dakar.
set local timezone = 'Pacific/Kiritimati';
select is((select etat from public.calendrier_prestataire('b0000000-0000-4000-8000-000000000001',
             ((now() at time zone 'Africa/Dakar')::date - 1), ((now() at time zone 'Africa/Dakar')::date - 1)) limit 1),
  'passe', 'fuseau : la veille à Dakar est passée');
select isnt((select etat from public.calendrier_prestataire('b0000000-0000-4000-8000-000000000001',
             (now() at time zone 'Africa/Dakar')::date, (now() at time zone 'Africa/Dakar')::date) limit 1),
  'passe', 'fuseau : aujourd''hui à Dakar n''est pas « passé », même vu de UTC+14');
set local timezone = 'UTC';

-- ─── PK-16 : historique paginé, propositions plafonnées ──────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
create temporary table h (j jsonb) on commit drop;
grant all on h to authenticated;
insert into h select public.historique_reservation_page('c1000000-0000-4000-8000-000000000001', 0, 2);
select is((select jsonb_array_length(j -> 'evenements') from h), 2, 'PK-16 : une page de 2');
select is((select (j ->> 'suivant')::int from h), (select (j -> 'evenements' -> 1 ->> 'rang')::int from h), 'PK-16 : suivant = dernier rang lu');
select is((select (j ->> 'total')::int from h),
  jsonb_array_length(public.historique_reservation('c1000000-0000-4000-8000-000000000001')), 'PK-16 : total = historique complet');
select is((public.historique_reservation_page('c1000000-0000-4000-8000-000000000001', (select (j ->> 'suivant')::int from h), 100) -> 'evenements' -> 0 ->> 'rang')::int,
  (select (j ->> 'suivant')::int from h) + 1, 'PK-16 : la page suivante reprend au rang suivant');
select is(public.historique_reservation_page('c1000000-0000-4000-8000-000000000001', 0, 100) ->> 'suivant', null, 'PK-16 : dernière page, pas de suite');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select throws_ok($$ select public.historique_reservation_page('c1000000-0000-4000-8000-000000000001') $$, 'P0002', null,
  'PK-16 : un tiers ne lit pas l''historique');
-- Plafond : propositions et retraits en boucle.
reset role;
update public.parametres set valeur = '3' where cle = 'report.propositions_max';
insert into public.reservations (id, prestataire_id, client_id, date_evenement, statut) values
  ('ca000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', current_date + 60, 'confirmee');
set local role authenticated;
do $$
begin
  for i in 1..3 loop
    perform public.retirer_report(public.proposer_report('ca000000-0000-4000-8000-000000000001', current_date + 61));
  end loop;
end;
$$;
select throws_ok($$ select public.proposer_report('ca000000-0000-4000-8000-000000000001', current_date + 61) $$, 'P0001',
  'Le nombre de propositions de report est atteint', 'PK-16 : propositions plafonnées');

-- ─── Droits des fonctions revues ─────────────────────────────────────────────
reset role;
select ok(not has_function_privilege('anon', 'public.repondre_report(uuid, boolean)', 'execute')
      and not has_function_privilege('anon', 'public.proposer_report(uuid, date, time, text, text)', 'execute')
      and not has_function_privilege('anon', 'public.retirer_report(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.adresse_reservation(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.historique_reservation(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.historique_reservation_page(uuid, integer, integer)', 'execute')
      and not has_function_privilege('anon', 'public.mon_activite()', 'execute'),
  'droits : rien pour anon');
select ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and p.proname in ('repondre_report', 'proposer_report', 'retirer_report', 'adresse_reservation', 'peut_lire_adresse',
                       'historique_reservation', 'historique_reservation_page', 'mon_activite')
     and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')), 'droits : search_path fixé partout');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000004", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok($$ select public.repondre_report(pg_temp.proposition('c3000000-0000-4000-8000-000000000001'), true) $$, 'P0002', null,
  'droits : un prestataire tiers ne répond pas à un report');
select throws_ok($$ select public.retirer_report(pg_temp.proposition('c3000000-0000-4000-8000-000000000001')) $$, 'P0002', null,
  'droits : ni ne retire une proposition');
select is(public.mon_activite() -> 'a_repondre' ->> 'nombre', '0', 'droits : mon_activite ne montre que ses réservations');

select * from finish();
rollback;
