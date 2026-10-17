-- Supervision des tâches planifiées et durées de conservation (17/10/2026).
--
-- MON-02 (audit du 16/10) : une tâche pg_cron en échec n'était signalée à personne. `superviser()`
-- lit désormais `cron.job_run_details` et alerte les Super Admins (une alerte par tâche au plus
-- toutes les 6 h, comme les autres).
--
-- ANO-041 (audit du 01/10) : la politique de confidentialité (article 7) annonce des durées que
-- rien n'appliquait. La tâche quotidienne `conservation` supprime ce qui a dépassé sa durée :
-- notifications, signalements traités, litiges clos (et leurs pièces), demandes sur les données
-- traitées. Les durées sont des paramètres (Administration → Paramètres → Confidentialité), à
-- caler sur la version validée par l'avocat ; aucune donnée ne les atteint avant octobre 2027.
-- Les réservations (avec conversations, historique certifié et dossier de clôture) et le journal
-- de l'équipe ne sont pas purgés ici : un avis publié est lié à sa réservation (suppression en
-- cascade) et l'historique est inaltérable par conception ; leur purge, dont les premières
-- échéances tombent en 2029, demande une décision sur ce qui reste (avis, preuve).

-- ─── 1. Alerte : tâche planifiée en échec ────────────────────────────────────
alter table public.alertes_supervision drop constraint if exists alertes_supervision_type_check;
alter table public.alertes_supervision add constraint alertes_supervision_type_check
  check (type in ('pic_erreurs', 'erreur_nouvelle', 'refus_permissions', 'equipe', 'authentification', 'tache'));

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

  -- Tâches planifiées en échec sur 24 h (MON-02) : rappels, clôtures, purges… qui ne tournent plus.
  for r in
    select j.jobname, count(*) as nombre, (array_agg(d.return_message order by d.start_time desc))[1] as dernier
      from cron.job_run_details d
      join cron.job j on j.jobid = d.jobid
     where d.status = 'failed' and d.start_time > now() - interval '24 hours'
     group by j.jobname
  loop
    perform public.alerter('tache', 'tache:' || r.jobname, 'Tâche planifiée en échec',
      'La tâche « ' || r.jobname || ' » a échoué ' || r.nombre || ' fois en 24 h. Dernier message : '
        || left(coalesce(r.dernier, '—'), 300));
  end loop;

  -- Conservation : erreurs 30 jours, alertes 1 an.
  delete from public.erreurs_applicatives where cree_le < now() - interval '30 days';
  delete from public.alertes_supervision where cree_le < now() - interval '1 year';
end;
$$;
revoke all on function public.superviser() from public, anon, authenticated;

-- ─── 2. Durées de conservation ────────────────────────────────────────────────
insert into public.parametres (cle, valeur, libelle, section, minimum, maximum) values
  ('conservation.notifications_mois', '12', 'Conservation des notifications (mois)', 'confidentialite', 1, 60),
  ('conservation.signalements_annees', '3', 'Conservation des signalements traités (années)', 'confidentialite', 1, 10),
  ('conservation.litiges_annees', '3', 'Conservation des litiges clos (années)', 'confidentialite', 1, 10),
  ('conservation.demandes_donnees_annees', '3', 'Conservation des demandes sur les données traitées (années)', 'confidentialite', 1, 10)
on conflict (cle) do nothing;

-- Les pièces des litiges purgés rejoignent la file des fichiers à effacer du stockage (la base n'a
-- pas le droit d'effacer un objet : la fonction admin-actions, `purger_fichiers`, s'en charge).
alter table public.fichiers_a_effacer drop constraint if exists fichiers_a_effacer_bucket_check;
alter table public.fichiers_a_effacer add constraint fichiers_a_effacer_bucket_check
  check (bucket in ('verifications', 'litiges'));

create or replace function public.purger_donnees_conservees()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  notifications integer;
  signalements integer;
  litiges integer;
  demandes integer;
  limite_litiges timestamptz := now() - make_interval(years => public.parametre_entier('conservation.litiges_annees', 3));
begin
  delete from public.notifications
   where created_at < now() - make_interval(months => public.parametre_entier('conservation.notifications_mois', 12));
  get diagnostics notifications = row_count;

  delete from public.signalements
   where statut in ('traite', 'rejete')
     and coalesce(traite_le, created_at) < now() - make_interval(years => public.parametre_entier('conservation.signalements_annees', 3));
  get diagnostics signalements = row_count;

  insert into public.fichiers_a_effacer (bucket, chemin)
  select 'litiges', m.piece_chemin
    from public.litige_messages m
    join public.litiges l on l.id = m.litige_id
   where l.statut in ('resolu', 'rejete', 'clos') and coalesce(l.traite_le, l.maj_le, l.created_at) < limite_litiges
     and m.piece_chemin is not null
  on conflict (bucket, chemin) do nothing;
  delete from public.litiges
   where statut in ('resolu', 'rejete', 'clos') and coalesce(traite_le, maj_le, created_at) < limite_litiges;
  get diagnostics litiges = row_count;

  delete from public.demandes_donnees
   where statut in ('traitee', 'refusee')
     and coalesce(traite_le, created_at) < now() - make_interval(years => public.parametre_entier('conservation.demandes_donnees_annees', 3));
  get diagnostics demandes = row_count;

  return jsonb_build_object('notifications', notifications, 'signalements', signalements,
                            'litiges', litiges, 'demandes_donnees', demandes);
end;
$$;
revoke all on function public.purger_donnees_conservees() from public, anon, authenticated;

select cron.unschedule('conservation') where exists (select 1 from cron.job where jobname = 'conservation');
select cron.schedule('conservation', '40 3 * * *', 'select public.purger_donnees_conservees()');
