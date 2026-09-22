-- Disponibilités programmées par le prestataire.
--
-- Deux niveaux :
--   disponibilites_hebdo : horaires récurrents par jour de semaine
--     (plusieurs plages possibles par jour) ;
--   disponibilites : exceptions datées — jour fermé, ou jour ouvert avec ses
--     propres horaires, qui remplacent alors l'hebdomadaire.
-- Un prestataire sans aucun horaire hebdomadaire est considéré disponible
-- tous les jours, pour ne pas bloquer un profil qui débute.
--
-- Toute demande est vérifiée côté serveur : hors disponibilités, ou en
-- conflit avec une réservation confirmée, elle est refusée à l'insertion.

create table if not exists public.disponibilites_hebdo (
  id uuid primary key default gen_random_uuid(),
  prestataire_id uuid not null references public.prestataires (id) on delete cascade,
  jour_semaine smallint not null check (jour_semaine between 1 and 7), -- 1 = lundi (ISO)
  heure_debut time not null,
  heure_fin time not null,
  created_at timestamptz not null default now(),
  check (heure_fin > heure_debut),
  unique (prestataire_id, jour_semaine, heure_debut)
);

comment on table public.disponibilites_hebdo is
  'Horaires récurrents d''un prestataire, par jour de semaine ISO (1 = lundi).';

create index if not exists disponibilites_hebdo_prestataire_idx
  on public.disponibilites_hebdo (prestataire_id, jour_semaine);

alter table public.disponibilites_hebdo enable row level security;

create policy "disponibilites_hebdo_select_public"
  on public.disponibilites_hebdo for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.prestataires p
      where p.id = prestataire_id and (p.verifie = true or p.profil_id = auth.uid())
    )
  );

create policy "disponibilites_hebdo_ecriture_proprietaire"
  on public.disponibilites_hebdo for all
  to authenticated
  using (exists (select 1 from public.prestataires p where p.id = prestataire_id and p.profil_id = auth.uid()))
  with check (exists (select 1 from public.prestataires p where p.id = prestataire_id and p.profil_id = auth.uid()));

grant select on public.disponibilites_hebdo to anon;
grant select, insert, update, delete on public.disponibilites_hebdo to authenticated;

-- Exceptions datées : horaires optionnels sur un jour ouvert.
alter table public.disponibilites
  add column if not exists heure_debut time,
  add column if not exists heure_fin time;
alter table public.disponibilites add constraint disponibilites_heures_coherentes check (
  (heure_debut is null and heure_fin is null)
  or (disponible and heure_debut is not null and heure_fin > heure_debut)
);

-- Plages d'ouverture d'un jour donné, en minutes depuis minuit.
create or replace function public.ouvertures_du_jour(presta uuid, jour date)
returns table (debut int, fin int)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  exception_jour record;
begin
  select * into exception_jour from public.disponibilites where prestataire_id = presta and date = jour;
  if found then
    if not exception_jour.disponible then
      return;
    end if;
    if exception_jour.heure_debut is null then
      return query select 0, 1440;
    else
      return query select (extract(epoch from exception_jour.heure_debut) / 60)::int,
                          (extract(epoch from exception_jour.heure_fin) / 60)::int;
    end if;
    return;
  end if;

  if not exists (select 1 from public.disponibilites_hebdo where prestataire_id = presta) then
    return query select 0, 1440;
    return;
  end if;

  return query
    select (extract(epoch from h.heure_debut) / 60)::int, (extract(epoch from h.heure_fin) / 60)::int
    from public.disponibilites_hebdo h
    where h.prestataire_id = presta and h.jour_semaine = extract(isodow from jour)
    order by h.heure_debut;
end;
$$;

-- Occupations d'un jour : réservations confirmées qui le touchent.
-- Une journée ou une période occupe le jour entier (0 → 1440).
create or replace function public.occupations_du_jour(presta uuid, jour date, sauf uuid default null)
returns table (debut int, fin int)
language sql
stable
security definer
set search_path = public
as $$
  select
    case when r.type_creneau = 'horaire'
      then (extract(epoch from r.heure_debut) / 60)::int else 0 end,
    case when r.type_creneau = 'horaire'
      then (extract(epoch from r.heure_debut) / 60 + r.duree_heures * 60)::int else 1440 end
  from public.reservations r
  where r.prestataire_id = presta
    and r.statut = 'confirmee'
    and (sauf is null or r.id <> sauf)
    and jour between r.date_evenement and coalesce(r.date_fin, r.date_evenement);
$$;

-- Le créneau demandé tient-il dans les disponibilités, sans conflit ?
create or replace function public.creneau_disponible(
  presta uuid,
  type_creneau text,
  date_debut date,
  heure_debut time,
  duree_heures numeric,
  date_fin date,
  sauf uuid default null
)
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
  if date_debut < current_date then
    return false;
  end if;

  for jour in
    select generate_series(date_debut, coalesce(date_fin, date_debut), interval '1 day')::date
  loop
    if type_creneau = 'horaire' then
      v_debut := (extract(epoch from heure_debut) / 60)::int;
      v_fin := v_debut + (duree_heures * 60)::int;
      -- Une plage d'ouverture doit couvrir tout le créneau.
      if not exists (select 1 from public.ouvertures_du_jour(presta, jour) o
                     where o.debut <= v_debut and o.fin >= v_fin) then
        return false;
      end if;
    else
      -- Journée ou période : chaque jour doit être ouvert.
      if not exists (select 1 from public.ouvertures_du_jour(presta, jour)) then
        return false;
      end if;
      v_debut := 0;
      v_fin := 1440;
    end if;

    if exists (select 1 from public.occupations_du_jour(presta, jour, sauf) oc
               where oc.debut < v_fin and oc.fin > v_debut) then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

grant execute on function public.creneau_disponible(uuid, text, date, time, numeric, date, uuid) to anon, authenticated;

-- Calendrier pour l'app : état de chaque jour d'un intervalle, avec plages
-- d'ouverture et d'occupation (minutes depuis minuit).
create or replace function public.calendrier_prestataire(presta uuid, du date, au date)
returns table (jour date, etat text, ouvertures jsonb, occupations jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select
    j::date,
    case
      when j::date < current_date then 'passe'
      when not exists (select 1 from public.ouvertures_du_jour(presta, j::date)) then 'ferme'
      when exists (select 1 from public.occupations_du_jour(presta, j::date) oc
                   where oc.debut = 0 and oc.fin = 1440) then 'pris'
      else 'libre'
    end,
    coalesce((select jsonb_agg(jsonb_build_array(o.debut, o.fin) order by o.debut)
              from public.ouvertures_du_jour(presta, j::date) o), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_array(oc.debut, oc.fin) order by oc.debut)
              from public.occupations_du_jour(presta, j::date) oc), '[]'::jsonb)
  from generate_series(du, least(au, du + 92), interval '1 day') as j
  -- Seuls les prestataires publiés (ou soi-même) exposent leur calendrier.
  where exists (select 1 from public.prestataires p
                where p.id = presta and (p.verifie or p.profil_id = auth.uid()));
$$;

grant execute on function public.calendrier_prestataire(uuid, date, date) to anon, authenticated;

-- Contrôle à la demande, et à la confirmation : deux demandes sur le même
-- créneau peuvent coexister, mais une seule peut être confirmée.
create or replace function public.reservations_verifier_creneau()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if not public.creneau_disponible(new.prestataire_id, new.type_creneau, new.date_evenement,
                                     new.heure_debut, new.duree_heures, new.date_fin) then
      raise exception 'Ce créneau n''est pas disponible chez ce prestataire'
        using errcode = 'P0001', hint = 'creneau_indisponible';
    end if;
  elsif new.statut = 'confirmee' and old.statut is distinct from 'confirmee' then
    if not public.creneau_disponible(new.prestataire_id, new.type_creneau, new.date_evenement,
                                     new.heure_debut, new.duree_heures, new.date_fin, new.id) then
      raise exception 'Ce créneau est déjà confirmé pour une autre réservation'
        using errcode = 'P0001', hint = 'creneau_indisponible';
    end if;
  end if;
  return new;
end;
$$;

create trigger reservations_creneau
  before insert or update on public.reservations
  for each row execute function public.reservations_verifier_creneau();

-- Les champs du créneau et de la demande sont figés après création.
create or replace function public.reservations_guard_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  is_client boolean := auth.uid() = old.client_id;
  is_prestataire boolean := exists (
    select 1 from public.prestataires
    where id = old.prestataire_id and profil_id = auth.uid()
  );
begin
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if new.prestataire_id is distinct from old.prestataire_id
     or new.client_id is distinct from old.client_id
     or new.date_evenement is distinct from old.date_evenement
     or new.type_creneau is distinct from old.type_creneau
     or new.heure_debut is distinct from old.heure_debut
     or new.duree_heures is distinct from old.duree_heures
     or new.date_fin is distinct from old.date_fin
     or new.lieu is distinct from old.lieu
     or new.nb_personnes is distinct from old.nb_personnes
     or new.message is distinct from old.message
     or new.acompte_statut is distinct from old.acompte_statut
     or new.reponse_attendue_avant is distinct from old.reponse_attendue_avant
     or new.signalee_sans_reponse_le is distinct from old.signalee_sans_reponse_le then
    raise exception 'Modification non autorisée sur cette réservation';
  end if;

  if is_prestataire then
    if new.statut is distinct from old.statut
       and not (
         (old.statut = 'en_attente' and new.statut in ('confirmee', 'refusee'))
         or (old.statut = 'confirmee' and new.statut = 'terminee')
       ) then
      raise exception 'Transition de statut non autorisée pour le prestataire';
    end if;
  elsif is_client then
    if new.statut is distinct from old.statut
       and not (old.statut = 'en_attente' and new.statut = 'annulee') then
      raise exception 'Un client ne peut qu''annuler une réservation en attente';
    end if;
  else
    raise exception 'Non autorisé';
  end if;

  return new;
end;
$$;
