-- Revue du 28/10/2026, PK-22 (confirmé) : `tete_de_serie(r)` était `security definer` et exécutable par
-- tout utilisateur connecté. Appelée avec une ligne FABRIQUÉE (identifiant de série d'autrui, rang 2),
-- elle disait si une date antérieure de cette série était encore en attente — des réservations que
-- l'appelant ne peut pas lire. Elle s'exécute désormais aux droits de l'appelant : les règles d'accès
-- de `reservations` s'appliquent. Les deux parties d'une série en voient toutes les dates (même
-- client, même prestataire) : pour elles, le résultat ne change pas, colonne calculée comprise. Les
-- usages internes passent par des fonctions privilégiées (contrôle `reservations_c_tete`, propagation,
-- expiration, `mon_activite`, relances) et voient toujours toute la série.
-- `demande_depassee(r)` ne lit aucune table (calcul sur la ligne reçue) : rien à faire.

create or replace function public.tete_de_serie(r public.reservations)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select r.serie_id is null
      or not exists (select 1 from public.reservations x
                      where x.serie_id = r.serie_id and x.serie_rang < r.serie_rang and x.statut = 'en_attente');
$$;
revoke all on function public.tete_de_serie(public.reservations) from public, anon;
grant execute on function public.tete_de_serie(public.reservations) to authenticated, service_role;
