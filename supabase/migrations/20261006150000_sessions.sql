-- Gestion des sessions.
--
-- 1. Limites du site, réglables par l'équipe (Paramètres → Sécurité) :
--    - inactivité : sans activité pendant ce délai, le site déconnecte ;
--    - inactivité dans l'espace d'administration, plus courte : on y voit des
--      pièces d'identité et des litiges ;
--    - durée maximale d'une session sur le site, même active.
--    Le site les applique à chaque requête (proxy.ts) et dans la page (compte
--    à rebours, avertissement une minute avant). L'application mobile garde sa
--    session dans le trousseau du téléphone, comme toute application.
-- 2. Appareils connectés : chacun voit ses sessions ouvertes (navigateur,
--    application, date de dernière activité) et peut en fermer une à distance.

insert into public.parametres (cle, valeur, libelle, section, minimum, maximum) values
  ('session.inactivite_minutes', '60', 'Déconnexion après inactivité sur le site (minutes)', 'securite', 5, 1440),
  ('session.inactivite_equipe_minutes', '30', 'Déconnexion après inactivité dans l''espace d''administration (minutes)', 'securite', 5, 240),
  ('session.duree_max_jours', '30', 'Durée maximale d''une session sur le site (jours)', 'securite', 1, 90)
on conflict (cle) do nothing;

-- Lues par le site à chaque requête (mises en cache quelques minutes) : une
-- seule fonction, un seul aller-retour. Rien de sensible, lecture ouverte.
create or replace function public.limites_session()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'inactivite_minutes', public.parametre_entier('session.inactivite_minutes', 60),
    'inactivite_equipe_minutes', public.parametre_entier('session.inactivite_equipe_minutes', 30),
    'duree_max_jours', public.parametre_entier('session.duree_max_jours', 30)
  );
$$;
revoke all on function public.limites_session() from public;
grant execute on function public.limites_session() to anon, authenticated;

-- ─── Appareils connectés ──────────────────────────────────────────────────
-- Les sessions vivent dans le schéma d'authentification : on n'en montre que
-- celles de la personne qui demande, et seulement ce qui l'aide à reconnaître
-- un appareil (navigateur ou application, adresse, dates).
create or replace function public.mes_sessions()
returns table (id uuid, creee_le timestamptz, active_le timestamptz, appareil text, adresse text, courante boolean)
language sql
stable
security definer
set search_path = public, auth
as $$
  select s.id,
         s.created_at,
         greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'utc'),
         left(s.user_agent, 300),
         host(s.ip),
         s.id::text = coalesce(auth.jwt() ->> 'session_id', '')
    from auth.sessions s
   where s.user_id = auth.uid()
     and (s.not_after is null or s.not_after > now())
   order by 3 desc
   limit 50;
$$;
revoke all on function public.mes_sessions() from public, anon;
grant execute on function public.mes_sessions() to authenticated;

-- Ferme une session de la personne : son jeton de renouvellement tombe
-- aussitôt ; l'appareil perd l'accès au plus tard à l'expiration de son jeton
-- d'accès (une heure).
create or replace function public.fermer_une_session(session uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;
  delete from auth.sessions where id = session and user_id = auth.uid();
end;
$$;
revoke all on function public.fermer_une_session(uuid) from public, anon;
grant execute on function public.fermer_une_session(uuid) to authenticated;
