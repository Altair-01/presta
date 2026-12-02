-- Horaires par défaut (08:00–20:00) et jours de fermeture pour les livraisons (07/11/2026).
-- Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',   '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@tests.sn',  '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000004', 'fatou@tests.sn', '{"nom_complet": "Fatou Test", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now()),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000004',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Fatou', 'dakar', true, now());
-- Pape : aucun horaire. Fatou : du lundi au vendredi, 09:00–18:00, et une robe livrée à une date.
insert into public.disponibilites_hebdo (prestataire_id, jour_semaine, heure_debut, heure_fin)
  select 'b0000000-0000-4000-8000-000000000002', j, '09:00', '18:00' from generate_series(1, 5) j;
insert into public.prestations (id, prestataire_id, titre, mecanique, forme, regle_prix, prix_fcfa, accepte_recurrence) values
  ('e0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'Robe', 'demande', 'delai', 'fixe', 8000, false),
  ('e0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'Ourlet', 'demande', 'delai', 'fixe', 3000, false);
update public.parametres set valeur = '50' where cle = 'reservation.demandes_en_attente_max';

-- Dimanche et lundi d'au moins une semaine (jamais aujourd'hui).
create function pg_temp.dimanche() returns date language sql as $$
  select current_date + (14 - extract(isodow from current_date))::int;
$$;
grant execute on function pg_temp.dimanche() to authenticated;

create temporary table motifs (cas text, motif text) on commit drop;
grant all on motifs to authenticated;
-- Essaie une demande ; garde « hint/detail » de l'erreur, ou « ok ».
create function pg_temp.demander(cas text, presta uuid, jour date, prestation uuid, type_creneau text, heure time)
returns void language plpgsql as $$
begin
  insert into public.reservations (prestataire_id, client_id, date_evenement, prestation_id, type_creneau, heure_debut, duree_heures)
  values (presta, 'a0000000-0000-4000-8000-000000000001', jour, prestation, type_creneau, heure,
          case when type_creneau = 'horaire' then 1 end);
  insert into motifs values (cas, 'ok');
exception when others then
  declare h text; d text;
  begin
    get stacked diagnostics h = pg_exception_hint, d = pg_exception_detail;
    insert into motifs values (cas, coalesce(h, sqlerrm) || coalesce('/' || nullif(d, ''), ''));
  end;
end;
$$;
grant execute on function pg_temp.demander(text, uuid, date, uuid, text, time) to authenticated;

-- ─── Paramètres ───────────────────────────────────────────────────────────────
select is((select valeur #>> '{}' from public.parametres where cle = 'disponibilites.ouverture_defaut'), '480', 'ouverture par défaut : 08:00');
select is((select valeur #>> '{}' from public.parametres where cle = 'disponibilites.fermeture_defaut'), '1200', 'fermeture par défaut : 20:00');

-- ─── Sans horaires : la plage supposée, plus toute la journée ─────────────────
select results_eq($$ select debut, fin from public.ouvertures_du_jour('b0000000-0000-4000-8000-000000000001', pg_temp.dimanche()) $$,
  $$ values (480, 1200) $$, 'sans semaine type : 08:00–20:00, dimanche compris');
select is((select ouvertures from public.calendrier_prestataire('b0000000-0000-4000-8000-000000000001', pg_temp.dimanche(), pg_temp.dimanche())),
  '[[480, 1200]]'::jsonb, 'le calendrier rend la plage supposée');
select is((select horaires_publies from public.calendrier_prestataire('b0000000-0000-4000-8000-000000000001', pg_temp.dimanche(), pg_temp.dimanche())),
  false, 'le jour reste « À confirmer »');

insert into public.disponibilites (prestataire_id, date, disponible) values
  ('b0000000-0000-4000-8000-000000000002', pg_temp.dimanche() + 7, true);
select results_eq($$ select debut, fin from public.ouvertures_du_jour('b0000000-0000-4000-8000-000000000002', pg_temp.dimanche() + 7) $$,
  $$ values (480, 1200) $$, 'exception « ouvert » sans heures : la plage supposée');

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select pg_temp.demander('22 h', 'b0000000-0000-4000-8000-000000000001', pg_temp.dimanche(), null, 'horaire', '22:00');
select pg_temp.demander('19 h 30', 'b0000000-0000-4000-8000-000000000001', pg_temp.dimanche(), null, 'horaire', '19:30');
select pg_temp.demander('10 h', 'b0000000-0000-4000-8000-000000000001', pg_temp.dimanche(), null, 'horaire', '10:00');
select pg_temp.demander('journée', 'b0000000-0000-4000-8000-000000000001', pg_temp.dimanche() + 1, null, 'journee', null);
reset role;
select is((select motif from motifs where cas = '22 h'), 'creneau_indisponible/ferme', 'sans horaires, un rendez-vous à 22 h est refusé');
select is((select motif from motifs where cas = '19 h 30'), 'creneau_indisponible/ferme', 'une heure qui déborde 20:00 est refusée');
select is((select motif from motifs where cas = '10 h'), 'ok', 'un rendez-vous à 10 h passe');
select is((select motif from motifs where cas = 'journée'), 'ok', 'une journée entière passe');

-- L'équipe déplace la plage : la règle suit, sans déploiement.
update public.parametres set valeur = '360' where cle = 'disponibilites.ouverture_defaut';
update public.parametres set valeur = '1380' where cle = 'disponibilites.fermeture_defaut';
select results_eq($$ select debut, fin from public.ouvertures_du_jour('b0000000-0000-4000-8000-000000000001', pg_temp.dimanche()) $$,
  $$ values (360, 1380) $$, 'la plage suit les paramètres');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select pg_temp.demander('22 h élargi', 'b0000000-0000-4000-8000-000000000001', pg_temp.dimanche() + 7, null, 'horaire', '22:00');
reset role;
select is((select motif from motifs where cas = '22 h élargi'), 'ok', 'plage élargie à 23:00 : 22 h passe');
-- Paramètres incohérents (ouverture après fermeture) : repli sur 08:00–20:00.
update public.parametres set valeur = '1300' where cle = 'disponibilites.ouverture_defaut';
update public.parametres set valeur = '600' where cle = 'disponibilites.fermeture_defaut';
select results_eq($$ select debut, fin from public.ouvertures_du_jour('b0000000-0000-4000-8000-000000000001', pg_temp.dimanche()) $$,
  $$ values (480, 1200) $$, 'paramètres incohérents : repli sur 08:00–20:00');
update public.parametres set valeur = '480' where cle = 'disponibilites.ouverture_defaut';
update public.parametres set valeur = '1200' where cle = 'disponibilites.fermeture_defaut';

-- ─── Livraison : un jour fermé ne se choisit pas ──────────────────────────────
insert into public.disponibilites (prestataire_id, date, disponible) values
  ('b0000000-0000-4000-8000-000000000002', pg_temp.dimanche() + 3, false);
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select pg_temp.demander('livraison dimanche', 'b0000000-0000-4000-8000-000000000002', pg_temp.dimanche(), 'e0000000-0000-4000-8000-000000000002', 'journee', null);
select pg_temp.demander('livraison lundi', 'b0000000-0000-4000-8000-000000000002', pg_temp.dimanche() + 1, 'e0000000-0000-4000-8000-000000000002', 'journee', null);
select pg_temp.demander('livraison congé', 'b0000000-0000-4000-8000-000000000002', pg_temp.dimanche() + 3, 'e0000000-0000-4000-8000-000000000002', 'journee', null);
select pg_temp.demander('livraison ouverte exceptionnellement', 'b0000000-0000-4000-8000-000000000002', pg_temp.dimanche() + 7, 'e0000000-0000-4000-8000-000000000002', 'journee', null);
select pg_temp.demander('livraison sans horaires', 'b0000000-0000-4000-8000-000000000001', pg_temp.dimanche(), 'e0000000-0000-4000-8000-000000000003', 'journee', null);
select pg_temp.demander('deuxième livraison même jour', 'b0000000-0000-4000-8000-000000000002', pg_temp.dimanche() + 1, 'e0000000-0000-4000-8000-000000000002', 'journee', null);
reset role;
select is((select motif from motifs where cas = 'livraison dimanche'), 'creneau_indisponible/ferme', 'livraison un dimanche (fermé) : refusée');
select is((select motif from motifs where cas = 'livraison lundi'), 'ok', 'livraison un lundi (ouvert) : acceptée');
select is((select motif from motifs where cas = 'livraison congé'), 'creneau_indisponible/ferme', 'livraison un jour de congé : refusée');
select is((select motif from motifs where cas = 'livraison ouverte exceptionnellement'), 'ok', 'livraison un dimanche ouvert par exception : acceptée');
select is((select motif from motifs where cas = 'livraison sans horaires'), 'ok', 'sans horaires, tout jour à venir reste ouvert');
select is((select motif from motifs where cas = 'deuxième livraison même jour'), 'ok', 'une livraison n''occupe pas le jour');

-- ─── Droits ───────────────────────────────────────────────────────────────────
select ok(not has_function_privilege('anon', 'public.jour_ouvert(uuid, date)', 'execute')
          and not has_function_privilege('authenticated', 'public.plage_par_defaut()', 'execute'),
  'fonctions internes fermées à l''API');

select * from finish();
rollback;
