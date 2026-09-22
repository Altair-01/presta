-- Une prestation confirmée se termine d'elle-même une fois le créneau passé :
-- c'est ce qui ouvre le droit à l'avis. Personne n'a à cliquer « terminée ».

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in (
    'nouvelle_demande',
    'reservation_confirmee',
    'reservation_refusee',
    'demande_sans_reponse',
    'prestation_terminee'
  ));

/** Fin du créneau, en horodatage : au-delà, la prestation est passée. */
create or replace function public.fin_creneau(r public.reservations)
returns timestamptz
language sql
immutable
set search_path = public
as $$
  select case r.type_creneau
    when 'horaire' then (r.date_evenement + coalesce(r.heure_debut, '00:00'::time))::timestamptz
                        + (coalesce(r.duree_heures, 0) * interval '1 hour')
    when 'periode' then (coalesce(r.date_fin, r.date_evenement) + 1)::timestamptz
    else (r.date_evenement + 1)::timestamptz
  end;
$$;

grant execute on function public.fin_creneau(public.reservations) to anon, authenticated;

create or replace function public.cloturer_prestations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  prestation record;
  nb integer := 0;
begin
  for prestation in
    select r.id, r.client_id, p.nom_entreprise
    from public.reservations r
    join public.prestataires p on p.id = r.prestataire_id
    where r.statut = 'confirmee'
      and public.fin_creneau(r) < now()
    for update of r skip locked
  loop
    update public.reservations set statut = 'terminee' where id = prestation.id;

    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (prestation.client_id, 'prestation_terminee', 'Comment s''est passée la prestation ?',
            'Votre avis sur ' || prestation.nom_entreprise
            || ' aide les prochains clients à choisir.', prestation.id);

    nb := nb + 1;
  end loop;
  return nb;
end;
$$;

comment on function public.cloturer_prestations() is
  'Passe les réservations confirmées en terminée une fois le créneau écoulé, et invite le client à laisser son avis.';

revoke all on function public.cloturer_prestations() from public, anon, authenticated;

select cron.schedule(
  'cloturer-prestations',
  '5 * * * *',
  $$select public.cloturer_prestations()$$
);
