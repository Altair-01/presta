-- Droit d'accès : export complet des données d'une personne (audit du
-- 01/10/2026, ANO-040).
--
-- L'export préparé par l'équipe omettait des données qui concernent la
-- personne : avis reçus, litiges, devis, signalements faits, blocages, dossier
-- de vérification, prestations, fichiers déposés. On les ajoute, en s'en
-- tenant à ce qui la concerne : un avis reçu sans l'identité de son auteur,
-- les seuls messages de litige qu'elle a écrits (jamais les notes internes de
-- l'équipe), la liste des fichiers (l'équipe les récupère par ses outils).
-- Le périmètre exact (motifs de modération, textes d'autrui) reste à valider
-- avec un juriste.

create or replace function public.admin_exporter_donnees(demande uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.demandes_donnees;
  personne uuid;
  fiche uuid;
  res jsonb;
begin
  perform public.exiger('privacy.manage');
  select * into d from public.demandes_donnees where id = demande;
  if not found then
    raise exception 'Introuvable' using errcode = 'PT404', hint = 'introuvable';
  end if;
  if d.type not in ('acces', 'export') or d.statut <> 'en_cours' or d.profil_id is null then
    raise exception 'Export réservé à une demande d''accès ou de portabilité en cours, liée à un compte'
      using errcode = 'P0001', hint = 'export_non_autorise';
  end if;
  personne := d.profil_id;
  select id into fiche from public.prestataires where profil_id = personne;

  select jsonb_build_object(
    'genere_le', now(),
    'compte', (select jsonb_build_object('email', u.email, 'inscrit_le', u.created_at, 'derniere_connexion', u.last_sign_in_at)
                 from auth.users u where u.id = personne),
    'profil', (select to_jsonb(p) - 'statut_motif' from public.profils p where p.id = personne),
    'contact', (select to_jsonb(c) from public.profils_contact c where c.profil_id = personne),
    'fiche_prestataire', (select to_jsonb(f) - 'recherche_texte' - 'recherche_zone' from public.prestataires f where f.id = fiche),
    'prestations', coalesce((select jsonb_agg(to_jsonb(pr) order by pr.ordre, pr.created_at) from public.prestations pr where pr.prestataire_id = fiche), '[]'::jsonb),
    'reservations', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.reservations r
                               where r.client_id = personne or r.prestataire_id = fiche), '[]'::jsonb),
    'devis', coalesce((select jsonb_agg(jsonb_build_object('reservation', pp.reservation_id, 'lignes', pp.lignes, 'total_fcfa', pp.total_fcfa,
                                                           'message', pp.message, 'statut', pp.statut, 'le', pp.created_at, 'repondu_le', pp.repondue_le)
                                        order by pp.created_at)
                        from public.propositions pp join public.reservations r on r.id = pp.reservation_id
                        where r.client_id = personne or r.prestataire_id = fiche), '[]'::jsonb),
    'avis_ecrits', coalesce((select jsonb_agg(jsonb_build_object('note', a.note, 'commentaire', a.commentaire, 'le', a.created_at))
                              from public.avis a where a.client_id = personne), '[]'::jsonb),
    'avis_recus', coalesce((select jsonb_agg(jsonb_build_object('note', a.note, 'commentaire', a.commentaire, 'le', a.created_at,
                                                                'masque', a.masque_le is not null) order by a.created_at)
                             from public.avis a where a.prestataire_id = fiche), '[]'::jsonb),
    'favoris', coalesce((select jsonb_agg(f.prestataire_id) from public.favoris f where f.profil_id = personne), '[]'::jsonb),
    'blocages', coalesce((select jsonb_agg(jsonb_build_object('compte_bloque', b.bloque_id, 'le', b.created_at))
                           from public.blocages b where b.bloqueur_id = personne), '[]'::jsonb),
    'messages_ecrits', coalesce((select jsonb_agg(jsonb_build_object('le', m.created_at, 'type', m.type, 'contenu', m.contenu) order by m.created_at)
                                  from public.messages m where m.auteur_id = personne), '[]'::jsonb),
    'litiges', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'reservation', l.reservation_id, 'ouvert_le', l.created_at,
                                                             'ouvert_par_vous', l.ouvert_par = personne, 'motif', l.motif, 'statut', l.statut,
                                                             'decision', l.decision, 'remboursement_propose_fcfa', l.remboursement_propose_fcfa,
                                                             'traite_le', l.traite_le,
                                                             'vos_messages', coalesce((select jsonb_agg(jsonb_build_object('le', lm.created_at, 'contenu', lm.contenu,
                                                                                                                         'piece', lm.piece_chemin) order by lm.created_at)
                                                                                         from public.litige_messages lm
                                                                                        where lm.litige_id = l.id and lm.auteur_id = personne and not lm.interne), '[]'::jsonb))
                                          order by l.created_at)
                          from public.litiges l where l.ouvert_par = personne or l.partie_adverse = personne), '[]'::jsonb),
    'signalements', coalesce((select jsonb_agg(jsonb_build_object('le', s.created_at, 'cible', s.cible_type, 'motif', s.motif, 'details', s.details,
                                                                  'statut', s.statut, 'decision', s.decision) order by s.created_at)
                               from public.signalements s where s.auteur_id = personne), '[]'::jsonb),
    'verification', (select jsonb_build_object('statut', v.statut, 'soumise_le', v.soumise_le, 'examinee_le', v.examinee_le,
                                               'motif_refus', v.motif_refus,
                                               'pieces', coalesce((select jsonb_agg(jsonb_build_object('type', pv.type, 'deposee_le', pv.created_at))
                                                                     from public.pieces_verification pv where pv.prestataire_id = fiche), '[]'::jsonb))
                       from public.verifications v where v.prestataire_id = fiche),
    'notifications', coalesce((select jsonb_agg(jsonb_build_object('le', n.created_at, 'titre', n.titre, 'corps', n.corps) order by n.created_at)
                                from public.notifications n where n.destinataire_id = personne), '[]'::jsonb),
    'fichiers', jsonb_build_object(
      'photos_fiche', coalesce((select to_jsonb(f.photos) from public.prestataires f where f.id = fiche), '[]'::jsonb),
      'pieces_verification', coalesce((select jsonb_agg(pv.chemin) from public.pieces_verification pv where pv.prestataire_id = fiche), '[]'::jsonb),
      'pieces_jointes_envoyees', coalesce((select jsonb_agg(m.media_chemin) from public.messages m where m.auteur_id = personne and m.media_chemin is not null), '[]'::jsonb),
      'pieces_de_litige', coalesce((select jsonb_agg(lm.piece_chemin) from public.litige_messages lm where lm.auteur_id = personne and lm.piece_chemin is not null), '[]'::jsonb)
    )
  ) into res;
  perform public.journaliser('donnees.exporter', 'demande_donnees', d.id::text, null,
    jsonb_build_object('profil', personne));
  return res;
end;
$$;

revoke all on function public.admin_exporter_donnees(uuid) from public, anon;
grant execute on function public.admin_exporter_donnees(uuid) to authenticated;
