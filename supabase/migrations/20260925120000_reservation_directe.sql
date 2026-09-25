-- Réservation directe.
--
-- Une prestation « directe » se réserve sans attendre l'accord du prestataire :
-- le client choisit un créneau libre et c'est confirmé. Sinon le bouton
-- « Réserver » mentirait.
--
-- La politique d'insertion exige qu'une réservation naisse « en attente » : la
-- confirmation se fait donc juste après, côté serveur. Le contrôle de créneau
-- s'applique à cette confirmation comme à toute autre — deux clients ne
-- peuvent pas obtenir le même créneau.

create or replace function public.reservations_confirmer_directe()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.prestation_id is not null and not new.urgence and exists (
    select 1 from public.prestations where id = new.prestation_id and mecanique = 'instantanee'
  ) then
    update public.reservations set statut = 'confirmee'
     where id = new.id and statut = 'en_attente';
  end if;
  return null;
end;
$$;

revoke all on function public.reservations_confirmer_directe() from public, anon, authenticated;

drop trigger if exists reservations_confirmer_directe on public.reservations;
create trigger reservations_confirmer_directe
  after insert on public.reservations
  for each row execute function public.reservations_confirmer_directe();

-- Le premier message et la notification ne parlent plus de « demande » ni de
-- délai de réponse quand la réservation est directe.
create or replace function public.notifier_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  presta record;
  p public.prestations;
  creneau text;
  details text;
  champ jsonb;
  valeur text;
  opt jsonb;
  directe boolean := false;
begin
  select pr.profil_id, pr.nom_entreprise into presta
  from public.prestataires pr where pr.id = new.prestataire_id;

  if new.prestation_id is not null then
    select * into p from public.prestations where id = new.prestation_id;
  end if;

  creneau := case
    when new.urgence then 'Urgence · dès que possible'
    when new.hors_calendrier then 'À livrer pour le ' || to_char(new.date_evenement, 'DD/MM/YYYY')
    else public.resume_creneau(new)
  end;

  if tg_op = 'INSERT' then
    directe := p.mecanique = 'instantanee' and not new.urgence;
    details := case when directe then 'Réservation · ' else 'Demande de réservation · ' end || creneau
      || coalesce(E'\nPrestation : ' || p.titre, '');

    -- Les réponses, dans l'ordre des questions.
    if p.id is not null then
      for champ in select * from jsonb_array_elements(p.champs) loop
        valeur := new.reponses ->> (champ ->> 'cle');
        if valeur is not null then
          details := details || E'\n' || (champ ->> 'libelle') || ' : '
            || case champ ->> 'type'
                 when 'oui_non' then case when valeur in ('true', 'oui') then 'oui' else 'non' end
                 else valeur
               end;
        end if;
      end loop;
    else
      details := details
        || coalesce(E'\nLieu : ' || nullif(btrim(new.lieu), ''), '')
        || coalesce(E'\nPersonnes : ' || new.nb_personnes, '');
    end if;

    if new.quantite is not null then
      details := details || E'\nQuantité : ' || new.quantite || coalesce(' ' || p.unite, '');
    end if;

    for opt in select * from jsonb_array_elements(new.options_choisies) loop
      details := details || E'\nOption : ' || (opt ->> 'libelle')
        || case when (opt ->> 'quantite')::integer > 1 then ' × ' || (opt ->> 'quantite') else '' end;
    end loop;

    if new.estimation_fcfa is not null then
      details := details || E'\nEstimation : '
        || to_char(new.estimation_fcfa, 'FM999G999G999') || ' FCFA'
        || coalesce(' à ' || to_char(new.estimation_max_fcfa, 'FM999G999G999') || ' FCFA', '');
    end if;

    details := details || coalesce(E'\n\n' || nullif(btrim(new.message), ''), '');

    insert into public.messages (reservation_id, auteur_id, contenu, type)
    values (new.id, new.client_id, left(details, 2000), 'demande');

    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (presta.profil_id, 'nouvelle_demande',
            case when new.urgence then 'Demande urgente'
                 when directe then 'Nouvelle réservation'
                 else 'Nouvelle demande' end,
            coalesce(p.titre || ' · ', '') || creneau
              || case when directe then '.' else '. Vous avez 48 h pour répondre.' end, new.id);
  elsif new.statut is distinct from old.statut then
    if new.statut = 'confirmee' then
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
      values (new.client_id, 'reservation_confirmee', 'Réservation confirmée',
              presta.nom_entreprise || ' a confirmé : ' || creneau || '.', new.id);
    elsif new.statut = 'refusee' then
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
      values (new.client_id, 'reservation_refusee', 'Demande refusée',
              presta.nom_entreprise || ' n''est pas disponible : ' || creneau || '.', new.id);
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.notifier_reservation() from public, anon, authenticated;
