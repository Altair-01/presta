-- Lot P1-1 (docs/product/06) : l'historique certifié d'une réservation, visible des deux parties.
--
-- La chaîne `evenements_reservation` consignait la création, les changements de statut, l'acceptation
-- d'un devis, la fin de prestation, les litiges et la clôture. Il manquait l'envoi et le refus d'un
-- devis : les voici, par le même `consigner_evenement` (empreintes chaînées). `historique_reservation`
-- rend en plus quelques détails sans donnée personnelle (montant d'un devis, date) pour que la frise
-- dise « Devis de 25 000 FCFA envoyé », pas seulement « Devis envoyé ».
-- Aucune incidence sur les builds distribuées : elles n'appellent pas cette fonction.

alter table public.evenements_reservation drop constraint if exists evenements_reservation_type_check;
alter table public.evenements_reservation add constraint evenements_reservation_type_check
  check (type in ('reprise', 'creee', 'confirmee', 'refusee', 'annulee', 'devis_envoye', 'devis_refuse',
                  'devis_accepte', 'prestation_declaree', 'prestation_validee', 'prestation_contestee',
                  'litige_ouvert', 'litige_clos', 'cloturee'));

/** Devis envoyé (ou remplacé par un nouveau) et devis refusé, dans la chaîne de la réservation. */
create or replace function public.propositions_historique_envoi()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.consigner_evenement(new.reservation_id, 'devis_envoye',
      jsonb_build_object('proposition', new.id, 'total_fcfa', new.total_fcfa));
  elsif new.statut = 'refusee' and old.statut is distinct from 'refusee' then
    perform public.consigner_evenement(new.reservation_id, 'devis_refuse',
      jsonb_build_object('proposition', new.id, 'total_fcfa', new.total_fcfa));
  end if;
  return new;
end;
$$;
revoke all on function public.propositions_historique_envoi() from public, anon, authenticated;

drop trigger if exists propositions_historique_envoi on public.propositions;
create trigger propositions_historique_envoi
  after insert or update of statut on public.propositions
  for each row execute function public.propositions_historique_envoi();

/**
 * Historique d'une réservation pour ses parties (et l'équipe) : rang, type, date, rôle de l'auteur,
 * méthode, empreinte — ni IP, ni navigateur, ni identité de l'auteur. `details` ne reprend que des
 * clés sans donnée personnelle.
 */
create or replace function public.historique_reservation(reservation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r public.reservations;
begin
  select * into r from public.reservations where id = historique_reservation.reservation;
  if r.id is null or not public.voit_la_reservation(r) then
    raise exception 'Réservation introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('rang', e.rang, 'type', e.type, 'le', e.cree_le, 'role', e.acteur_role,
                                        'methode', e.methode, 'hash', e.hash,
                                        'details', (select coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
                                                      from jsonb_each(e.donnees) as d(k, v)
                                                     where k in ('total_fcfa', 'date', 'ancienne_date', 'nouvelle_date', 'issue')))
                     order by e.rang)
      from public.evenements_reservation e where e.reservation_id = r.id), '[]'::jsonb);
end;
$$;
