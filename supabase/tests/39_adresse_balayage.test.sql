-- D4, balayage (05/11/2026, revue de la PR #32) : avant confirmation, l'adresse précise du client
-- n'apparaît dans aucune des **tables et vues du schéma `public` que le rôle `authenticated` peut
-- lire** (lues ligne par ligne sous les règles d'accès du prestataire), ni dans **quatre fonctions
-- de lecture** (`mes_reservations`, `mes_conversations`, `mon_activite`, `historique_reservation`),
-- ni par `adresse_reservation`. Ce n'est pas un balayage de toutes les fonctions (RPC) : les autres
-- ne sont pas appelées ici. Base locale uniquement ; la production n'est pas vérifiée par ce test.
-- Une relation qui ne peut pas être lue fait échouer le test (aucune erreur ignorée) ; une
-- contre-épreuve vérifie que le balayage signale bien une lecture en erreur. Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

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

-- Balayage : chaque relation lisible, ligne par ligne, convertie en texte. Rien n'est ignoré : une
-- lecture en erreur est notée avec son message, et fait échouer le test.
reset role;
create function pg_temp.balayer(motif text)
returns table (relation text, resultat text) language plpgsql as $$
declare
  rel record;
  n bigint;
begin
  for rel in
    select c.oid::regclass::text as nom
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
      and has_table_privilege('authenticated', c.oid, 'select')
    order by 1
  loop
    begin
      execute format('select count(*) from %s t where t::text ilike %L', rel.nom, '%' || motif || '%') into n;
      relation := rel.nom; resultat := case when n > 0 then 'fuite' else 'lue' end;
    exception when others then
      relation := rel.nom; resultat := 'erreur : ' || sqlerrm;
    end;
    return next;
  end loop;
end $$;
create temp table balayage on commit drop as select * from pg_temp.balayer('') where false;
grant all on balayage to authenticated;

-- Le prestataire.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000042", "role": "authenticated"}', true);
set local role authenticated;
insert into balayage select * from pg_temp.balayer('allée du Balayage');
select diag('relations lues : ' || (select count(*) from balayage) || ' — ' || (select string_agg(relation, ', ') from balayage));

select is((select string_agg(relation || ' (' || resultat || ')', ', ') from balayage where resultat like 'erreur%'), null,
  'toutes les relations lisibles ont été lues, sans erreur');
select is((select string_agg(relation, ', ') from balayage where resultat = 'fuite'), null,
  'avant confirmation, aucune de ces tables ou vues ne contient l''adresse');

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

-- Contre-épreuve : une vue lisible dont la lecture échoue est signalée, pas tue.
reset role;
create view public.zz_contre_epreuve_balayage as select 1 / 0 as x;
grant select on public.zz_contre_epreuve_balayage to authenticated;
set local role authenticated;
select is((select resultat from pg_temp.balayer('allée du Balayage') where relation = 'zz_contre_epreuve_balayage'),
  'erreur : division by zero', 'contre-épreuve : une lecture en erreur est signalée');
reset role;
drop view public.zz_contre_epreuve_balayage;
set local role authenticated;

-- Confirmée : l'adresse s'ouvre au prestataire.
update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000041';
select is(public.adresse_reservation('c0000000-0000-4000-8000-000000000041'), 'Villa 77, allée du Balayage, Mermoz',
  'confirmée : le prestataire lit l''adresse');

select * from finish();
rollback;
