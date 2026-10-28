-- Revue GitHub du 28/10/2026 sur la PR #7 (D2) : PK-18, PK-19, PK-20.
--
-- PK-18 — la tête d'une série se déduisait, dans les écrans, des réservations chargées (pages de 50) :
-- une 2e date chargée sans la 1re (page suivante) passait pour la tête et recevait « Confirmer ».
--   * Les écrans lisent désormais `tete_de_serie`, colonne calculée par le serveur sur toute la série
--     (fonction `tete_de_serie(reservations)`, exposée par l'API) ; la règle locale ne sert plus que de
--     repli.
--   * Le serveur refuse de confirmer ou refuser une date d'une série qui n'est pas sa tête (hint
--     `pas_tete_de_serie`). Seule la propagation de la réponse à la tête écrit les dates suivantes
--     (drapeau de transaction `presta.propagation`). L'équipe et les tâches (sans `auth.uid()`) ne
--     sont pas concernées. Builds ≤ 27 : elles répondent à la 1re date, qui est la tête tant que D2
--     reste inactif.
--
-- PK-19 — une seule règle « demande dépassée », `demande_depassee(r)`, partagée par la confirmation
-- (PK-15), l'expiration, « Mon activité » et les relances, et par `demandeDepassee()` dans les écrans :
--   * hors calendrier (livraison, urgence) : son dernier jour (`date_fin`, sinon la date) est passé ;
--   * sinon : la date est passée, ou, pour un horaire du jour, l'heure de début est atteinte.
-- Jour et heure de Dakar.
--
-- PK-20 — politique retenue : l'échéance de réponse est celle de la DEMANDE (48 h depuis l'envoi,
-- toutes les dates d'une série la partagent) ; on ne la remet pas à zéro quand une date expire —
-- ce serait prolonger arbitrairement un délai déjà écoulé. Mais quand la tête expire et que la
-- série continue, le prestataire est prévenu (notification `nouvelle_demande`, connue de toutes les
-- builds) de la nouvelle date à traiter ; « Mon activité » la montre en tête (échéance la plus ancienne)
-- et les relances l'ignorent si son échéance est passée depuis plus d'un jour, comme toute demande.

create or replace function public.demande_depassee(r public.reservations)
returns boolean
language sql
stable
set search_path = public
set timezone = 'Africa/Dakar'
as $$
  select case
    when r.hors_calendrier then coalesce(r.date_fin, r.date_evenement) < (now() at time zone 'Africa/Dakar')::date
    else r.date_evenement < (now() at time zone 'Africa/Dakar')::date
      or (r.type_creneau = 'horaire' and r.date_evenement = (now() at time zone 'Africa/Dakar')::date
          and r.heure_debut <= (now() at time zone 'Africa/Dakar')::time)
  end;
$$;
revoke all on function public.demande_depassee(public.reservations) from public, anon;
grant execute on function public.demande_depassee(public.reservations) to authenticated, service_role;

-- ─── PK-18 : seule la tête se confirme ou se refuse ──────────────────────────
create or replace function public.reservations_controle_tete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and new.serie_id is not null
     and old.statut = 'en_attente' and new.statut in ('confirmee', 'refusee')
     and coalesce(current_setting('presta.propagation', true), '') <> '1'
     and not public.tete_de_serie(old) then
    raise exception 'Répondez à la première date encore en attente de cette série'
      using errcode = 'P0001', hint = 'pas_tete_de_serie';
  end if;
  return new;
end;
$$;
revoke all on function public.reservations_controle_tete() from public, anon, authenticated;
drop trigger if exists reservations_c_tete on public.reservations;
create trigger reservations_c_tete before update of statut on public.reservations
  for each row execute function public.reservations_controle_tete();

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
  -- Les dates suivantes ne sont pas des têtes : le contrôle `reservations_c_tete` les laisse passer.
  perform set_config('presta.propagation', '1', true);
  update public.reservations
     set statut = new.statut
   where serie_id = new.serie_id
     and serie_rang > new.serie_rang
     and statut = 'en_attente';
  perform set_config('presta.propagation', '', true);
  return new;
end;
$$;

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
  suite public.reservations;
begin
  if public.parametre_entier('reservation.expiration_active', 0) <> 1 then
    return 0;
  end if;
  for d in
    select r.* from public.reservations r
     where r.statut = 'en_attente' and public.demande_depassee(r)
     order by r.date_evenement, r.serie_rang nulls first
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
    -- PK-20 : la série continue — la prochaine date en attente devient la tête ; le prestataire en
    -- est prévenu (son échéance, celle de la demande, ne change pas).
    if d.serie_id is not null then
      select x.* into suite from public.reservations x
       where x.serie_id = d.serie_id and x.serie_rang > d.serie_rang and x.statut = 'en_attente'
         and not public.demande_depassee(x)
       order by x.serie_rang limit 1;
      if suite.id is not null and public.tete_de_serie(suite) then
        insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
        values (presta_profil, 'nouvelle_demande',
                public.selon_langue(langue, 'La série continue', 'The series continues'),
                public.selon_langue(langue,
                  'Rappel : la demande de série de ' || public.nom_client(d.client_id) || ' attend toujours votre réponse ; '
                    || 'prochaine date le ' || to_char(suite.date_evenement, 'DD/MM/YYYY') || '. Le délai de réponse de la demande ne change pas.',
                  'Reminder: ' || public.nom_client(d.client_id) || '''s series request is still waiting for your reply; '
                    || 'next date ' || to_char(suite.date_evenement, 'DD/MM/YYYY') || '. The request''s reply deadline is unchanged.'),
                suite.id);
      end if;
      suite := null;
    end if;
    nb := nb + 1;
  end loop;
  return nb;
end;
$$;

create or replace function public.mon_activite()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  presta uuid;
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
    -- Demandes à répondre : la tête d'une série, et pas une demande dépassée (règle unique
    -- `demande_depassee`, la même que la confirmation et l'expiration ; PK-19).
    a_repondre as (
      select m.* from miennes m
       where m.statut = 'en_attente' and public.tete_de_serie(m) and not public.demande_depassee(m)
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
       -- Une demande dépassée ne se confirme plus : rien à relancer.
       and not public.demande_depassee(r)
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

-- Le jour de Dakar, quelle que soit la session (règle du hotfix, 20261028150700).
alter function public.relancer_prestataires() set timezone = 'Africa/Dakar';
alter function public.mon_activite() set timezone = 'Africa/Dakar';
alter function public.expirer_demandes() set timezone = 'Africa/Dakar';
