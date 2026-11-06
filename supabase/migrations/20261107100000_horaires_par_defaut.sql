-- Horaires par défaut et jours de fermeture pour les livraisons (07/11/2026, décision d'Oumar).
--
-- 1. Sans horaires, plus de journée de 00:00 à 24:00. Jusqu'ici, un prestataire sans semaine type
--    était « réputé toujours disponible » sur toute la journée, et un rendez-vous de couture se
--    proposait à 22 h ou 23 h. Désormais, faute d'horaires, la plage est celle des paramètres
--    `disponibilites.ouverture_defaut` et `disponibilites.fermeture_defaut` (minutes depuis
--    minuit : 480 et 1200, soit 08:00–20:00). Cela vaut :
--    - pour un prestataire sans semaine type ;
--    - pour une exception datée « disponible » sans heures.
--    Le jour reste « À confirmer » (`horaires_publies` inchangé) : la plage est une hypothèse, pas
--    un horaire publié. Le serveur applique la même règle à la demande et à la confirmation, par
--    `creneau_disponible`, qui lit `ouvertures_du_jour`.
-- 2. Livraison (prestation à date de livraison, `hors_calendrier` hors urgence) : la date doit
--    tomber un jour où le prestataire est ouvert. Une livraison n'occupe pas de créneau, donc ses
--    réservations ne comptent pas. Contrôle à l'envoi seulement : une demande déjà faite n'est pas
--    remise en cause si le prestataire change ses horaires ensuite.
--
-- Builds distribuées : elles affichent les heures que rend le serveur. Une build ≤ 30 propose
-- encore tout jour pour une livraison, mais le serveur refuse un jour fermé (hint
-- `creneau_indisponible`, detail `ferme`, déjà traduit par ces builds).

insert into public.parametres (cle, valeur, libelle, section, minimum, maximum) values
  ('disponibilites.ouverture_defaut', '480',
   'Ouverture supposée d’un prestataire sans horaires publiés (minutes depuis minuit, 480 = 08:00)', 'reservation', 0, 1380),
  ('disponibilites.fermeture_defaut', '1200',
   'Fermeture supposée d’un prestataire sans horaires publiés (minutes depuis minuit, 1200 = 20:00)', 'reservation', 60, 1440)
on conflict (cle) do nothing;

/** Plage supposée d'un jour sans horaires : celle des paramètres, ou 08:00–20:00 s'ils sont incohérents. */
create or replace function public.plage_par_defaut(out debut int, out fin int)
language plpgsql
stable
security definer
set search_path = public
set timezone = 'Africa/Dakar'
as $$
begin
  debut := public.parametre_entier('disponibilites.ouverture_defaut', 480);
  fin := public.parametre_entier('disponibilites.fermeture_defaut', 1200);
  if debut is null or fin is null or debut < 0 or fin > 1440 or debut >= fin then
    debut := 480;
    fin := 1200;
  end if;
end;
$$;
revoke all on function public.plage_par_defaut() from public, anon, authenticated;
grant execute on function public.plage_par_defaut() to service_role;

create or replace function public.ouvertures_du_jour(presta uuid, jour date)
returns table (debut int, fin int)
language plpgsql
stable
security definer
set search_path = public
set timezone = 'Africa/Dakar'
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
      -- Ouvert ce jour-là, sans heures précisées : la plage supposée, et non plus toute la journée.
      return query select p.debut, p.fin from public.plage_par_defaut() p;
    else
      return query select (extract(epoch from exception_jour.heure_debut) / 60)::int,
                          (extract(epoch from exception_jour.heure_fin) / 60)::int;
    end if;
    return;
  end if;

  if not exists (select 1 from public.disponibilites_hebdo where prestataire_id = presta) then
    -- Aucune semaine type : la plage supposée, tous les jours (affichés « À confirmer »).
    return query select p.debut, p.fin from public.plage_par_defaut() p;
    return;
  end if;

  return query
    select (extract(epoch from h.heure_debut) / 60)::int, (extract(epoch from h.heure_fin) / 60)::int
    from public.disponibilites_hebdo h
    where h.prestataire_id = presta and h.jour_semaine = extract(isodow from jour)
    order by h.heure_debut;
end;
$$;

/** Le prestataire est-il ouvert ce jour-là (au moins une plage) ? Pour le déclencheur, aux droits de l'appelant. */
create or replace function public.jour_ouvert(presta uuid, jour date)
returns boolean
language sql
stable
security definer
set search_path = public
set timezone = 'Africa/Dakar'
as $$
  select exists (select 1 from public.ouvertures_du_jour(presta, jour));
$$;
revoke all on function public.jour_ouvert(uuid, date) from public, anon;
grant execute on function public.jour_ouvert(uuid, date) to authenticated, service_role;

-- Repris de 20261028150700_dates_passees_fuseau.sql ; seul ajout : le jour de livraison doit être ouvert.
create or replace function public.reservations_verifier_creneau()
returns trigger
language plpgsql
set search_path = public
set timezone = 'Africa/Dakar'
as $$
declare
  motif text;
  aujourdhui date := (now() at time zone 'Africa/Dakar')::date;
begin
  if tg_op = 'INSERT' or (new.statut = 'confirmee' and old.statut is distinct from 'confirmee') then
    perform pg_advisory_xact_lock(hashtextextended('presta-reservations:' || new.prestataire_id::text, 0));
  end if;
  if new.hors_calendrier then
    if tg_op = 'INSERT' and new.date_evenement < aujourdhui then
      raise exception 'Cette date est passée'
        using errcode = 'P0001', hint = 'creneau_indisponible', detail = 'date_passee';
    end if;
    -- Livraison (pas l'urgence) : un jour où le prestataire est fermé ne se choisit pas.
    if tg_op = 'INSERT' and not new.urgence
       and not public.jour_ouvert(new.prestataire_id, new.date_evenement) then
      raise exception 'Le prestataire est fermé ce jour-là'
        using errcode = 'P0001', hint = 'creneau_indisponible', detail = 'ferme';
    end if;
    -- PK-15 : pas de confirmation d'une date ou d'une période entièrement passée.
    if tg_op = 'UPDATE' and new.statut = 'confirmee' and old.statut is distinct from 'confirmee'
       and coalesce(new.date_fin, new.date_evenement) < aujourdhui then
      raise exception 'La date de cette demande est passée'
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
