-- Revue externe du 28/10/2026 : PK-11, PK-12, PK-13 (report d'une réservation, lot P1-3).
--
-- PK-11 — faux conflit sur le report d'une série. L'ancienne version déplaçait les dates une à une,
-- en vérifiant chaque nouveau créneau contre l'état courant : décaler de 7 jours une série
-- hebdomadaire confirmée faisait tomber la date 1 sur l'ancienne date 2, encore occupée → refus
-- « pris ». Désormais : toutes les dates concernées sont déplacées d'un seul `update`, PUIS chaque
-- nouveau créneau est vérifié. Les anciennes places des dates déplacées sont donc libérées, les
-- réservations extérieures et les nouvelles places des autres dates de la série comptent. Un seul
-- refus annule tout (la fonction échoue, la transaction aussi) : aucune série à moitié déplacée.
--
-- PK-12 — l'acceptation ne refaisait pas tous les contrôles de la proposition. Elle les refait tous,
-- sur l'état relu sous verrou : blocage entre les parties, litige, statut, prestation déclarée,
-- urgence ou livraison, créneau d'origine commencé, date d'origine inchangée — pour chaque date
-- déplacée, pas seulement celle de la proposition.
--
-- PK-13 — ordre des verrous. La confirmation d'une série (mise à jour du statut de la première date
-- par l'API, builds distribuées comprises) prend : ligne de la première date → verrou du prestataire
-- (déclencheur `reservations_creneau`) → lignes des dates suivantes (propagation). L'acceptation
-- d'un report sur la 2e date prenait : proposition → ligne de la 2e date → verrou du prestataire :
-- les deux transactions pouvaient s'attendre l'une l'autre (interblocage détecté par Postgres, l'une
-- des deux annulée). L'acceptation verrouille maintenant TOUTES les dates de la série, dans l'ordre
-- des rangs (la première d'abord), avant le verrou du prestataire : même ordre que la confirmation.
-- Ordre commun, à tenir dans toute fonction qui touche une série :
--   1. proposition de report (le cas échéant) ;
--   2. lignes de réservation de la série, par rang croissant (une réservation seule : sa ligne) ;
--   3. verrou consultatif du prestataire `presta-reservations:<id>`.
-- Si un interblocage survenait malgré tout (chemin non prévu), il est rendu proprement : erreur
-- P0001, hint `reessayer`, rien n'est écrit ; l'appelant peut relancer.
--
-- Contrat inchangé (signature, retours, hints existants) : les écrans actuels n'ont rien à changer.
-- Nouveau hint : `reessayer` (message générique dans les écrans).

create or replace function public.repondre_report(report uuid, accepter boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.reports;
  r public.reservations;
  o public.reservations;
  presta_profil uuid;
  ecart integer;
  maintenant timestamp := now() at time zone 'Africa/Dakar';
  deplacees uuid[];
begin
  -- 1. La proposition.
  select * into p from public.reports where id = repondre_report.report for update;
  if p.id is null then
    raise exception 'Proposition introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;

  -- 2. Les lignes : toute la série par rang croissant, sinon la réservation seule.
  begin
    perform 1 from public.reservations x
     where x.id = p.reservation_id
        or x.serie_id = (select y.serie_id from public.reservations y where y.id = p.reservation_id)
     order by x.serie_rang nulls first, x.id
       for update;
  exception when deadlock_detected or lock_not_available then
    raise exception 'Réessayez dans un instant' using errcode = 'P0001', hint = 'reessayer';
  end;
  select * into r from public.reservations where id = p.reservation_id;
  select profil_id into presta_profil from public.prestataires where id = r.prestataire_id;
  if r.id is null or auth.uid() is null or auth.uid() not in (r.client_id, presta_profil) then
    raise exception 'Proposition introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if auth.uid() = p.auteur_id then
    raise exception 'C''est l''autre partie qui répond' using errcode = 'P0001', hint = 'non_autorise';
  end if;
  if p.statut <> 'proposee' then
    raise exception 'Cette proposition a déjà reçu une réponse' using errcode = 'P0001', hint = 'report_clos';
  end if;
  if p.valable_jusqu_au <= now() then
    raise exception 'Cette proposition a expiré' using errcode = 'P0001', hint = 'report_expire';
  end if;

  -- Refuser reste possible en toutes circonstances (blocage compris) : rien ne bouge.
  if not accepter then
    update public.reports set statut = 'refusee', repondu_le = now() where id = p.id;
    perform public.consigner_evenement(r.id, 'report_refuse', jsonb_build_object('nouvelle_date', p.nouvelle_date));
    perform public.notifier_report(r, p.auteur_id, 'Report refusé', 'Reschedule declined',
      'Votre proposition de report au ' || to_char(p.nouvelle_date, 'DD/MM/YYYY') || ' est refusée : la date prévue est maintenue.',
      'Your request to move to ' || to_char(p.nouvelle_date, 'DD/MM/YYYY') || ' was declined: the booked date stands.');
    return;
  end if;

  -- Tout ce qui interdisait la proposition l'interdit encore à l'acceptation (PK-12).
  if public.bloque_entre(r.client_id, presta_profil) then
    raise exception 'Vous ne pouvez plus écrire dans cette conversation' using errcode = 'P0001', hint = 'bloque';
  end if;
  if r.statut not in ('en_attente', 'confirmee') or r.etat_prestation <> 'a_venir' or r.urgence or r.hors_calendrier
     or public.litige_actif(r.id)
     or r.date_evenement <> p.ancienne_date or r.heure_debut is distinct from p.ancienne_heure then
    raise exception 'Cette réservation ne se reporte plus' using errcode = 'P0001', hint = 'report_impossible';
  end if;
  if public.debut_creneau(r) <= maintenant then
    raise exception 'Le créneau a commencé' using errcode = 'P0001', hint = 'report_trop_tard';
  end if;

  -- Les dates déplacées : celle-ci, ou celle-ci et les suivantes encore actives.
  select array_agg(x.id order by x.serie_rang nulls first, x.id) into deplacees
    from public.reservations x
   where x.id = r.id
      or (p.portee = 'suivantes' and r.serie_id is not null and x.serie_id = r.serie_id
          and x.serie_rang > r.serie_rang and x.statut in ('en_attente', 'confirmee'));
  -- Chacune doit pouvoir être reportée : pas de litige, pas de fin déclarée.
  if exists (select 1 from public.reservations x
              where x.id = any(deplacees) and (x.etat_prestation <> 'a_venir' or public.litige_actif(x.id))) then
    raise exception 'Une des dates ne se reporte plus' using errcode = 'P0001', hint = 'report_impossible';
  end if;

  -- 3. Le verrou du prestataire (le même que la confirmation).
  begin
    perform pg_advisory_xact_lock(hashtextextended('presta-reservations:' || r.prestataire_id::text, 0));
  exception when deadlock_detected or lock_not_available then
    raise exception 'Réessayez dans un instant' using errcode = 'P0001', hint = 'reessayer';
  end;

  -- PK-11 : tout déplacer d'abord, vérifier ensuite (les anciennes places sont libérées, les
  -- nouvelles se voient entre elles).
  ecart := p.nouvelle_date - p.ancienne_date;
  update public.reservations x
     set date_evenement = x.date_evenement + ecart,
         heure_debut = case when x.type_creneau = 'horaire' then p.nouvelle_heure end,
         date_fin = case when x.date_fin is not null then x.date_fin + ecart end,
         rappel_envoye_le = null
   where x.id = any(deplacees);

  for o in select * from public.reservations x where x.id = any(deplacees) order by x.serie_rang nulls first, x.id
  loop
    if not public.creneau_disponible(o.prestataire_id, o.type_creneau, o.date_evenement, o.heure_debut,
                                     o.duree_heures, o.date_fin, o.id) then
      -- L'exception annule la transaction : aucune date n'a bougé.
      raise exception 'Le nouveau créneau n''est plus disponible'
        using errcode = 'P0001', hint = 'creneau_indisponible', detail = public.motif_creneau_refuse(o);
    end if;
  end loop;

  update public.reports set statut = 'acceptee', repondu_le = now() where id = p.id;
  -- Historique certifié : sur la réservation de la proposition, et sur chaque autre date déplacée.
  perform public.consigner_evenement(r.id, 'report_accepte', jsonb_build_object(
    'ancienne_date', p.ancienne_date, 'nouvelle_date', p.nouvelle_date, 'portee', p.portee,
    'dates_deplacees', cardinality(deplacees)));
  for o in select * from public.reservations x where x.id = any(deplacees) and x.id <> r.id order by x.serie_rang
  loop
    perform public.consigner_evenement(o.id, 'report_accepte', jsonb_build_object(
      'ancienne_date', o.date_evenement - ecart, 'nouvelle_date', o.date_evenement, 'portee', p.portee));
  end loop;
  perform public.notifier_report(r, p.auteur_id, 'Report accepté', 'Reschedule accepted',
    'La réservation est déplacée au ' || to_char(p.nouvelle_date, 'DD/MM/YYYY') || '.',
    'The booking is moved to ' || to_char(p.nouvelle_date, 'DD/MM/YYYY') || '.');
end;
$$;
revoke all on function public.repondre_report(uuid, boolean) from public, anon;
grant execute on function public.repondre_report(uuid, boolean) to authenticated;
