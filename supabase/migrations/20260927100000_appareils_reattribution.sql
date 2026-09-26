-- Un appareil appartient à la personne qui y est connectée.
--
-- Défaut relevé par l'audit de sécurité : à la déconnexion, l'application
-- supprimait la ligne de l'appareil une fois la session fermée — sans session,
-- la règle d'accès bloquait la suppression. Si quelqu'un d'autre se connectait
-- ensuite sur le même téléphone, son enregistrement (upsert sur le jeton)
-- butait sur la ligne du premier compte, que la règle ne l'autorise pas à
-- modifier : le téléphone continuait de recevoir les notifications du premier
-- compte, extraits de messages compris.
--
-- Désormais, enregistrer un jeton le retire d'abord à son ancien titulaire.
-- Le correctif vaut aussi pour les versions installées, qui font un upsert :
-- un déclencheur BEFORE INSERT s'exécute avant la détection du conflit.
-- Détourner un jeton n'apporte rien à un tiers : l'appareil recevrait ses
-- notifications à lui, pas celles d'un autre.

create or replace function public.appareils_reattribuer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.appareils
   where jeton = new.jeton
     and profil_id is distinct from new.profil_id;
  return new;
end;
$$;

revoke all on function public.appareils_reattribuer() from public, anon, authenticated;

drop trigger if exists appareils_reattribution on public.appareils;
create trigger appareils_reattribution
  before insert on public.appareils
  for each row execute function public.appareils_reattribuer();
