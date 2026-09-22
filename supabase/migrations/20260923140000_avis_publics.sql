-- Les avis sont publics, mais les profils ne le sont pas : un visiteur ne peut
-- pas lire la table profils. Cette vue n'expose que ce qu'un avis doit montrer
-- de son auteur — prénom et initiales, jamais l'e-mail ni le nom complet.
-- security_invoker désactivé : c'est la vue qui décide, pas les policies de
-- profils ; les colonnes listées ici sont donc la seule chose accessible.

create or replace view public.avis_publics
with (security_invoker = false) as
select
  a.id,
  a.prestataire_id,
  a.reservation_id,
  a.note,
  a.commentaire,
  a.created_at,
  split_part(coalesce(p.nom_complet, ''), ' ', 1) as prenom,
  upper(
    left(split_part(coalesce(p.nom_complet, ''), ' ', 1), 1)
    || left(split_part(coalesce(p.nom_complet, ''), ' ', 2), 1)
  ) as initiales
from public.avis a
join public.profils p on p.id = a.client_id;

comment on view public.avis_publics is
  'Avis avec le prénom et les initiales de leur auteur, pour la fiche prestataire.';

grant select on public.avis_publics to anon, authenticated;
