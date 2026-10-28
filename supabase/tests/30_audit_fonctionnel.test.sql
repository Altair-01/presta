-- Audit fonctionnel du 27/10/2026 (docs/product) : disponibilités honnêtes (P0-1), motif du refus
-- d'une confirmation (P0-2), relance du prestataire (P0-3). Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'fatou@tests.sn', '{"nom_complet": "Fatou Test", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Zz Atelier Sans Horaires', 'dakar', true, now()),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Zz Atelier Avec Horaires', 'dakar', true, now());
-- Fatou publie sa semaine : tous les jours, 8 h – 18 h.
insert into public.disponibilites_hebdo (prestataire_id, jour_semaine, heure_debut, heure_fin)
select 'b0000000-0000-4000-8000-000000000002', d, '08:00', '18:00' from generate_series(1, 7) d;

-- ─── P0-1 : disponibilités ────────────────────────────────────────────────────
set local role anon;
select is(
  (select etat || '/' || horaires_publies from public.calendrier_prestataire('b0000000-0000-4000-8000-000000000001', current_date + 3, current_date + 3)),
  'libre/false', 'sans horaires : le jour est libre mais pas publié (« À confirmer »)'
);
select is(
  (select etat || '/' || horaires_publies from public.calendrier_prestataire('b0000000-0000-4000-8000-000000000002', current_date + 3, current_date + 3)),
  'libre/true', 'avec une semaine type : libre et publié'
);
reset role;
insert into public.disponibilites (prestataire_id, date, disponible) values ('b0000000-0000-4000-8000-000000000001', current_date + 4, true);
set local role anon;
select is(
  (select horaires_publies from public.calendrier_prestataire('b0000000-0000-4000-8000-000000000001', current_date + 4, current_date + 4)),
  true, 'une exception datée publie ce jour-là'
);
select is(
  (select array_agg(nom_entreprise order by o) from (
     select nom_entreprise, row_number() over () as o
       from public.rechercher_prestataires(terme => 'Zz Atelier', jour => current_date + 3)) t),
  array['Zz Atelier Avec Horaires', 'Zz Atelier Sans Horaires'],
  'la recherche classe les horaires publiés devant les disponibilités supposées'
);
select is(
  (select horaires_publies from public.rechercher_prestataires(terme => 'Zz Atelier Sans', jour => current_date + 3)),
  false, 'et le dit'
);
select is(
  (select array_agg(nom_entreprise) from public.rechercher_prestataires(terme => 'Zz Atelier', jour => current_date + 3, dispo_seulement => true)),
  array['Zz Atelier Avec Horaires'],
  'D1 : « disponibles seulement » ne garde que la disponibilité établie'
);
select ok(not has_function_privilege('anon', 'public.horaires_publies(uuid, date)', 'execute'),
  'la fonction interne n''est pas exposée');
reset role;

-- ─── P0-2 : motif du refus d'une confirmation ─────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', current_date + 2),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', current_date + 5),
  ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', current_date + 6);
reset role;
-- La première passe dans le passé (sans les déclencheurs) ; Fatou ferme le jour de la deuxième.
set local session_replication_role = replica;
update public.reservations set date_evenement = current_date - 1 where id = 'c0000000-0000-4000-8000-000000000001';
set local session_replication_role = origin;
insert into public.disponibilites (prestataire_id, date, disponible) values ('b0000000-0000-4000-8000-000000000002', current_date + 5, false);

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000001' $$,
  'P0001', 'La date de cette demande est passée', 'date passée : le refus le dit'
);
select throws_ok(
  $$ update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000002' $$,
  'P0001', 'Ce créneau est en dehors des horaires du prestataire', 'jour fermé depuis la demande : le refus le dit'
);
create temporary table motifs (motif text) on commit drop;
grant all on motifs to authenticated;
do $$
begin
  update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000001';
exception when others then
  declare d text; h text;
  begin
    get stacked diagnostics d = pg_exception_detail, h = pg_exception_hint;
    insert into motifs values (h || '/' || d);
  end;
end;
$$;
select is((select motif from motifs), 'creneau_indisponible/date_passee',
  'même hint qu''avant (builds distribuées), motif dans le détail');
select lives_ok(
  $$ update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000003' $$,
  'un créneau libre se confirme toujours'
);
reset role;

-- ─── P0-3 : relance du prestataire ────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement) values
  ('c0000000-0000-4000-8000-000000000010', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 8),
  ('c0000000-0000-4000-8000-000000000011', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 9);
reset role;
set local session_replication_role = replica;
update public.reservations set reponse_attendue_avant = now() + interval '6 hours'
 where id in ('c0000000-0000-4000-8000-000000000010', 'c0000000-0000-4000-8000-000000000011');
-- La seconde a déjà un devis : rien à relancer.
insert into public.propositions (reservation_id, lignes, total_fcfa, valable_jusqu_au)
values ('c0000000-0000-4000-8000-000000000011', '[{"libelle": "Prestation", "montant_fcfa": 10000}]', 10000, now() + interval '7 days');
set local session_replication_role = origin;
delete from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000002';
-- Un téléphone enregistré pour Pape : la relance doit partir vers Expo, pas seulement s'écrire.
insert into public.appareils (jeton, profil_id, plateforme) values ('ExponentPushToken[relance-audit]', 'a0000000-0000-4000-8000-000000000002', 'ios');

select public.relancer_prestataires();
select ok(
  exists (select 1 from net.http_request_queue q
           where q.url like 'https://exp.host/%'
             and convert_from(q.body, 'utf8') like '%ExponentPushToken[relance-audit]%'
             and convert_from(q.body, 'utf8') like '%Demande à traiter%'),
  'la relance part vers l''API push d''Expo, vers son téléphone (file de pg_net, jamais envoyée : transaction annulée)'
);
select is(
  (select count(*)::int from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000002'),
  1, 'à moins de 12 h de l''échéance : un rappel au prestataire (pas pour la demande déjà chiffrée)'
);
select is(
  (select type from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000002'),
  'nouvelle_demande', 'type connu des applications, catégorie « Demandes »'
);
select public.relancer_prestataires();
select is(
  (select count(*)::int from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000002'),
  1, 'une seule fois'
);
set local session_replication_role = replica;
update public.reservations set reponse_attendue_avant = now() - interval '1 hour' where id = 'c0000000-0000-4000-8000-000000000010';
set local session_replication_role = origin;
select public.relancer_prestataires();
select is(
  (select count(*)::int from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000002'),
  2, 'puis une à l''échéance'
);
select public.relancer_prestataires();
select is(
  (select count(*)::int from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000002'),
  2, 'et plus rien ensuite'
);
-- Date passée : plus de relance.
select is(
  (select count(*)::int from public.relances_demandes where reservation_id = 'c0000000-0000-4000-8000-000000000001'),
  0, 'pas de relance pour une demande dont la date est passée'
);
set local role authenticated;
select throws_ok($$ select * from public.relances_demandes $$, '42501', null, 'la table des relances n''est pas lisible par l''API');
reset role;

select * from finish();
rollback;
