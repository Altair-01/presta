-- Revue externe du 28/10/2026 : PK-16 (historique d'une réservation).
--
-- Risque réel : le nombre d'événements d'une réservation n'avait pas de borne. Une partie pouvait
-- proposer puis retirer un report sans limite (deux événements et une notification à l'autre partie
-- par aller-retour), le prestataire envoyer autant de devis qu'il voulait. `historique_reservation`
-- rendait tout en un seul JSON.
--
--   * `historique_reservation_page(reservation, apres, limite)` : une page d'événements dans l'ordre
--     de la chaîne (rang croissant, stable), `apres` = dernier rang déjà lu, `limite` 1 à 100 (50).
--     Rend `{evenements, suivant, total}` ; `suivant` = rang à passer pour la page suivante, null à
--     la fin. Les empreintes sont celles de la chaîne : la pagination ne touche pas à la vérification
--     (`verifier_chaine_reservation`, côté serveur, sur toute la chaîne). Mêmes droits, mêmes champs
--     que `historique_reservation`, qui reste en place, inchangée (aucune build distribuée ne
--     l'appelle encore, mais son contrat ne bouge pas).
--   * `report.propositions_max` (10) : propositions de report au plus par réservation, tous statuts
--     confondus — borne l'historique et les notifications ; au-delà, hint `reports_epuises` (déjà
--     traduit dans les écrans).

insert into public.parametres (cle, valeur, libelle, section, minimum, maximum) values
  ('report.propositions_max', '10', 'Propositions de report au plus par réservation (tous statuts)', 'reservation', 1, 50)
on conflict (cle) do nothing;

create or replace function public.historique_reservation_page(reservation uuid, apres integer default 0, limite integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r public.reservations;
  n integer := least(greatest(coalesce(limite, 50), 1), 100);
  page jsonb;
  dernier integer;
begin
  select * into r from public.reservations where id = historique_reservation_page.reservation;
  if r.id is null or not public.voit_la_reservation(r) then
    raise exception 'Réservation introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  select coalesce(jsonb_agg(x.evt order by x.rang), '[]'::jsonb), max(x.rang) into page, dernier
    from (
      select e.rang,
             jsonb_build_object('rang', e.rang, 'type', e.type, 'le', e.cree_le, 'role', e.acteur_role,
                                'methode', e.methode, 'hash', e.hash,
                                'details', (select coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
                                              from jsonb_each(e.donnees) as d(k, v)
                                             where k in ('total_fcfa', 'date', 'ancienne_date', 'nouvelle_date', 'issue'))) as evt
        from public.evenements_reservation e
       where e.reservation_id = r.id and e.rang > coalesce(apres, 0)
       order by e.rang
       limit n
    ) x;
  return jsonb_build_object(
    'evenements', page,
    'suivant', case when exists (select 1 from public.evenements_reservation e
                                  where e.reservation_id = r.id and e.rang > coalesce(dernier, coalesce(apres, 0)))
                    then dernier end,
    'total', (select count(*) from public.evenements_reservation e where e.reservation_id = r.id));
end;
$$;
revoke all on function public.historique_reservation_page(uuid, integer, integer) from public, anon;
grant execute on function public.historique_reservation_page(uuid, integer, integer) to authenticated;

-- Plafond des propositions : contrôlé avant tout le reste de la proposition.
create or replace function public.reports_plafond()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.reports where reservation_id = new.reservation_id)
     >= public.parametre_entier('report.propositions_max', 10) then
    raise exception 'Le nombre de propositions de report est atteint' using errcode = 'P0001', hint = 'reports_epuises';
  end if;
  return new;
end;
$$;
revoke all on function public.reports_plafond() from public, anon, authenticated;
drop trigger if exists reports_plafond on public.reports;
create trigger reports_plafond before insert on public.reports
  for each row execute function public.reports_plafond();
