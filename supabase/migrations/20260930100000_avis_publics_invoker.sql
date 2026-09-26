-- Linter Supabase « Security Definer View » sur public.avis_publics.
--
-- La vue s'exécutait avec les droits de son propriétaire, pour lire le nom de
-- l'auteur dans `profils`, fermée aux visiteurs — contournant ainsi les règles
-- d'accès de toutes les tables qu'elle lit. Désormais elle s'exécute avec les
-- droits de la personne qui interroge (security_invoker) : elle lit `avis`,
-- publique, et le prénom et les initiales passent par une fonction dont le
-- seul pouvoir est de signer un avis existant — elle ne renvoie rien pour un
-- identifiant qui n'est pas celui d'un avis, et jamais le nom complet.

create or replace function public.signature_avis(avis uuid)
returns table (prenom text, initiales text)
language sql
stable
security definer
set search_path = public
as $$
  select split_part(coalesce(p.nom_complet, ''), ' ', 1),
         upper(left(split_part(coalesce(p.nom_complet, ''), ' ', 1), 1)
               || left(split_part(coalesce(p.nom_complet, ''), ' ', 2), 1))
    from public.avis a
    join public.profils p on p.id = a.client_id
   where a.id = signature_avis.avis;
$$;

revoke all on function public.signature_avis(uuid) from public;
grant execute on function public.signature_avis(uuid) to anon, authenticated;

-- Mêmes colonnes, même ordre : les versions installées des applications la lisent.
create or replace view public.avis_publics
with (security_invoker = true)
as
select a.id,
       a.prestataire_id,
       a.note,
       a.commentaire,
       a.created_at,
       s.prenom,
       s.initiales
  from public.avis a
 cross join lateral public.signature_avis(a.id) s;

comment on view public.avis_publics is
  'Avis avec le prénom et les initiales de leur auteur, pour la fiche prestataire (droits de l''appelant).';

revoke all on public.avis_publics from anon, authenticated;
grant select on public.avis_publics to anon, authenticated;
