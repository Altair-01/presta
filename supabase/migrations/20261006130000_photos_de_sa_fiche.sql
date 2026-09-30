-- Photos d'une fiche : notre stockage, et le dossier du prestataire.
--
-- La règle du 23/09 (audit M4) acceptait toute image publique hébergée chez
-- Supabase : celle d'un autre projet, que son auteur pourrait remplacer ou
-- suivre, ou celle d'un autre prestataire. Les tests automatiques de sécurité
-- l'ont montré. Désormais une URL de photo désigne le bucket `fiches` de ce
-- projet (ou de la base locale), dans le dossier du propriétaire de la fiche
-- — là où les applications déposent, et où lui seul peut écrire.
--
-- `not valid` : la règle vaut pour toute écriture à venir, sans rejeter
-- rétroactivement une fiche déjà publiée.

create or replace function public.photos_de_sa_fiche(urls text[], proprietaire uuid)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(bool_and(
    u ~ ('^(https://cvqzuwkmphngmutdpule\.supabase\.co|http://(127\.0\.0\.1|10\.0\.2\.2):54321)'
         || '/storage/v1/object/public/fiches/' || proprietaire::text || '/[^/?#]+$')
  ), true)
  from unnest(coalesce(urls, '{}'::text[])) u;
$$;

alter table public.prestataires drop constraint if exists prestataires_photos_source;
alter table public.prestataires add constraint prestataires_photos_source check (
  array_length(photos, 1) is null
  or (array_length(photos, 1) <= 10 and public.photos_de_sa_fiche(photos, profil_id))
) not valid;
