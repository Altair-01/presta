-- Planning du prestataire : chaque enregistrement en une seule transaction.
--
-- Avant, l'application supprimait toutes les plages de la semaine, puis
-- réinsérait celles affichées, en deux requêtes. Une coupure entre les deux —
-- ou un enregistrement après un chargement raté — effaçait le planning : plus
-- aucune demande possible chez le prestataire, sans qu'il le sache (audit du
-- 01/10/2026, ANO-003). Même chose, en plus petit, pour l'exception d'un jour.
--
-- Les fonctions s'exécutent avec les droits de la personne (security invoker) :
-- la RLS s'applique comme avant, et seul le propriétaire de la fiche y touche.

create or replace function public.enregistrer_semaine(plages jsonb, capacite integer default null)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  fiche uuid;
begin
  select id into fiche from public.prestataires where profil_id = auth.uid();
  if fiche is null then
    raise exception 'Fiche introuvable' using errcode = 'P0002', hint = 'fiche_introuvable';
  end if;
  if plages is null or jsonb_typeof(plages) <> 'array' or jsonb_array_length(plages) > 7 then
    raise exception 'Planning invalide' using errcode = '22023', hint = 'planning_invalide';
  end if;

  delete from public.disponibilites_hebdo where prestataire_id = fiche;
  insert into public.disponibilites_hebdo (prestataire_id, jour_semaine, heure_debut, heure_fin)
  select fiche, (p ->> 'jour_semaine')::smallint, (p ->> 'heure_debut')::time, (p ->> 'heure_fin')::time
    from jsonb_array_elements(plages) p;

  if enregistrer_semaine.capacite is not null then
    update public.prestataires set capacite = enregistrer_semaine.capacite where id = fiche;
  end if;
end;
$$;
revoke all on function public.enregistrer_semaine(jsonb, integer) from public, anon;
grant execute on function public.enregistrer_semaine(jsonb, integer) to authenticated;

/** Un jour fermé (false), ouvert (true), ou rendu au planning de la semaine (null). */
create or replace function public.definir_exception(jour date, disponible boolean default null)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  fiche uuid;
begin
  select id into fiche from public.prestataires where profil_id = auth.uid();
  if fiche is null then
    raise exception 'Fiche introuvable' using errcode = 'P0002', hint = 'fiche_introuvable';
  end if;
  delete from public.disponibilites where prestataire_id = fiche and date = jour;
  if definir_exception.disponible is not null then
    insert into public.disponibilites (prestataire_id, date, disponible) values (fiche, jour, definir_exception.disponible);
  end if;
end;
$$;
revoke all on function public.definir_exception(date, boolean) from public, anon;
grant execute on function public.definir_exception(date, boolean) to authenticated;
