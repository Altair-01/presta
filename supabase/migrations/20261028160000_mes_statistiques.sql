-- Lot P1-5 (docs/product/06) : statistiques du prestataire, sur une période, calculées en base sur
-- ses seules réservations. Aucun chiffre inventé : un indicateur sans donnée rend null, et l'écran
-- le dit. Définitions (aussi dans l'écran) :
--   * demandes reçues : réservations créées dans la période (une série compte une fois) ;
--   * confirmées : parmi elles, confirmées ou terminées ; refusées : refusées par le prestataire ;
--   * taux d'acceptation : confirmées ÷ (confirmées + refusées) — les demandes annulées par le client
--     ou encore en attente n'y entrent pas ;
--   * délai de réponse : médiane, entre la demande et la première réponse du prestataire
--     (confirmation, refus ou devis), lue dans l'historique certifié ; les réservations directes
--     (confirmées d'office) n'y entrent pas ;
--   * prestations terminées : passées à « terminée » dans la période ;
--   * clients récurrents : clients de la période qui ont au moins deux prestations terminées chez lui ;
--   * avis : reçus dans la période (masqués exclus), et leur note moyenne ;
--   * montants convenus : prix convenus (devis acceptés) des prestations de la période, confirmées ou
--     terminées — ce qui a été convenu, pas ce qui a été encaissé (aucun paiement ne passe par la
--     plateforme).
-- Nouvelle fonction : aucune incidence sur les builds distribuées.

create or replace function public.mes_statistiques(depuis date, jusqua date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  presta uuid;
  debut timestamptz;
  fin timestamptz;
begin
  select id into presta from public.prestataires where profil_id = auth.uid();
  if presta is null then
    return null;
  end if;
  if depuis is null or jusqua is null or jusqua < depuis or jusqua - depuis > 731 then
    raise exception 'Période invalide' using errcode = 'P0001', hint = 'periode_invalide';
  end if;
  debut := depuis::timestamp at time zone 'Africa/Dakar';
  fin := (jusqua + 1)::timestamp at time zone 'Africa/Dakar';

  return (
    with recues as (
      select r.* from public.reservations r
       where r.prestataire_id = presta and coalesce(r.serie_rang, 1) = 1
         and r.created_at >= debut and r.created_at < fin
    ),
    reponses as (
      select x.id, min(e.cree_le) - x.created_at as delai
        from recues x
        join public.evenements_reservation e on e.reservation_id = x.id
       where e.type in ('confirmee', 'refusee', 'devis_envoye') and e.acteur_role = 'prestataire'
       group by x.id, x.created_at
    ),
    terminees as (
      select r.* from public.reservations r
       where r.prestataire_id = presta and r.statut = 'terminee'
         and r.terminee_le >= debut and r.terminee_le < fin
    ),
    avis_periode as (
      select a.note from public.avis a
       where a.prestataire_id = presta and a.masque_le is null
         and a.created_at >= debut and a.created_at < fin
    ),
    convenus as (
      select r.prix_convenu_fcfa from public.reservations r
       where r.prestataire_id = presta and r.statut in ('confirmee', 'terminee')
         and r.date_evenement between depuis and jusqua
    )
    select jsonb_build_object(
      'depuis', depuis, 'jusqua', jusqua,
      'demandes_recues', (select count(*) from recues),
      'confirmees', (select count(*) from recues where statut in ('confirmee', 'terminee')),
      'refusees', (select count(*) from recues where statut = 'refusee'),
      'taux_acceptation', (select case when count(*) filter (where statut in ('confirmee', 'terminee', 'refusee')) = 0 then null
                                       else round(100.0 * count(*) filter (where statut in ('confirmee', 'terminee'))
                                                  / count(*) filter (where statut in ('confirmee', 'terminee', 'refusee'))) end
                             from recues),
      'delai_reponse_minutes', (select round(extract(epoch from percentile_cont(0.5) within group (order by delai)) / 60)
                                  from reponses),
      'reponses_mesurees', (select count(*) from reponses),
      'terminees', (select count(*) from terminees),
      'clients_recurrents', (select count(*) from (
          select t.client_id from terminees t
           where (select count(*) from public.reservations r2
                   where r2.prestataire_id = presta and r2.client_id = t.client_id and r2.statut = 'terminee') >= 2
           group by t.client_id) c),
      'avis', (select count(*) from avis_periode),
      'note_moyenne', (select round(avg(note)::numeric, 1) from avis_periode),
      'montant_convenu_fcfa', (select sum(prix_convenu_fcfa) from convenus),
      'sans_prix_convenu', (select count(*) from convenus where prix_convenu_fcfa is null)
    )
  );
end;
$$;
revoke all on function public.mes_statistiques(date, date) from public, anon;
grant execute on function public.mes_statistiques(date, date) to authenticated, service_role;
