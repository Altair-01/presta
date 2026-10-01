-- Audit du 01/10/2026, phase 4 (API) : trois corrections.

-- ─── 1. Le compartiment public ne se liste plus (ANO-006) ───────────────
-- Un visiteur pouvait lister tous les fichiers de `fiches`, dossier par
-- dossier : les photos d'une fiche pas encore publiée, et les identifiants des
-- comptes (les dossiers portent leur nom). Les photos restent servies par leur
-- adresse publique, qui ne passe pas par ces politiques ; seule la lecture des
-- objets par l'API — liste, téléchargement authentifié — devient réservée au
-- propriétaire du dossier, qui en a besoin pour remplacer ou retirer ses photos.
drop policy if exists "fiches_lecture_publique" on storage.objects;
create policy "fiches_lecture_proprietaire" on storage.objects
  for select to authenticated
  using (bucket_id = 'fiches' and (storage.foldername(name))[1] = auth.uid()::text);

-- ─── 2. Un seul signalement ouvert par personne et par cible (ANO-007) ──
-- signaler() réutilisait le signalement ouvert, mais dix appels simultanés
-- passaient tous ce contrôle : la file de modération se remplissait de
-- doublons. L'unicité est désormais tenue par la base.
create unique index if not exists signalements_ouvert_unique
  on public.signalements (auteur_id, cible_type, cible_id)
  where statut in ('ouvert', 'en_cours');

do $$
begin
  execute replace(
    pg_get_functiondef('public.signaler(text, uuid, text, text)'::regprocedure),
    $a$  insert into public.signalements (auteur_id, cible_type, cible_id, cible_profil_id, motif, details, extrait, gravite)
  values (moi, signaler.cible_type, signaler.cible_id, visee, signaler.motif,
          nullif(left(btrim(coalesce(details, '')), 2000), ''), left(texte, 2000),
          case when signaler.motif in ('arnaque', 'harcelement') then 'haute' else 'moyenne' end)
  returning id into existant;
  return existant;$a$,
    $b$  begin
    insert into public.signalements (auteur_id, cible_type, cible_id, cible_profil_id, motif, details, extrait, gravite)
    values (moi, signaler.cible_type, signaler.cible_id, visee, signaler.motif,
            nullif(left(btrim(coalesce(details, '')), 2000), ''), left(texte, 2000),
            case when signaler.motif in ('arnaque', 'harcelement') then 'haute' else 'moyenne' end)
    returning id into existant;
  exception when unique_violation then
    -- Un appel simultané l'a enregistré : c'est le même signalement.
    select s.id into existant from public.signalements s
     where s.auteur_id = moi and s.cible_type = signaler.cible_type and s.cible_id = signaler.cible_id
       and s.statut in ('ouvert', 'en_cours');
  end;
  return existant;$b$
  );
  if pg_get_functiondef('public.signaler(text, uuid, text, text)'::regprocedure) not like '%unique_violation%' then
    raise exception 'signaler() : remplacement non appliqué';
  end if;
end;
$$;

-- ─── 3. Les visiteurs n'ont plus aucun droit sur les tables privées (ANO-008) ─
-- La RLS ne leur rendait déjà aucune ligne. Retirer aussi les droits ferme la
-- porte à une politique future trop large, et la description publique de
-- l'API cesse de lister ces tables et leurs colonnes.
revoke all on table
  public.appareils, public.conversations, public.messages, public.notifications,
  public.pieces_verification, public.profils, public.profils_contact, public.propositions,
  public.reservations, public.verifications, public.favoris
from anon;
