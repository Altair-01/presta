-- Un créneau horaire du jour même ne peut plus commencer à une heure déjà
-- passée : seule la date était contrôlée, et un client pouvait demander
-- « aujourd'hui, 00:00 » en fin de matinée. Heure de Dakar (UTC, sans heure
-- d'été). S'applique à la demande comme à la confirmation.
create or replace function public.creneau_disponible(presta uuid, type_creneau text, date_debut date,
                                                     heure_debut time, duree_heures numeric, date_fin date,
                                                     sauf uuid default null)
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
  maintenant timestamp := now() at time zone 'Africa/Dakar';
begin
  if date_debut < maintenant::date then
    return false;
  end if;
  if type_creneau = 'horaire' and date_debut = maintenant::date and heure_debut <= maintenant::time then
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

    -- Complet sur une partie du créneau : il n'y a plus de place.
    if exists (select 1 from public.saturations_du_jour(presta, jour, sauf) s
               where s.debut < v_fin and s.fin > v_debut) then
      return false;
    end if;
  end loop;

  return true;
end;
$$;
