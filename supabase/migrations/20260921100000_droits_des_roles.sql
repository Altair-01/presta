-- Les policies RLS filtrent les lignes, mais PostgreSQL exige d'abord un droit
-- sur la table elle-même. Sur le projet distant, anon et authenticated ne
-- disposaient d'aucun SELECT : l'API renvoyait « permission denied » sur
-- chaque table, policies correctes ou non.
--
-- On déclare donc ces droits explicitement, plutôt que de compter sur les
-- privilèges par défaut — qui diffèrent entre l'environnement local et le
-- projet hébergé. Ils décrivent la surface d'API voulue ; les policies
-- décident ensuite, ligne par ligne, qui voit et modifie quoi.

-- Visiteur non connecté : lecture seule de ce qui est public.
grant select on public.categories       to anon;
grant select on public.prestataires     to anon;
grant select on public.disponibilites   to anon;
grant select on public.avis             to anon;
grant select on public.prestataires_notes to anon;

-- Utilisateur connecté.
grant select, insert, update          on public.profils        to authenticated;
grant select, insert, update, delete  on public.categories     to authenticated;
grant select, insert, update, delete  on public.prestataires   to authenticated;
grant select, insert, update, delete  on public.disponibilites to authenticated;
grant select, insert, update, delete  on public.avis           to authenticated;
-- Pas de suppression de réservation : l'annulation passe par le statut.
grant select, insert, update          on public.reservations   to authenticated;
grant select                          on public.prestataires_notes to authenticated;
