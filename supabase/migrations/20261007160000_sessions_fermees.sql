-- Le jeton d'une session fermée ne sert plus, nulle part.
--
-- Les jetons d'accès de Supabase sont autoportés : valables une heure, même
-- après la déconnexion, la révocation d'une session par l'équipe, un
-- changement de mot de passe ou le blocage du compte. Un jeton volé gardait
-- donc jusqu'à une heure d'accès complet à l'API (audit du 01/10/2026,
-- ANO-011 et ANO-013 ; critère bloquant « jeton réutilisable après
-- révocation »).
--
-- Chaque jeton d'utilisateur porte l'identifiant de sa session : on vérifie
-- qu'elle existe encore, et que le compte n'est pas bloqué.
--   - PostgREST appelle `verifier_session` avant chaque requête : toutes les
--     tables et toutes les fonctions de l'API sont couvertes ;
--   - des politiques restrictives couvrent ce qui ne passe pas par PostgREST :
--     les fichiers (Storage) et le temps réel (messages, notifications,
--     conversations) ;
--   - les permissions de l'équipe l'exigent aussi.
-- Un jeton sans identifiant de session (clé de service, tests de la base)
-- n'est pas concerné ; personne ne peut en fabriquer un sans le secret.

create or replace function public.session_ouverte()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    case
      when nullif(auth.jwt() ->> 'session_id', '') is null then true
      else exists (select 1 from auth.sessions s where s.id = (auth.jwt() ->> 'session_id')::uuid)
    end
    and coalesce((select p.statut_compte <> 'bloque' from public.profils p where p.id = auth.uid()), true);
$$;
revoke all on function public.session_ouverte() from public, anon;
grant execute on function public.session_ouverte() to authenticated;

create or replace function public.verifier_session()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.role() = 'authenticated' and not public.session_ouverte() then
    raise exception 'Session fermée' using errcode = 'PT401', hint = 'session_fermee';
  end if;
end;
$$;
revoke all on function public.verifier_session() from public;
grant execute on function public.verifier_session() to anon, authenticated;

alter role authenticator set pgrst.db_pre_request = 'public.verifier_session';
notify pgrst, 'reload config';

-- Fichiers et temps réel.
drop policy if exists "session_ouverte" on storage.objects;
create policy "session_ouverte" on storage.objects as restrictive for all to authenticated
  using ((select public.session_ouverte())) with check ((select public.session_ouverte()));
drop policy if exists "session_ouverte" on public.messages;
create policy "session_ouverte" on public.messages as restrictive for select to authenticated
  using ((select public.session_ouverte()));
drop policy if exists "session_ouverte" on public.notifications;
create policy "session_ouverte" on public.notifications as restrictive for select to authenticated
  using ((select public.session_ouverte()));
drop policy if exists "session_ouverte" on public.conversations;
create policy "session_ouverte" on public.conversations as restrictive for select to authenticated
  using ((select public.session_ouverte()));

-- Les permissions de l'équipe, même si la vérification de PostgREST venait à manquer.
create or replace function public.a_la_permission(permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and public.session_ouverte() and public.permission_de(auth.uid(), permission);
$$;
