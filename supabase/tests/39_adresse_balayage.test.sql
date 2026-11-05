-- D4, balayage (05/11/2026, revue de la PR #32) : avant confirmation, l'adresse précise du client
-- n'apparaît dans AUCUNE table, vue ou fonction de lecture que le prestataire peut interroger par
-- l'API — pas seulement dans les quelques endroits connus (34_adresse_privee). Puis, confirmée,
-- elle s'ouvre. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000041', 'awa40@tests.sn',  '{"nom_complet": "Awa Balayage", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000042', 'pape40@tests.sn', '{"nom_complet": "Pape Balayage", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000041', 'a0000000-0000-4000-8000-000000000042',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Balayage', 'dakar', true, now());
insert into public.prestations (id, prestataire_id, titre, mecanique, forme, regle_prix, prix_fcfa, champs) values
  ('e0000000-0000-4000-8000-000000000041', 'b0000000-0000-4000-8000-000000000041', 'Décoration', 'demande', 'journee', 'fixe', 10000,
   '[{"cle": "lieu", "type": "lieu", "libelle": "Lieu de l''événement"}]');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000041", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id, reponses, zone, message) values
  ('c0000000-0000-4000-8000-000000000041', 'b0000000-0000-4000-8000-000000000041', 'a0000000-0000-4000-8000-000000000041',
   current_date + 5, 'e0000000-0000-4000-8000-000000000041', '{"lieu": "Villa 77, allée du Balayage, Mermoz"}', 'Mermoz',
   'Merci de confirmer');

-- Le prestataire : tout ce qu'il peut lire, ligne par ligne, converti en texte.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000042", "role": "authenticated"}', true);
create temp table fuites (source text) on commit drop;
grant insert, select on fuites to authenticated;

do $$
declare
  rel record;
  n bigint;
begin
  for rel in
    select c.oid::regclass::text as nom
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
      and has_table_privilege('authenticated', c.oid, 'select')
  loop
    begin
      execute format('select count(*) from %s t where t::text ilike %L', rel.nom, '%allée du Balayage%') into n;
      if n > 0 then insert into fuites values (rel.nom); end if;
    exception when others then null; -- vue qui exige des paramètres de session : ignorée
    end;
  end loop;
end $$;
select is((select string_agg(source, ', ') from fuites), null,
  'avant confirmation, aucune table ni vue lisible du prestataire ne contient l''adresse');

select ok(
  (select coalesce(string_agg(x::text, ''), '') from public.mes_reservations(50, null, null) x) not ilike '%allée du Balayage%'
  and (select coalesce(string_agg(x::text, ''), '') from public.mes_conversations(30, null) x) not ilike '%allée du Balayage%'
  and (select coalesce(string_agg(x::text, ''), '') from public.mon_activite() x) not ilike '%allée du Balayage%',
  'ni dans ses listes (réservations, conversations, activité)');
select ok(
  coalesce((select string_agg(x::text, '') from public.historique_reservation('c0000000-0000-4000-8000-000000000041') x), '') not ilike '%allée du Balayage%',
  'ni dans l''historique de la réservation');
select is(public.adresse_reservation('c0000000-0000-4000-8000-000000000041'), null, 'ni par la fonction d''adresse');
select ok(
  (select lieu from public.reservations where id = 'c0000000-0000-4000-8000-000000000041') = 'Mermoz',
  'il voit la zone');

-- Confirmée : l'adresse s'ouvre au prestataire.
update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000041';
select is(public.adresse_reservation('c0000000-0000-4000-8000-000000000041'), 'Villa 77, allée du Balayage, Mermoz',
  'confirmée : le prestataire lit l''adresse');

select * from finish();
rollback;
