-- Lot P1-2 (docs/product/06, décision D6) : « Mon activité », le tableau de bord du prestataire dans
-- l'espace Réservations. Une seule lecture, agrégée en base, sur les vraies données : ce qui attend
-- une réponse, la journée, les prochains rendez-vous, les devis envoyés, les clôtures et les litiges.
-- Cinq éléments par bloc au plus, et le compte total à part. Rien pour qui n'a pas de fiche (null).
-- Nouvelle fonction : aucune incidence sur les builds distribuées.

/** Une réservation telle que le tableau de bord la montre (ni contact, ni adresse). */
create or replace function public.activite_ligne(r public.reservations)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', r.id, 'conversation_id', r.conversation_id, 'client', public.nom_client(r.client_id),
    'statut', r.statut, 'date_evenement', r.date_evenement, 'type_creneau', r.type_creneau,
    'heure_debut', r.heure_debut, 'duree_heures', r.duree_heures, 'date_fin', r.date_fin,
    'prestation_titre', r.prestation_titre, 'prestation_mecanique', r.prestation_mecanique,
    'urgence', r.urgence, 'hors_calendrier', r.hors_calendrier, 'serie_occurrences', r.serie_occurrences,
    'reponse_attendue_avant', r.reponse_attendue_avant, 'signalee_sans_reponse_le', r.signalee_sans_reponse_le,
    'etat_prestation', r.etat_prestation, 'validation_echeance', r.validation_echeance,
    'prix_convenu_fcfa', r.prix_convenu_fcfa);
$$;
revoke all on function public.activite_ligne(public.reservations) from public, anon, authenticated;

create or replace function public.mon_activite()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  presta uuid;
  maintenant timestamp := now() at time zone 'Africa/Dakar';
  aujourdhui date := (now() at time zone 'Africa/Dakar')::date;
begin
  select id into presta from public.prestataires where profil_id = auth.uid();
  if presta is null then
    return null;
  end if;

  return (
    with miennes as (
      select r.* from public.reservations r where r.prestataire_id = presta
    ),
    -- Demandes à répondre : la première date d'une série, et pas une demande dont le créneau a
    -- commencé (elle ne se confirme plus : demandeDepassee côté écrans).
    a_repondre as (
      select m.* from miennes m
       where m.statut = 'en_attente' and coalesce(m.serie_rang, 1) = 1
         and (m.hors_calendrier or m.date_evenement > aujourdhui
              or (m.date_evenement = aujourdhui and (m.type_creneau <> 'horaire' or m.heure_debut > maintenant::time)))
         and not exists (select 1 from public.propositions p where p.reservation_id = m.id and p.statut = 'envoyee'
                                                                and p.valable_jusqu_au > now())
    ),
    du_jour as (
      select m.* from miennes m
       where m.statut = 'confirmee' and m.date_evenement <= aujourdhui
         and coalesce(m.date_fin, m.date_evenement) >= aujourdhui
    ),
    a_venir as (
      select m.* from miennes m
       where m.statut = 'confirmee' and m.date_evenement > aujourdhui and m.date_evenement <= aujourdhui + 7
    ),
    devis as (
      select m::public.reservations as resa, p.total_fcfa, p.valable_jusqu_au from miennes m
        join public.propositions p on p.reservation_id = m.id
       where m.statut = 'en_attente' and p.statut = 'envoyee' and p.valable_jusqu_au > now()
    ),
    -- À déclarer terminées (dès le jour de la prestation), ou déclarées et en attente du client.
    clotures as (
      select m.* from miennes m
       where (m.statut = 'confirmee' and m.etat_prestation = 'a_venir' and m.date_evenement <= aujourdhui)
          or m.etat_prestation = 'declaree_terminee'
    ),
    litiges_ouverts as (
      select m::public.reservations as resa, l.id as litige_id, l.statut as litige_statut from miennes m
        join public.litiges l on l.reservation_id = m.id
       where l.statut in ('ouvert', 'en_examen', 'attente_infos')
    )
    select jsonb_build_object(
      'a_repondre', jsonb_build_object(
        'nombre', (select count(*) from a_repondre),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x) order by x.reponse_attendue_avant)
                                from (select * from a_repondre order by reponse_attendue_avant limit 5) x), '[]')),
      'aujourdhui', jsonb_build_object(
        'nombre', (select count(*) from du_jour),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x) order by x.heure_debut nulls first)
                                from (select * from du_jour order by heure_debut nulls first limit 5) x), '[]')),
      'a_venir', jsonb_build_object(
        'nombre', (select count(*) from a_venir),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x) order by x.date_evenement, x.heure_debut nulls first)
                                from (select * from a_venir order by date_evenement, heure_debut nulls first limit 5) x), '[]')),
      'devis', jsonb_build_object(
        'nombre', (select count(*) from devis),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x.resa) || jsonb_build_object('total_fcfa', x.total_fcfa,
                                                 'valable_jusqu_au', x.valable_jusqu_au) order by x.valable_jusqu_au)
                                from (select * from devis order by valable_jusqu_au limit 5) x), '[]')),
      'clotures', jsonb_build_object(
        'nombre', (select count(*) from clotures),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x) order by x.date_evenement)
                                from (select * from clotures order by date_evenement limit 5) x), '[]')),
      'litiges', jsonb_build_object(
        'nombre', (select count(*) from litiges_ouverts),
        'elements', coalesce((select jsonb_agg(public.activite_ligne(x.resa) || jsonb_build_object('litige_id', x.litige_id,
                                                 'litige_statut', x.litige_statut) order by (x.resa).date_evenement)
                                from (select * from litiges_ouverts order by (resa).date_evenement limit 5) x), '[]'))
    )
  );
end;
$$;
revoke all on function public.mon_activite() from public, anon;
grant execute on function public.mon_activite() to authenticated, service_role;
