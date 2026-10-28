-- Non-régression des parcours de réservation après l'audit du 27/10/2026 (docs/product) :
-- réservation directe, série, demande urgente, devis accepté — y compris le motif d'un refus de
-- créneau (`detail`). Aucun test de base ne couvrait ces parcours jusque-là. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000004', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
insert into public.prestations (id, prestataire_id, titre, mecanique, forme, regle_prix, prix_fcfa, accepte_urgence, accepte_recurrence) values
  ('e0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Directe', 'instantanee', 'journee', 'fixe', 10000, false, false),
  ('e0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'Ménage', 'demande', 'journee', 'fixe', 8000, true, true),
  ('e0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'Sur devis', 'devis', 'journee', 'devis', null, false, false);

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;

-- ─── Réservation directe ──────────────────────────────────────────────────────
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 3, 'e0000000-0000-4000-8000-000000000001');
select is((select statut from public.reservations where id = 'c0000000-0000-4000-8000-000000000001'),
  'confirmee', 'réservation directe : confirmée d''office si le jour est libre');

-- Le même jour, pris : refus, motif « pris » (une autre cliente, la limite de demandes est par client).
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000004", "role": "authenticated"}', true);
create temporary table motifs (motif text) on commit drop;
grant all on motifs to authenticated;
do $$
begin
  insert into public.reservations (prestataire_id, client_id, date_evenement, prestation_id) values
    ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', current_date + 3, 'e0000000-0000-4000-8000-000000000001');
exception when others then
  declare d text; h text;
  begin
    get stacked diagnostics d = pg_exception_detail, h = pg_exception_hint;
    insert into motifs values (h || '/' || d);
  end;
end;
$$;
select is((select motif from motifs), 'creneau_indisponible/pris', 'jour déjà réservé : refus motivé « pris »');

-- Dans le passé : refus motivé « date passée ».
delete from motifs;
do $$
begin
  insert into public.reservations (prestataire_id, client_id, date_evenement, prestation_id) values
    ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', current_date - 2, 'e0000000-0000-4000-8000-000000000002');
exception when others then
  declare d text; h text;
  begin
    get stacked diagnostics d = pg_exception_detail, h = pg_exception_hint;
    insert into motifs values (h || '/' || d);
  end;
end;
$$;
select is((select motif from motifs), 'creneau_indisponible/date_passee', 'demande dans le passé : refus motivé « date passée »');

-- ─── Série ────────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id, serie_frequence, serie_occurrences) values
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', current_date + 7, 'e0000000-0000-4000-8000-000000000002', 'hebdo', 3);
select is((select count(*)::int from public.reservations where serie_id = 'c0000000-0000-4000-8000-000000000002'),
  3, 'série : trois dates créées');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.reservations where serie_id = 'c0000000-0000-4000-8000-000000000002' and statut = 'confirmee'),
  3, 'série : confirmer la première confirme les suivantes');

-- ─── Urgence ──────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000004", "role": "authenticated"}', true);
select lives_ok(
  $$ insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id, urgence) values
       ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', current_date, 'e0000000-0000-4000-8000-000000000002', true) $$,
  'demande urgente acceptée'
);
select is((select statut from public.reservations where id = 'c0000000-0000-4000-8000-000000000003'),
  'en_attente', 'une urgence n''est jamais confirmée d''office');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select lives_ok(
  $$ update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000003' $$,
  'le prestataire confirme l''urgence'
);

-- ─── Devis ────────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000004", "role": "authenticated"}', true);
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id) values
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', current_date + 20, 'e0000000-0000-4000-8000-000000000003');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select lives_ok(
  $$ select public.proposer_devis('c0000000-0000-4000-8000-000000000004', '[{"libelle": "Prestation", "montant_fcfa": 25000}]'::jsonb, null, 7) $$,
  'le prestataire envoie un devis'
);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000004", "role": "authenticated"}', true);
select lives_ok(
  $$ select public.repondre_devis((select id from public.propositions where reservation_id = 'c0000000-0000-4000-8000-000000000004'), true) $$,
  'le client accepte le devis'
);
select is((select statut || '/' || prix_convenu_fcfa from public.reservations where id = 'c0000000-0000-4000-8000-000000000004'),
  'confirmee/25000', 'devis accepté : réservation confirmée au prix du devis');

select * from finish();
rollback;
