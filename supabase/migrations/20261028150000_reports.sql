-- Lot P1-3 (décision D5, docs/product/06) : report bilatéral d'une réservation.
--
-- Le client ou le prestataire propose un autre créneau ; rien ne change tant que l'autre partie n'a
-- pas accepté. À l'acceptation, le nouveau créneau est revérifié sous le verrou du prestataire (le
-- même que la confirmation), puis la réservation est déplacée. Chaque étape va dans l'historique
-- certifié (`evenements_reservation`) et chaque partie est prévenue.
--
-- Règles (réglables sans déploiement, Paramètres → Réservations) :
--   * une seule proposition en cours par réservation ;
--   * pas de report une fois le créneau commencé, ni pendant un litige, ni sur une urgence, ni
--     après la déclaration de fin ; ni entre deux personnes qui se sont bloquées ;
--   * `report.max_par_reservation` reports acceptés au plus (2) ;
--   * préavis `report.preavis_heures` (24 h ; un métier peut le fixer dans son modèle,
--     `report_preavis_heures`) : en deçà, la proposition reste possible mais est marquée « tardive » ;
--   * une proposition expire après `report.validite_heures` (48 h), et jamais après le début du
--     créneau d'origine ;
--   * série : « cette date » ou « cette date et les suivantes » (décalées d'autant de jours).
-- Le type de créneau et la durée ne changent pas : on déplace, on ne redéfinit pas la prestation.
--
-- Builds distribuées : elles voient la réservation à sa nouvelle date ; la notification de type
-- `report` leur est inconnue et prend la couleur de repli (depuis la build 11).

insert into public.parametres (cle, valeur, libelle, section, minimum, maximum) values
  ('report.preavis_heures', '24', 'Préavis d''un report (heures avant le début du créneau)', 'reservation', 0, 336),
  ('report.max_par_reservation', '2', 'Reports acceptés au plus par réservation', 'reservation', 0, 10),
  ('report.validite_heures', '48', 'Durée de validité d''une proposition de report (heures)', 'reservation', 1, 336)
on conflict (cle) do nothing;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('nouvelle_demande', 'reservation_confirmee', 'reservation_refusee', 'demande_sans_reponse',
                  'prestation_terminee', 'reservation_annulee', 'litige', 'rappel', 'prestation_declaree',
                  'validation_rappel', 'securite', 'report'));

alter table public.evenements_reservation drop constraint if exists evenements_reservation_type_check;
alter table public.evenements_reservation add constraint evenements_reservation_type_check
  check (type in ('reprise', 'creee', 'confirmee', 'refusee', 'annulee', 'devis_envoye', 'devis_refuse',
                  'devis_accepte', 'prestation_declaree', 'prestation_validee', 'prestation_contestee',
                  'litige_ouvert', 'litige_clos', 'cloturee',
                  'report_propose', 'report_accepte', 'report_refuse', 'report_retire', 'report_expire'));

-- ─── Propositions de report ───────────────────────────────────────────────────
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  auteur_id uuid references public.profils (id) on delete set null,
  propose_par text not null check (propose_par in ('client', 'prestataire')),
  portee text not null default 'occurrence' check (portee in ('occurrence', 'suivantes')),
  ancienne_date date not null,
  ancienne_heure time,
  nouvelle_date date not null,
  nouvelle_heure time,
  message text check (message is null or char_length(message) <= 500),
  tardif boolean not null default false,
  statut text not null default 'proposee' check (statut in ('proposee', 'acceptee', 'refusee', 'retiree', 'expiree')),
  valable_jusqu_au timestamptz not null,
  cree_le timestamptz not null default now(),
  repondu_le timestamptz
);
create unique index if not exists reports_un_en_cours on public.reports (reservation_id) where statut = 'proposee';
create index if not exists reports_reservation_idx on public.reports (reservation_id, cree_le desc);
create index if not exists reports_expiration_idx on public.reports (valable_jusqu_au) where statut = 'proposee';
comment on table public.reports is
  'Propositions de report d''une réservation (D5) : écrites et tranchées par les fonctions proposer_report, repondre_report, retirer_report.';

alter table public.reports enable row level security;
revoke all on public.reports from public, anon, authenticated, service_role;
grant select on public.reports to authenticated;
grant select, insert, update, delete on public.reports to service_role;

drop policy if exists reports_lecture on public.reports;
create policy reports_lecture on public.reports for select to authenticated
  using (exists (select 1 from public.reservations r
                  where r.id = reports.reservation_id
                    and (r.client_id = auth.uid()
                         or exists (select 1 from public.prestataires p where p.id = r.prestataire_id and p.profil_id = auth.uid())
                         or public.a_la_permission('bookings.read'))));

/** Début du créneau d'une réservation, heure de Dakar. */
create or replace function public.debut_creneau(r public.reservations)
returns timestamp
language sql
immutable
set search_path = public
as $$
  select r.date_evenement + coalesce(r.heure_debut, time '00:00');
$$;

/** Préavis d'un report pour cette réservation : celui du métier, sinon le paramètre. */
create or replace function public.preavis_report(r public.reservations)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select nullif(m.gabarit ->> 'report_preavis_heures', '')::int
       from public.prestataires p join public.categories m on m.id = p.category_id
      where p.id = r.prestataire_id),
    public.parametre_entier('report.preavis_heures', 24));
$$;
revoke all on function public.preavis_report(public.reservations) from public, anon, authenticated;

/** Notifie l'autre partie d'un report (ou l'auteur d'une réponse), dans sa langue. */
create or replace function public.notifier_report(r public.reservations, destinataire uuid, fr_titre text, en_titre text, fr text, en text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  langue text := public.langue_de(destinataire);
begin
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
  values (destinataire, 'report', public.selon_langue(langue, fr_titre, en_titre), public.selon_langue(langue, fr, en), r.id);
end;
$$;
revoke all on function public.notifier_report(public.reservations, uuid, text, text, text, text) from public, anon, authenticated;

/** Proposer un autre créneau. Rend l'identifiant de la proposition. */
create or replace function public.proposer_report(reservation uuid, nouvelle_date date, nouvelle_heure time default null,
                                                  portee text default 'occurrence', message text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.reservations;
  presta_profil uuid;
  role text;
  autre uuid;
  maintenant timestamp := now() at time zone 'Africa/Dakar';
  debut_nouveau timestamp;
  rapport uuid;
  valable timestamptz;
begin
  select * into r from public.reservations where id = proposer_report.reservation for update;
  select profil_id into presta_profil from public.prestataires where id = r.prestataire_id;
  if r.id is null or auth.uid() is null or auth.uid() not in (r.client_id, presta_profil) then
    raise exception 'Réservation introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  role := case when auth.uid() = r.client_id then 'client' else 'prestataire' end;
  autre := case when role = 'client' then presta_profil else r.client_id end;

  if public.litige_actif(r.id) then
    raise exception 'Un litige est en cours' using errcode = 'P0001', hint = 'litige_actif';
  end if;
  if r.statut not in ('en_attente', 'confirmee') or r.urgence or r.hors_calendrier
     or r.etat_prestation <> 'a_venir' then
    raise exception 'Cette réservation ne se reporte pas' using errcode = 'P0001', hint = 'report_impossible';
  end if;
  if public.debut_creneau(r) <= maintenant then
    raise exception 'Le créneau a commencé' using errcode = 'P0001', hint = 'report_trop_tard';
  end if;
  if public.bloque_entre(r.client_id, presta_profil) then
    raise exception 'Vous ne pouvez plus écrire dans cette conversation' using errcode = 'P0001', hint = 'bloque';
  end if;
  if exists (select 1 from public.reports where reservation_id = r.id and statut = 'proposee') then
    raise exception 'Une proposition de report est déjà en cours' using errcode = 'P0001', hint = 'report_en_cours';
  end if;
  if (select count(*) from public.reports where reservation_id = r.id and statut = 'acceptee')
     >= public.parametre_entier('report.max_par_reservation', 2) then
    raise exception 'Le nombre de reports est atteint' using errcode = 'P0001', hint = 'reports_epuises';
  end if;
  if portee not in ('occurrence', 'suivantes') or (portee = 'suivantes' and r.serie_id is null) then
    raise exception 'Portée invalide' using errcode = 'P0001', hint = 'portee_invalide';
  end if;
  if (r.type_creneau = 'horaire') <> (nouvelle_heure is not null) then
    raise exception 'Indiquez l''heure du nouveau créneau' using errcode = 'P0001', hint = 'heure_requise';
  end if;
  debut_nouveau := nouvelle_date + coalesce(nouvelle_heure, time '00:00');
  if debut_nouveau <= maintenant or nouvelle_date > maintenant::date + 366 then
    raise exception 'Choisissez une date à venir' using errcode = 'P0001', hint = 'date_invalide';
  end if;
  if nouvelle_date = r.date_evenement and nouvelle_heure is not distinct from r.heure_debut then
    raise exception 'C''est déjà le créneau prévu' using errcode = 'P0001', hint = 'meme_creneau';
  end if;

  valable := least(now() + make_interval(hours => public.parametre_entier('report.validite_heures', 48)),
                   public.debut_creneau(r) at time zone 'Africa/Dakar');
  insert into public.reports (reservation_id, auteur_id, propose_par, portee, ancienne_date, ancienne_heure,
                              nouvelle_date, nouvelle_heure, message, tardif, valable_jusqu_au)
  values (r.id, auth.uid(), role, proposer_report.portee, r.date_evenement, r.heure_debut,
          proposer_report.nouvelle_date, proposer_report.nouvelle_heure,
          nullif(left(btrim(proposer_report.message), 500), ''),
          public.debut_creneau(r) - maintenant < make_interval(hours => public.preavis_report(r)),
          valable)
  returning id into rapport;

  perform public.consigner_evenement(r.id, 'report_propose', jsonb_build_object(
    'ancienne_date', r.date_evenement, 'nouvelle_date', proposer_report.nouvelle_date, 'portee', proposer_report.portee));
  perform public.notifier_report(r, autre,
    'Proposition de report', 'Reschedule request',
    case when role = 'client' then public.nom_client(r.client_id) else (select nom_entreprise from public.prestataires where id = r.prestataire_id) end
      || ' propose de déplacer la réservation du ' || to_char(r.date_evenement, 'DD/MM/YYYY') || ' au '
      || to_char(proposer_report.nouvelle_date, 'DD/MM/YYYY') || '. Acceptez ou refusez dans la conversation.',
    case when role = 'client' then public.nom_client(r.client_id) else (select nom_entreprise from public.prestataires where id = r.prestataire_id) end
      || ' asks to move the booking from ' || to_char(r.date_evenement, 'DD/MM/YYYY') || ' to '
      || to_char(proposer_report.nouvelle_date, 'DD/MM/YYYY') || '. Accept or decline in the conversation.');
  return rapport;
end;
$$;
revoke all on function public.proposer_report(uuid, date, time, text, text) from public, anon;
grant execute on function public.proposer_report(uuid, date, time, text, text) to authenticated;

/** Accepter (le créneau est revérifié, la réservation déplacée) ou refuser une proposition. */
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
  essai public.reservations;
  presta_profil uuid;
  ecart integer;
  date_cible date;
  heure_cible time;
  fin_cible date;
begin
  select * into p from public.reports where id = repondre_report.report for update;
  select * into r from public.reservations where id = p.reservation_id for update;
  select profil_id into presta_profil from public.prestataires where id = r.prestataire_id;
  if p.id is null or auth.uid() is null or auth.uid() not in (r.client_id, presta_profil) then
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

  if not accepter then
    update public.reports set statut = 'refusee', repondu_le = now() where id = p.id;
    perform public.consigner_evenement(r.id, 'report_refuse', jsonb_build_object('nouvelle_date', p.nouvelle_date));
    perform public.notifier_report(r, p.auteur_id, 'Report refusé', 'Reschedule declined',
      'Votre proposition de report au ' || to_char(p.nouvelle_date, 'DD/MM/YYYY') || ' est refusée : la date prévue est maintenue.',
      'Your request to move to ' || to_char(p.nouvelle_date, 'DD/MM/YYYY') || ' was declined: the booked date stands.');
    return;
  end if;

  -- Rien n'a changé depuis la proposition qui interdirait le report.
  if r.statut not in ('en_attente', 'confirmee') or r.etat_prestation <> 'a_venir' or public.litige_actif(r.id)
     or r.date_evenement <> p.ancienne_date then
    raise exception 'Cette réservation ne se reporte plus' using errcode = 'P0001', hint = 'report_impossible';
  end if;

  -- Même verrou que la confirmation : deux acceptations ne prennent pas le même créneau.
  perform pg_advisory_xact_lock(hashtextextended('presta-reservations:' || r.prestataire_id::text, 0));
  ecart := p.nouvelle_date - p.ancienne_date;
  for o in
    select * from public.reservations x
     where (p.portee = 'occurrence' and x.id = r.id)
        or (p.portee = 'suivantes' and x.serie_id = r.serie_id and x.serie_rang >= r.serie_rang
            and x.statut in ('en_attente', 'confirmee'))
     order by x.serie_rang nulls first
  loop
    date_cible := o.date_evenement + ecart;
    heure_cible := case when o.type_creneau = 'horaire' then p.nouvelle_heure end;
    fin_cible := case when o.date_fin is not null then o.date_fin + ecart end;
    if not public.creneau_disponible(o.prestataire_id, o.type_creneau, date_cible, heure_cible, o.duree_heures, fin_cible, o.id) then
      essai := o;
      essai.date_evenement := date_cible;
      essai.heure_debut := heure_cible;
      essai.date_fin := fin_cible;
      raise exception 'Le nouveau créneau n''est plus disponible'
        using errcode = 'P0001', hint = 'creneau_indisponible', detail = public.motif_creneau_refuse(essai);
    end if;
    update public.reservations
       set date_evenement = date_cible, heure_debut = heure_cible, date_fin = fin_cible, rappel_envoye_le = null
     where id = o.id;
  end loop;

  update public.reports set statut = 'acceptee', repondu_le = now() where id = p.id;
  perform public.consigner_evenement(r.id, 'report_accepte', jsonb_build_object(
    'ancienne_date', p.ancienne_date, 'nouvelle_date', p.nouvelle_date, 'portee', p.portee));
  perform public.notifier_report(r, p.auteur_id, 'Report accepté', 'Reschedule accepted',
    'La réservation est déplacée au ' || to_char(p.nouvelle_date, 'DD/MM/YYYY') || '.',
    'The booking is moved to ' || to_char(p.nouvelle_date, 'DD/MM/YYYY') || '.');
end;
$$;
revoke all on function public.repondre_report(uuid, boolean) from public, anon;
grant execute on function public.repondre_report(uuid, boolean) to authenticated;

/** L'auteur retire sa proposition. */
create or replace function public.retirer_report(report uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.reports;
begin
  select * into p from public.reports where id = retirer_report.report for update;
  if p.id is null or p.auteur_id is distinct from auth.uid() then
    raise exception 'Proposition introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if p.statut <> 'proposee' then
    raise exception 'Cette proposition a déjà reçu une réponse' using errcode = 'P0001', hint = 'report_clos';
  end if;
  update public.reports set statut = 'retiree', repondu_le = now() where id = p.id;
  perform public.consigner_evenement(p.reservation_id, 'report_retire', jsonb_build_object('nouvelle_date', p.nouvelle_date));
end;
$$;
revoke all on function public.retirer_report(uuid) from public, anon;
grant execute on function public.retirer_report(uuid) to authenticated;

/** Tâche : propositions échues, ou devenues sans objet (réservation close, créneau commencé). */
create or replace function public.expirer_reports()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
  nb integer := 0;
begin
  for p in
    select x.*, r.id as rid from public.reports x join public.reservations r on r.id = x.reservation_id
     where x.statut = 'proposee'
       and (x.valable_jusqu_au <= now() or r.statut not in ('en_attente', 'confirmee') or r.etat_prestation <> 'a_venir')
     for update of x skip locked
  loop
    update public.reports set statut = 'expiree', repondu_le = now() where id = p.id;
    perform public.consigner_evenement(p.reservation_id, 'report_expire', jsonb_build_object('nouvelle_date', p.nouvelle_date));
    if p.auteur_id is not null then
      perform public.notifier_report((select r from public.reservations r where r.id = p.reservation_id), p.auteur_id,
        'Report sans réponse', 'Reschedule expired',
        'Votre proposition de report au ' || to_char(p.nouvelle_date, 'DD/MM/YYYY') || ' a expiré : la date prévue est maintenue.',
        'Your request to move to ' || to_char(p.nouvelle_date, 'DD/MM/YYYY') || ' expired: the booked date stands.');
    end if;
    nb := nb + 1;
  end loop;
  return nb;
end;
$$;
revoke all on function public.expirer_reports() from public, anon, authenticated;

select cron.unschedule('expirer-reports') where exists (select 1 from cron.job where jobname = 'expirer-reports');
select cron.schedule('expirer-reports', '*/15 * * * *', 'select public.expirer_reports()');
