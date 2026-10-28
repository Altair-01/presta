-- Audit fonctionnel du 27/10/2026, lots P0-2 et P0-3 (docs/product).
--
-- P0-2. Confirmer une demande dont le créneau a commencé échouait sur « Ce créneau est déjà confirmé
-- pour une autre réservation » : faux. Le refus dit désormais pourquoi (`detail` : `date_passee`,
-- `ferme`, `pris`), sous le même `hint` qu'avant (`creneau_indisponible`) pour les builds distribuées.
-- Aucune règle ne change : la demande reste en attente, comme le veut la règle des 48 h.
--
-- P0-3. À l'échéance de réponse, seuls le client et l'équipe étaient prévenus. Le prestataire, seul à
-- pouvoir répondre, reçoit maintenant un rappel quand il reste 12 h au plus, puis une notification à
-- l'échéance — type `nouvelle_demande` (catégorie « Demandes » : sa préférence s'applique, et les
-- applications savent l'ouvrir). Une fois chacun, jamais pour une demande à date passée, ni quand un
-- devis est déjà envoyé.

-- ─── P0-2 : motif du refus ────────────────────────────────────────────────────
/** Le créneau tient-il dans les horaires du prestataire (sans compter les réservations) ? */
create or replace function public.creneau_dans_les_horaires(presta uuid, type_creneau text, date_debut date,
                                                            heure_debut time, duree_heures numeric, date_fin date)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  jour date;
  v_debut int;
  v_fin int;
begin
  for jour in select generate_series(date_debut, coalesce(date_fin, date_debut), interval '1 day')::date loop
    if type_creneau = 'horaire' then
      v_debut := (extract(epoch from heure_debut) / 60)::int;
      v_fin := v_debut + (duree_heures * 60)::int;
      if not exists (select 1 from public.ouvertures_du_jour(presta, jour) o where o.debut <= v_debut and o.fin >= v_fin) then
        return false;
      end if;
    elsif not exists (select 1 from public.ouvertures_du_jour(presta, jour)) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;
revoke all on function public.creneau_dans_les_horaires(uuid, text, date, time, numeric, date) from public, anon, authenticated;

/** Pourquoi `creneau_disponible` refuse : date passée, hors des horaires, ou déjà pris. */
create or replace function public.motif_creneau_refuse(r public.reservations)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  maintenant timestamp := now() at time zone 'Africa/Dakar';
begin
  if r.date_evenement < maintenant::date
     or (r.type_creneau = 'horaire' and r.date_evenement = maintenant::date and r.heure_debut <= maintenant::time) then
    return 'date_passee';
  end if;
  if not public.creneau_dans_les_horaires(r.prestataire_id, r.type_creneau, r.date_evenement,
                                          r.heure_debut, r.duree_heures, r.date_fin) then
    return 'ferme';
  end if;
  return 'pris';
end;
$$;
revoke all on function public.motif_creneau_refuse(public.reservations) from public, anon, authenticated;
-- Le déclencheur de vérification s'exécute aux droits de qui écrit : il doit pouvoir l'appeler (elle ne
-- dit que ce que le calendrier public dit déjà).
grant execute on function public.motif_creneau_refuse(public.reservations) to authenticated;

create or replace function public.reservations_verifier_creneau()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  motif text;
begin
  if tg_op = 'INSERT' or (new.statut = 'confirmee' and old.statut is distinct from 'confirmee') then
    perform pg_advisory_xact_lock(hashtextextended('presta-reservations:' || new.prestataire_id::text, 0));
  end if;
  if new.hors_calendrier then
    if tg_op = 'INSERT' and new.date_evenement < current_date then
      raise exception 'Cette date est passée'
        using errcode = 'P0001', hint = 'creneau_indisponible', detail = 'date_passee';
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if not public.creneau_disponible(new.prestataire_id, new.type_creneau, new.date_evenement,
                                     new.heure_debut, new.duree_heures, new.date_fin) then
      raise exception 'Ce créneau n''est pas disponible chez ce prestataire'
        using errcode = 'P0001', hint = 'creneau_indisponible', detail = public.motif_creneau_refuse(new);
    end if;
  elsif new.statut = 'confirmee' and old.statut is distinct from 'confirmee' then
    if not public.creneau_disponible(new.prestataire_id, new.type_creneau, new.date_evenement,
                                     new.heure_debut, new.duree_heures, new.date_fin, new.id) then
      motif := public.motif_creneau_refuse(new);
      raise exception '%', case motif
          when 'date_passee' then 'La date de cette demande est passée'
          when 'ferme' then 'Ce créneau est en dehors des horaires du prestataire'
          else 'Ce créneau est déjà confirmé pour une autre réservation'
        end
        using errcode = 'P0001', hint = 'creneau_indisponible', detail = motif;
    end if;
  end if;
  return new;
end;
$$;

-- ─── P0-3 : relance du prestataire ────────────────────────────────────────────
-- Hors de `reservations` : le déclencheur de garde n'a pas à connaître ces dates, et personne
-- d'autre que le serveur ne les lit ni ne les écrit.
create table if not exists public.relances_demandes (
  reservation_id uuid primary key references public.reservations (id) on delete cascade,
  avant_echeance_le timestamptz,
  a_echeance_le timestamptz
);
comment on table public.relances_demandes is
  'Relances envoyées au prestataire pour une demande sans réponse (tâche relancer-prestataires).';
alter table public.relances_demandes enable row level security;
revoke all on public.relances_demandes from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.relances_demandes to service_role;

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
       and coalesce(r.serie_rang, 1) = 1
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
revoke all on function public.relancer_prestataires() from public, anon, authenticated;

select cron.unschedule('relancer-prestataires') where exists (select 1 from cron.job where jobname = 'relancer-prestataires');
select cron.schedule('relancer-prestataires', '*/15 * * * *', 'select public.relancer_prestataires()');
