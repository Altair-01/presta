-- Suppression de compte en libre-service (exigée par l'App Store).
--
-- Une réservation engage deux personnes : l'historique de l'autre partie ne
-- disparaît pas avec le compte. D'où deux issues, décidées par la fonction
-- `supprimer-compte` (supabase/functions) à partir de l'état ci-dessous :
--   - aucune réservation, passée ou future : suppression complète ;
--   - un historique : anonymisation — nom, coordonnées, photos, fiche,
--     disponibilités, dossier de vérification effacés, connexion bloquée ;
--     les réservations et les échanges restent lisibles par l'autre partie,
--     sous « Compte supprimé ».
-- Une réservation en attente ou confirmée à venir bloque la suppression :
-- elle doit d'abord être annulée, l'autre partie compte dessus.
--
-- Les deux fonctions ne sont appelables qu'avec la clé de service.

create or replace function public.preparer_suppression_compte(personne uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with fiche as (
    select p.id from public.prestataires p where p.profil_id = personne
  ),
  liees as (
    select r.statut, r.date_evenement, r.date_fin
      from public.reservations r
     where r.client_id = personne
        or r.prestataire_id in (select id from fiche)
  )
  select jsonb_build_object(
    'en_cours', (select count(*) from liees
                  where statut in ('en_attente', 'confirmee')
                    and coalesce(date_fin, date_evenement) >= current_date),
    'historique', exists (select 1 from liees),
    'fiche', (select id from fiche),
    'conversations', coalesce(
      (select jsonb_agg(c.id) from public.conversations c
        where c.client_id = personne or c.prestataire_profil_id = personne),
      '[]'::jsonb)
  );
$$;

create or replace function public.anonymiser_compte(personne uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fiche uuid;
begin
  select p.id into fiche from public.prestataires p where p.profil_id = personne;

  update public.profils set nom_complet = 'Compte supprimé', avatar_url = null where id = personne;
  delete from public.profils_contact where profil_id = personne;
  delete from public.favoris where profil_id = personne;
  delete from public.appareils where profil_id = personne;
  delete from public.notifications where destinataire_id = personne;

  if fiche is not null then
    -- Retirée de la recherche (plus vérifiée) et vidée de ce qui l'identifie.
    update public.prestataires
       set nom_entreprise = 'Compte supprimé', description = null, ville = null, quartier = null,
           cover_image_url = null, photos = '{}', zones_intervention = '{}',
           a_partir_de_fcfa = null, verifie = false, verifie_at = null
     where id = fiche;
    update public.prestations set actif = false where prestataire_id = fiche;
    delete from public.disponibilites where prestataire_id = fiche;
    delete from public.disponibilites_hebdo where prestataire_id = fiche;
    delete from public.favoris where prestataire_id = fiche;
    delete from public.pieces_verification where prestataire_id = fiche;
    delete from public.verifications where prestataire_id = fiche;
  end if;
end;
$$;

revoke all on function public.preparer_suppression_compte(uuid) from public, anon, authenticated;
revoke all on function public.anonymiser_compte(uuid) from public, anon, authenticated;
grant execute on function public.preparer_suppression_compte(uuid) to service_role;
grant execute on function public.anonymiser_compte(uuid) to service_role;
