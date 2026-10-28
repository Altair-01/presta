-- D2 (décision du 27/10/2026, docs/product/06) : statut distinct `expiree` pour une demande qui ne
-- peut plus être honorée. PRÉPARÉ, INACTIF : la tâche `expirer-demandes` ne fait rien tant que le
-- paramètre `reservation.expiration_active` vaut 0 (Paramètres → Réservations, Super Admin). Le
-- passer à 1 seulement quand plus aucune build ≤ 27 ne peut recevoir ce statut : leur écran
-- Réservations tombe sur un statut inconnu (repli ajouté dans la build 28).
--
-- Expire : une demande `en_attente` dont le créneau a commencé — horaire : l'heure de début est
-- passée ; journée, période, livraison, urgence : le premier jour est passé (même règle que
-- `motif_creneau_refuse = 'date_passee'`). Série : seules les dates passées expirent ; les suivantes
-- restent en attente, et la première encore en attente devient la tête de la série (c'est à elle
-- que le prestataire répond, et sa réponse vaut pour les suivantes).
-- Effets : prestation et clôture « annulées » (comme un refus), fil en lecture seule (fil_ouvert),
-- événement `expiree` dans l'historique certifié, notification `demande_expiree` aux deux parties.
-- L'API ne peut pas écrire ce statut (garde des réservations, inchangée).

insert into public.parametres (cle, valeur, libelle, section, minimum, maximum) values
  ('reservation.expiration_active', '0', 'Expiration automatique des demandes dépassées (0 : non, 1 : oui)', 'reservation', 0, 1)
on conflict (cle) do nothing;

alter table public.reservations drop constraint if exists reservations_statut_check;
alter table public.reservations add constraint reservations_statut_check
  check (statut in ('en_attente', 'confirmee', 'refusee', 'annulee', 'terminee', 'expiree'));

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('nouvelle_demande', 'reservation_confirmee', 'reservation_refusee', 'demande_sans_reponse',
                  'prestation_terminee', 'reservation_annulee', 'litige', 'rappel', 'prestation_declaree',
                  'validation_rappel', 'securite', 'report', 'demande_expiree'));

alter table public.evenements_reservation drop constraint if exists evenements_reservation_type_check;
alter table public.evenements_reservation add constraint evenements_reservation_type_check
  check (type in ('reprise', 'creee', 'confirmee', 'refusee', 'annulee', 'expiree', 'devis_envoye', 'devis_refuse',
                  'devis_accepte', 'prestation_declaree', 'prestation_validee', 'prestation_contestee',
                  'litige_ouvert', 'litige_clos', 'cloturee',
                  'report_propose', 'report_accepte', 'report_refuse', 'report_retire', 'report_expire'));

-- ─── Tête d'une série : la première date encore en attente ───────────────────
create or replace function public.tete_de_serie(r public.reservations)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select r.serie_id is null
      or not exists (select 1 from public.reservations x
                      where x.serie_id = r.serie_id and x.serie_rang < r.serie_rang and x.statut = 'en_attente');
$$;
revoke all on function public.tete_de_serie(public.reservations) from public, anon;
grant execute on function public.tete_de_serie(public.reservations) to authenticated, service_role;

-- La réponse à la tête (première date en attente, pas forcément la première) vaut pour les suivantes.
create or replace function public.reservations_propager_serie()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.tete_de_serie(new) then
    return new;
  end if;
  update public.reservations
     set statut = new.statut
   where serie_id = new.serie_id
     and serie_rang > new.serie_rang
     and statut = 'en_attente';
  return new;
end;
$$;
drop trigger if exists reservations_serie_propager on public.reservations;
create trigger reservations_serie_propager after update of statut on public.reservations
  for each row when (new.serie_id is not null and old.statut = 'en_attente' and new.statut in ('confirmee', 'refusee', 'annulee'))
  execute function public.reservations_propager_serie();

-- ─── Effets d'une expiration ──────────────────────────────────────────────────
-- Après `reservations_cloture_etats` (ordre alphabétique) : elle a déjà contrôlé les écritures.
create or replace function public.reservations_expiree_etats()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.statut = 'expiree' and old.statut is distinct from 'expiree' then
    new.etat_prestation := 'annulee';
    new.etat_cloture := 'annulee';
  end if;
  return new;
end;
$$;
revoke all on function public.reservations_expiree_etats() from public, anon, authenticated;
drop trigger if exists reservations_zz_expiree on public.reservations;
create trigger reservations_zz_expiree before update of statut on public.reservations
  for each row execute function public.reservations_expiree_etats();

create or replace function public.reservations_expiree_historique()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.consigner_evenement(new.id, 'expiree', jsonb_build_object('date', new.date_evenement));
  return new;
end;
$$;
revoke all on function public.reservations_expiree_historique() from public, anon, authenticated;
drop trigger if exists reservations_expiree_historique on public.reservations;
create trigger reservations_expiree_historique after update of statut on public.reservations
  for each row when (new.statut = 'expiree' and old.statut is distinct from 'expiree')
  execute function public.reservations_expiree_historique();

/** Tâche : expire les demandes dépassées — seulement si `reservation.expiration_active` vaut 1. */
create or replace function public.expirer_demandes()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  nb integer := 0;
  maintenant timestamp := now() at time zone 'Africa/Dakar';
  langue text;
  presta_profil uuid;
  entreprise text;
begin
  if public.parametre_entier('reservation.expiration_active', 0) <> 1 then
    return 0;
  end if;
  for d in
    select r.* from public.reservations r
     where r.statut = 'en_attente'
       and (r.date_evenement < maintenant::date
            or (r.type_creneau = 'horaire' and not r.hors_calendrier and r.date_evenement = maintenant::date
                and r.heure_debut <= maintenant::time))
     order by r.date_evenement
     for update skip locked
  loop
    update public.reservations set statut = 'expiree' where id = d.id;
    select p.profil_id, p.nom_entreprise into presta_profil, entreprise from public.prestataires p where p.id = d.prestataire_id;
    langue := public.langue_de(d.client_id);
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (d.client_id, 'demande_expiree',
            public.selon_langue(langue, 'Demande expirée', 'Request expired'),
            public.selon_langue(langue,
              'Votre demande à ' || entreprise || ' pour le ' || to_char(d.date_evenement, 'DD/MM/YYYY')
                || ' n''a pas reçu de réponse à temps : elle est close. Vous pouvez en faire une autre.',
              'Your request to ' || entreprise || ' for ' || to_char(d.date_evenement, 'DD/MM/YYYY')
                || ' wasn''t answered in time: it is closed. You can send another one.'),
            d.id);
    langue := public.langue_de(presta_profil);
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (presta_profil, 'demande_expiree',
            public.selon_langue(langue, 'Demande expirée', 'Request expired'),
            public.selon_langue(langue,
              'La demande de ' || public.nom_client(d.client_id) || ' pour le ' || to_char(d.date_evenement, 'DD/MM/YYYY')
                || ' a expiré sans réponse.',
              'The request from ' || public.nom_client(d.client_id) || ' for ' || to_char(d.date_evenement, 'DD/MM/YYYY')
                || ' expired without a reply.'),
            d.id);
    nb := nb + 1;
  end loop;
  return nb;
end;
$$;
revoke all on function public.expirer_demandes() from public, anon, authenticated;

select cron.unschedule('expirer-demandes') where exists (select 1 from cron.job where jobname = 'expirer-demandes');
select cron.schedule('expirer-demandes', '10 * * * *', 'select public.expirer_demandes()');

-- ─── La tête d'une série, dans le tableau de bord et les relances ────────────
create or replace function public.mon_activite()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  presta uuid;
  maintenant timestamp := now() at time zone 'Africa/Dakar';
  aujourdhui date := (now() at time zone 'Africa/Dakar')::date;
begin
  select id into presta from public.prestataires where profil_id = auth.uid();
  if presta is null then
    return null;
  end if;

  return (
    with miennes as (
      select r.* from public.reservations r where r.prestataire_id = presta
    ),
    -- Demandes à répondre : la première date d'une série, et pas une demande dont le créneau a
    -- commencé (elle ne se confirme plus : demandeDepassee côté écrans).
    a_repondre as (
      select m.* from miennes m
       where m.statut = 'en_attente' and public.tete_de_serie(m)
         and (m.hors_calendrier or m.date_evenement > aujourdhui
              or (m.date_evenement = aujourdhui and (m.type_creneau <> 'horaire' or m.heure_debut > maintenant::time)))
         and not exists (select 1 from public.propositions p where p.reservation_id = m.id and p.statut = 'envoyee'
                                                                and p.valable_jusqu_au > now())
    ),
    du_jour as (
      select m.* from miennes m
       where m.statut = 'confirmee' and m.date_evenement <= aujourdhui
         and coalesce(m.date_fin, m.date_evenement) >= aujourdhui
    ),
    a_venir as (
      select m.* from miennes m
       where m.statut = 'confirmee' and m.date_evenement > aujourdhui and m.date_evenement <= aujourdhui + 7
    ),
    devis as (
      select m::public.reservations as resa, p.total_fcfa, p.valable_jusqu_au from miennes m
        join public.propositions p on p.reservation_id = m.id
       where m.statut = 'en_attente' and p.statut = 'envoyee' and p.valable_jusqu_au > now()
    ),
    -- À déclarer terminées (dès le jour de la prestation), ou déclarées et en attente du client.
    clotures as (
      select m.* from miennes m
       where (m.statut = 'confirmee' and m.etat_prestation = 'a_venir' and m.date_evenement <= aujourdhui)
          or m.etat_prestation = 'declaree_terminee'
    ),
    litiges_ouverts as (
      select m::public.reservations as resa, l.id as litige_id, l.statut as litige_statut from miennes m
        join public.litiges l on l.reservation_id = m.id
       where l.statut in ('ouvert', 'en_examen', 'attente_infos')
    )
    select jsonb_build_object(
      'a_repondre', jsonb_build_object(
        'nombre', (select count(*) from a_repondre),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x) order by x.reponse_attendue_avant)
                                from (select * from a_repondre order by reponse_attendue_avant limit 5) x), '[]')),
      'aujourdhui', jsonb_build_object(
        'nombre', (select count(*) from du_jour),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x) order by x.heure_debut nulls first)
                                from (select * from du_jour order by heure_debut nulls first limit 5) x), '[]')),
      'a_venir', jsonb_build_object(
        'nombre', (select count(*) from a_venir),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x) order by x.date_evenement, x.heure_debut nulls first)
                                from (select * from a_venir order by date_evenement, heure_debut nulls first limit 5) x), '[]')),
      'devis', jsonb_build_object(
        'nombre', (select count(*) from devis),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x.resa) || jsonb_build_object('total_fcfa', x.total_fcfa,
                                                 'valable_jusqu_au', x.valable_jusqu_au) order by x.valable_jusqu_au)
                                from (select * from devis order by valable_jusqu_au limit 5) x), '[]')),
      'clotures', jsonb_build_object(
        'nombre', (select count(*) from clotures),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x) order by x.date_evenement)
                                from (select * from clotures order by date_evenement limit 5) x), '[]')),
      'litiges', jsonb_build_object(
        'nombre', (select count(*) from litiges_ouverts),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x.resa) || jsonb_build_object('litige_id', x.litige_id,
                                                 'litige_statut', x.litige_statut) order by (x.resa).date_evenement)
                                from (select * from litiges_ouverts order by (resa).date_evenement limit 5) x), '[]'))
    )
  );
end;
$$;

create or replace function public.relancer_prestataires()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  nb integer := 0;
  langue text;
  delai integer := public.parametre_entier('reservation.delai_reponse_heures', 48);
begin
  for d in
    select r.id, r.client_id, p.profil_id, r.reponse_attendue_avant, r.date_evenement,
           (r.reponse_attendue_avant <= now()) as echue,
           rl.avant_echeance_le, rl.a_echeance_le
      from public.reservations r
      join public.prestataires p on p.id = r.prestataire_id
      left join public.relances_demandes rl on rl.reservation_id = r.id
     where r.statut = 'en_attente'
       and public.tete_de_serie(r)
       and r.reponse_attendue_avant < now() + interval '12 hours'
       -- À la mise en route, pas de relance pour une échéance passée depuis plus d'un jour.
       and r.reponse_attendue_avant > now() - interval '1 day'
       -- Une date passée ne se confirme plus : rien à relancer.
       and r.date_evenement >= (now() at time zone 'Africa/Dakar')::date
       and not exists (select 1 from public.propositions pr where pr.reservation_id = r.id)
       and (case when r.reponse_attendue_avant <= now() then rl.a_echeance_le is null
                 else rl.avant_echeance_le is null end)
     for update of r skip locked
  loop
    langue := public.langue_de(d.profil_id);
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (d.profil_id, 'nouvelle_demande',
            case when d.echue then public.selon_langue(langue, 'Demande sans réponse', 'Request without reply')
                 else public.selon_langue(langue, 'Demande à traiter', 'Request to answer') end,
            case when d.echue then public.selon_langue(langue,
                   'Le délai de ' || delai || ' h est passé : ' || public.nom_client(d.client_id)
                     || ' et l''équipe en sont prévenus. Vous pouvez encore confirmer ou refuser.',
                   'The ' || delai || ' h deadline has passed: ' || public.nom_client(d.client_id)
                     || ' and the team have been told. You can still accept or decline.')
                 else public.selon_langue(langue,
                   public.nom_client(d.client_id) || ' attend votre réponse avant le '
                     || to_char(d.reponse_attendue_avant at time zone 'Africa/Dakar', 'DD/MM à HH24"h"MI') || '.',
                   public.nom_client(d.client_id) || ' is waiting for your reply before '
                     || public.jour_court((d.reponse_attendue_avant at time zone 'Africa/Dakar')::date, 'en') || ', '
                     || to_char(d.reponse_attendue_avant at time zone 'Africa/Dakar', 'HH24:MI') || '.') end,
            d.id);
    insert into public.relances_demandes (reservation_id, avant_echeance_le, a_echeance_le)
    values (d.id, case when d.echue then null else now() end, case when d.echue then now() end)
    on conflict (reservation_id) do update
      set avant_echeance_le = coalesce(relances_demandes.avant_echeance_le, excluded.avant_echeance_le),
          a_echeance_le = coalesce(relances_demandes.a_echeance_le, excluded.a_echeance_le);
    nb := nb + 1;
  end loop;
  return nb;
end;
$$;
