-- Revue technique du 05/10/2026 — pièces d'identité (KYC) : consultation
-- toujours journalisée.
--
-- « Chaque consultation d'une pièce est inscrite au journal » : vrai par
-- l'administration du site, pas par le stockage. La règle
-- `verifications_lecture` admettait tout membre ayant `providers.read` : il
-- pouvait lister et signer les pièces sans passer par `admin_consulter_piece`,
-- et l'écran d'examen de l'appli (jusqu'à la build 12) les affichait ainsi, une
-- heure durant, sans trace. Désormais le stockage ne signe une pièce pour
-- l'équipe que si sa consultation vient d'être journalisée (deux minutes), et
-- le journal nomme le fichier consulté.
--
-- À POUSSER SEULEMENT APRÈS LA BUILD 13 : les builds précédentes signent les
-- pièces sans consultation, leur écran d'examen ne les afficherait plus (le
-- site, lui, est prêt). Voir supabase/en-attente/LISEZ-MOI.md.
-- Tests : 16_pieces_identite.test.sql.

create or replace function public.admin_consulter_piece(piece uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  pv public.pieces_verification;
begin
  perform public.exiger('providers.read');
  select * into pv from public.pieces_verification where id = piece;
  if not found then
    raise exception 'Introuvable' using errcode = 'PT404', hint = 'introuvable';
  end if;
  -- Le chemin relie l'entrée du journal au fichier que le stockage signera.
  perform public.journaliser('document.consulter', 'prestataire', pv.prestataire_id::text, null,
    jsonb_build_object('piece', pv.type, 'chemin', pv.chemin));
  return pv.chemin;
end;
$$;

-- Vrai si la personne connectée vient de consulter ce fichier (journal, deux minutes).
create or replace function public.piece_consultee(objet text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.journal_admin j
    where j.acteur_id = auth.uid()
      and j.action = 'document.consulter'
      and j.apres ->> 'chemin' = objet
      and j.created_at > now() - interval '2 minutes'
  );
$$;
revoke all on function public.piece_consultee(text) from public, anon;
grant execute on function public.piece_consultee(text) to authenticated;

drop policy if exists verifications_lecture on storage.objects;
create policy verifications_lecture on storage.objects for select to authenticated using (
  bucket_id = 'verifications'
  and (
    (storage.foldername(name))[1] = (public.ma_fiche())::text
    or (public.a_la_permission('providers.read') and public.piece_consultee(name))
  )
);
