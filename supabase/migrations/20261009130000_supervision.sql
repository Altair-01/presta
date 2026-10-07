-- Supervision des erreurs et alertes de sécurité (ANO-014, 07/10/2026).
--
-- Une panne, une régression ou une attaque passait inaperçue jusqu'au
-- signalement d'un utilisateur. Sans nouveau sous-traitant (tout reste dans
-- la base, déjà chez Supabase) :
--
--   - erreurs_applicatives : les erreurs du site (navigateur et serveur) et de
--     l'application, envoyées par signaler_erreur(). Ni adresse IP, ni contenu
--     saisi : message et pile tronqués, adresses e-mail, numéros, identifiants
--     et jetons masqués. Conservées 30 jours ;
--   - alertes_supervision : ce que la tâche « supervision » (toutes les 15 min)
--     a signalé aux Super Admins par e-mail — pic d'erreurs, erreur jamais vue,
--     refus de permission en série, changement dans l'équipe, réinitialisations
--     répétées ou comptes multiples sur une même adresse IP (les règles de la
--     page Sécurité). Une même alerte ne repart pas avant 6 h, et le courriel ne
--     contient ni adresse e-mail ni adresse IP ;
--   - admin_supervision() : la page Supervision de l'administration
--     (`security.read`).
--
-- Aucune donnée existante ne change.

-- ─── Erreurs ───────────────────────────────────────────────────────────────
create table public.erreurs_applicatives (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  source text not null check (source in ('site', 'serveur', 'appli')),
  plateforme text check (char_length(plateforme) <= 20),
  version text check (char_length(version) <= 40),
  message text not null check (char_length(message) <= 500),
  pile text check (char_length(pile) <= 4000),
  adresse text check (char_length(adresse) <= 300),
  empreinte text not null check (char_length(empreinte) = 32),
  -- Qui l'a rencontrée, pour recouper avec un signalement ; effacé avec le compte.
  profil_id uuid references public.profils (id) on delete set null
);
create index erreurs_applicatives_date_idx on public.erreurs_applicatives (cree_le desc);
create index erreurs_applicatives_empreinte_idx on public.erreurs_applicatives (empreinte, cree_le desc);
alter table public.erreurs_applicatives enable row level security;
revoke all on public.erreurs_applicatives from anon, authenticated;

/** Masque ce qui pourrait identifier quelqu'un dans un message d'erreur. */
create or replace function public.texte_erreur_masque(t text, longueur integer)
returns text
language sql
immutable
set search_path = public
as $$
  select left(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(coalesce(t, ''),
            'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)?', '[jeton]', 'g'),
          '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[e-mail]', 'g'),
        '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', '[id]', 'g'),
      '\+?[0-9][0-9 .-]{7,}[0-9]', '[numéro]', 'g'),
    longueur);
$$;

/**
 * Remontée d'une erreur, par le site ou l'application (visiteurs compris).
 * Bornée : 20 occurrences d'une même erreur par 10 minutes, 300 erreurs par
 * heure en tout ; au-delà, rien n'est écrit (le pic, lui, est déjà connu).
 */
create or replace function public.signaler_erreur(source text, message text, pile text default null,
                                                  adresse text default null, plateforme text default null,
                                                  version text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  m text := nullif(btrim(public.texte_erreur_masque(message, 500)), '');
  p text := nullif(public.texte_erreur_masque(pile, 4000), '');
  -- L'adresse sans paramètres ni fragment, les identifiants réduits à leur modèle.
  a text := nullif(public.texte_erreur_masque(split_part(split_part(adresse, '?', 1), '#', 1), 300), '');
  e text;
begin
  if signaler_erreur.source not in ('site', 'serveur', 'appli') or m is null then
    return;
  end if;
  -- Même erreur : même source, même message (chiffres neutralisés), même première ligne de pile.
  e := md5(signaler_erreur.source || '|' || regexp_replace(m, '[0-9]+', '#', 'g') || '|'
           || coalesce(regexp_replace(split_part(p, E'\n', 2), ':[0-9]+:[0-9]+', '', 'g'), ''));
  if (select count(*) from public.erreurs_applicatives where empreinte = e and cree_le > now() - interval '10 minutes') >= 20
     or (select count(*) from public.erreurs_applicatives where cree_le > now() - interval '1 hour') >= 300 then
    return;
  end if;
  insert into public.erreurs_applicatives (source, plateforme, version, message, pile, adresse, empreinte, profil_id)
  values (signaler_erreur.source, left(signaler_erreur.plateforme, 20), left(signaler_erreur.version, 40), m, p, a, e, auth.uid());
end;
$$;
revoke all on function public.signaler_erreur(text, text, text, text, text, text) from public;
grant execute on function public.signaler_erreur(text, text, text, text, text, text) to anon, authenticated;

-- ─── Alertes ───────────────────────────────────────────────────────────────
create table public.alertes_supervision (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  type text not null check (type in ('pic_erreurs', 'erreur_nouvelle', 'refus_permissions', 'equipe', 'authentification')),
  cle text not null check (char_length(cle) <= 200),
  resume text not null check (char_length(resume) <= 1000)
);
create index alertes_supervision_cle_idx on public.alertes_supervision (cle, cree_le desc);
create index alertes_supervision_date_idx on public.alertes_supervision (cree_le desc);
alter table public.alertes_supervision enable row level security;
revoke all on public.alertes_supervision from anon, authenticated;

insert into public.parametres (cle, valeur, libelle, section, minimum, maximum)
values ('supervision.seuil_erreurs_heure', '20', 'Erreurs en une heure au-delà desquelles l''équipe est alertée', 'securite', 5, 1000)
on conflict (cle) do nothing;

/** Note l'alerte et l'envoie aux Super Admins, sauf si la même est partie il y a moins de 6 h. */
create or replace function public.alerter(type text, cle text, titre text, resume text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  destinataire uuid;
  lien text := 'https://prestakonnect.com/admin/supervision';
begin
  if exists (select 1 from public.alertes_supervision a
              where a.cle = alerter.cle and a.cree_le > now() - interval '6 hours') then
    return;
  end if;
  insert into public.alertes_supervision (type, cle, resume) values (alerter.type, left(alerter.cle, 200), left(alerter.resume, 1000));
  for destinataire in
    select m.profil_id from public.admin_membres m where public.permission_de(m.profil_id, 'admins.manage')
  loop
    perform public.envoyer_email(destinataire, 'alerte', null, 'Presta Konnect · ' || titre,
      public.email_html('fr', titre, left(alerter.resume, 1000), null, 'Ouvrir la supervision', lien, null),
      public.email_texte(titre, left(alerter.resume, 1000), null, lien, null));
  end loop;
end;
$$;
revoke all on function public.alerter(text, text, text, text) from public, anon, authenticated;

/** Tâche « supervision » : ce qui mérite l'attention de l'équipe depuis 15 minutes. */
create or replace function public.superviser()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  seuil integer := public.parametre_entier('supervision.seuil_erreurs_heure', 20);
  n integer;
  r record;
begin
  -- Pic d'erreurs sur la dernière heure.
  select count(*) into n from public.erreurs_applicatives where cree_le > now() - interval '1 hour';
  if n >= seuil then
    perform public.alerter('pic_erreurs', 'pic_erreurs',
      'Pic d''erreurs', n || ' erreurs en une heure (seuil : ' || seuil || '). La page Supervision les regroupe.');
  end if;

  -- Erreur jamais vue avant les 15 dernières minutes : souvent une régression.
  for r in
    select e.empreinte, min(e.message) as message, min(e.source) as source, count(*) as nombre
      from public.erreurs_applicatives e
     where e.cree_le > now() - interval '15 minutes'
       and not exists (select 1 from public.erreurs_applicatives v
                        where v.empreinte = e.empreinte and v.cree_le <= now() - interval '15 minutes')
     group by e.empreinte
     limit 5
  loop
    perform public.alerter('erreur_nouvelle', 'erreur:' || r.empreinte, 'Nouvelle erreur',
      'Source : ' || r.source || ' (' || r.nombre || ' fois). ' || r.message);
  end loop;

  -- Refus de permission en série : quelqu'un essaie ce que son rôle n'autorise pas.
  for r in
    select j.acteur_id, count(*) as nombre
      from public.journal_admin j
     where j.resultat = 'refus' and j.created_at > now() - interval '1 hour' and j.acteur_id is not null
     group by j.acteur_id
    having count(*) >= 5
  loop
    perform public.alerter('refus_permissions', 'refus:' || r.acteur_id,
      'Refus de permission en série',
      r.nombre || ' actions refusées en une heure pour le compte ' || coalesce((select nom_complet from public.profils where id = r.acteur_id), r.acteur_id::text)
        || '. Le journal d''audit les détaille.');
  end loop;

  -- Changements dans l'équipe : ajout, rôle, retrait, second facteur retiré.
  for r in
    select j.id, j.action, j.ressource_id, a.nom_complet as acteur
      from public.journal_admin j
      left join public.profils a on a.id = j.acteur_id
     where j.action in ('equipe.ajouter', 'equipe.changer_role', 'equipe.retirer', 'equipe.retirer_facteur')
       and j.resultat = 'succes' and j.created_at > now() - interval '15 minutes'
  loop
    perform public.alerter('equipe', 'equipe:' || r.id, 'Changement dans l''équipe',
      case r.action
        when 'equipe.ajouter' then 'Un membre a été ajouté à l''équipe'
        when 'equipe.changer_role' then 'Le rôle d''un membre a changé'
        when 'equipe.retirer' then 'Un membre a été retiré de l''équipe'
        else 'Le second facteur d''un membre a été retiré'
      end || ' par ' || coalesce(r.acteur, 'un membre') || '. Si ce n''est pas attendu, vérifiez le journal d''audit.');
  end loop;

  -- Authentification (règles de la page Sécurité, sur 24 h) : réinitialisations
  -- répétées pour un même compte, nombreux comptes depuis une même adresse IP.
  for r in
    select md5(coalesce(e.payload -> 'traits' ->> 'user_email', e.payload ->> 'actor_id', '')) as cle, count(*) as nombre
      from auth.audit_log_entries e
     where e.created_at > now() - interval '24 hours' and e.payload ->> 'action' = 'user_recovery_requested'
     group by 1 having count(*) >= 5
  loop
    perform public.alerter('authentification', 'recuperation:' || r.cle, 'Réinitialisations répétées',
      r.nombre || ' demandes de réinitialisation du mot de passe en 24 h pour un même compte. La page Sécurité le nomme.');
  end loop;
  for r in
    select md5(e.ip_address) as cle, count(distinct e.payload ->> 'actor_id') as comptes
      from auth.audit_log_entries e
     where e.created_at > now() - interval '24 hours' and e.payload ->> 'action' = 'login' and e.ip_address <> ''
     group by 1 having count(distinct e.payload ->> 'actor_id') >= 5
  loop
    perform public.alerter('authentification', 'ip:' || r.cle, 'Comptes multiples sur une même adresse',
      r.comptes || ' comptes différents connectés depuis une même adresse IP en 24 h. La page Sécurité la montre.');
  end loop;

  -- Conservation : erreurs 30 jours, alertes 1 an.
  delete from public.erreurs_applicatives where cree_le < now() - interval '30 days';
  delete from public.alertes_supervision where cree_le < now() - interval '1 year';
end;
$$;
revoke all on function public.superviser() from public, anon, authenticated;

select cron.schedule('supervision', '*/15 * * * *', 'select public.superviser()');

-- ─── Administration ────────────────────────────────────────────────────────
/** Page Supervision : erreurs regroupées, alertes envoyées. */
create or replace function public.admin_supervision(jours integer default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  depuis timestamptz := now() - make_interval(days => least(greatest(coalesce(jours, 7), 1), 30));
begin
  perform public.exiger('security.read');
  return jsonb_build_object(
    'depuis', depuis,
    'total', (select count(*) from public.erreurs_applicatives where cree_le > depuis),
    'derniere_heure', (select count(*) from public.erreurs_applicatives where cree_le > now() - interval '1 hour'),
    'seuil', public.parametre_entier('supervision.seuil_erreurs_heure', 20),
    'erreurs', coalesce((
      select jsonb_agg(g order by g.derniere desc)
        from (
          select e.empreinte,
                 (array_agg(e.message order by e.cree_le desc))[1] as message,
                 (array_agg(e.pile order by e.cree_le desc))[1] as pile,
                 (array_agg(e.adresse order by e.cree_le desc))[1] as adresse,
                 min(e.source) as source,
                 array_remove(array_agg(distinct e.plateforme), null) as plateformes,
                 array_remove(array_agg(distinct e.version), null) as versions,
                 count(*) as nombre,
                 count(distinct e.profil_id) as personnes,
                 min(e.cree_le) as premiere,
                 max(e.cree_le) as derniere
            from public.erreurs_applicatives e
           where e.cree_le > depuis
           group by e.empreinte
           order by max(e.cree_le) desc
           limit 100
        ) g), '[]'::jsonb),
    'alertes', coalesce((
      select jsonb_agg(jsonb_build_object('type', a.type, 'resume', a.resume, 'le', a.cree_le) order by a.cree_le desc)
        from (select * from public.alertes_supervision where cree_le > depuis order by cree_le desc limit 50) a), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_supervision(integer) from public, anon;
grant execute on function public.admin_supervision(integer) to authenticated;
