-- État de l'envoi des e-mails, dans la supervision (08/10/2026).
--
-- Tous les e-mails de la base (alertes de supervision comprises) partent par
-- Resend avec la clé rangée dans Vault (`resend_api_key`). Sans elle,
-- `envoyer_email` se tait : aucune erreur, aucun e-mail, et l'équipe ne le
-- sait pas. `admin_supervision` dit désormais si la clé est posée (jamais sa
-- valeur), combien d'e-mails sont partis et ce que Resend en a dit, et si les
-- alertes ont au moins un destinataire.

create or replace function public.etat_emails(depuis timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  cle boolean;
  reponses jsonb;
begin
  select exists (select 1 from vault.decrypted_secrets
                  where name = 'resend_api_key' and length(btrim(coalesce(decrypted_secret, ''))) > 0)
    into cle;

  -- pg_net ne garde ses réponses que quelques heures : au-delà, « sans réponse ».
  select jsonb_build_object(
           'envoyes', count(*),
           'acceptes', count(*) filter (where r.status_code between 200 and 299),
           'refuses', count(*) filter (where r.status_code >= 300 or r.timed_out or r.error_msg is not null),
           'sans_reponse', count(*) filter (where r.id is null),
           'dernier_envoi', max(e.created_at),
           'derniere_erreur', (
             select jsonb_build_object(
                      'le', e2.created_at,
                      'statut', r2.status_code,
                      'message', public.texte_erreur_masque(
                        coalesce(r2.error_msg, substring(r2.content from '"message"\s*:\s*"([^"]*)"'), r2.content), 300))
               from public.envois_email e2
               join net._http_response r2 on r2.id = e2.requete_id
              where e2.created_at > depuis
                and (r2.status_code >= 300 or r2.timed_out or r2.error_msg is not null)
              order by e2.created_at desc
              limit 1))
    into reponses
    from public.envois_email e
    left join net._http_response r on r.id = e.requete_id
   where e.created_at > depuis;

  return reponses || jsonb_build_object(
    'cle', cle,
    'destinataires_alertes', (
      select count(*) from public.admin_membres m
        join auth.users u on u.id = m.profil_id
       where public.permission_de(m.profil_id, 'admins.manage')
         and public.email_envoyable(u.email)));
end;
$$;
revoke all on function public.etat_emails(timestamptz) from public, anon, authenticated;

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
    'emails', public.etat_emails(depuis),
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
