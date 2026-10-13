-- La fiche d'administration d'un prestataire dit la nature de pièce déclarée, le mode de
-- contrôle et la date d'effacement des pièces (13/10/2026).
create or replace function public.admin_prestataire(fiche uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  res jsonb;
begin
  perform public.exiger('providers.read');
  select jsonb_build_object(
    'fiche', to_jsonb(f) - 'recherche_texte' - 'recherche_zone',
    'metier', m.label, 'famille', fam.label, 'region_nom', rg.nom,
    'titulaire', jsonb_build_object('id', p.id, 'nom', p.nom_complet, 'email', u.email, 'statut', p.statut_compte,
                   'statut_motif', p.statut_motif, 'statut_depuis', p.statut_depuis, 'inscrit_le', p.created_at,
                   'derniere_connexion', u.last_sign_in_at,
                   'equipe', exists (select 1 from public.admin_membres am where am.profil_id = p.id)),
    'verification', (select jsonb_build_object('statut', v.statut, 'motif_refus', v.motif_refus,
                              'soumise_le', v.soumise_le, 'examinee_le', v.examinee_le, 'examinee_par', e.nom_complet,
                              'identite_piece', v.identite_piece, 'identite_mode', v.identite_mode,
                              'pieces_effacees_le', v.pieces_effacees_le)
                       from public.verifications v left join public.profils e on e.id = v.examinee_par
                      where v.prestataire_id = f.id),
    'pieces', coalesce((select jsonb_agg(jsonb_build_object('id', pv.id, 'type', pv.type, 'chemin', pv.chemin,
                                  'depose_le', pv.created_at) order by pv.type, pv.created_at)
                          from public.pieces_verification pv where pv.prestataire_id = f.id), '[]'::jsonb),
    'prestations', coalesce((select jsonb_agg(to_jsonb(pr) || jsonb_build_object(
                                  'nb_options', (select count(*) from public.prestation_options o where o.prestation_id = pr.id))
                                order by pr.ordre)
                               from public.prestations pr where pr.prestataire_id = f.id), '[]'::jsonb),
    'disponibilites', coalesce((select jsonb_agg(jsonb_build_object('jour', d.jour_semaine, 'debut', d.heure_debut,
                                   'fin', d.heure_fin) order by d.jour_semaine, d.heure_debut)
                                  from public.disponibilites_hebdo d where d.prestataire_id = f.id), '[]'::jsonb),
    'stats', jsonb_build_object(
      'reservations', (select count(*) from public.reservations r where r.prestataire_id = f.id),
      'en_attente', (select count(*) from public.reservations r where r.prestataire_id = f.id and r.statut = 'en_attente'),
      'confirmees', (select count(*) from public.reservations r where r.prestataire_id = f.id and r.statut = 'confirmee'),
      'terminees', (select count(*) from public.reservations r where r.prestataire_id = f.id and r.statut = 'terminee'),
      'refusees', (select count(*) from public.reservations r where r.prestataire_id = f.id and r.statut = 'refusee'),
      'annulees', (select count(*) from public.reservations r where r.prestataire_id = f.id and r.statut = 'annulee'),
      'sans_reponse', (select count(*) from public.reservations r
                        where r.prestataire_id = f.id and r.signalee_sans_reponse_le is not null),
      'clients', (select count(distinct r.client_id) from public.reservations r where r.prestataire_id = f.id),
      'revenus_declares', (select coalesce(sum(public.montant_reservation(r)), 0) from public.reservations r
                            where r.prestataire_id = f.id and r.statut = 'terminee'),
      'revenus_30j', (select coalesce(sum(public.montant_reservation(r)), 0) from public.reservations r
                       where r.prestataire_id = f.id and r.statut = 'terminee' and r.terminee_le >= now() - interval '30 days'),
      'note', s.note_moyenne, 'nb_avis', coalesce(s.nb_avis, 0)
    ),
    'avis', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'note', a.note, 'commentaire', a.commentaire,
                           'le', a.created_at, 'auteur', sa.prenom, 'reservation', a.reservation_id) order by a.created_at desc)
                        from (select * from public.avis where prestataire_id = f.id order by created_at desc limit 30) a
                        cross join lateral public.signature_avis(a.id) sa), '[]'::jsonb),
    'journal', coalesce((
      select jsonb_agg(jsonb_build_object('id', j.id, 'le', j.created_at, 'action', j.action, 'acteur', ac.nom_complet,
                         'raison', j.raison, 'resultat', j.resultat) order by j.created_at desc)
        from (select * from public.journal_admin
               where (ressource = 'prestataire' and ressource_id = f.id::text)
                  or (ressource = 'profil' and ressource_id = f.profil_id::text)
               order by created_at desc limit 40) j
        left join public.profils ac on ac.id = j.acteur_id), '[]'::jsonb)
  ) into res
  from public.prestataires f
  join public.profils p on p.id = f.profil_id
  join auth.users u on u.id = f.profil_id
  join public.categories m on m.id = f.category_id
  left join public.categories fam on fam.id = m.parent_id
  left join public.regions rg on rg.code = f.region
  left join public.prestataires_stats s on s.prestataire_id = f.id
  where f.id = fiche;
  if res is null then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  return res;
end;
$$;
