-- Annulation d'une demande par le client (SCRUM-20).
--
-- La base l'autorisait déjà (une demande en attente peut passer à « annulée »
-- par son client, et la série suit sa première date), mais aucun écran ne
-- l'exposait et le prestataire n'était pas prévenu. Les applications
-- proposent désormais « Annuler ma demande » ; le prestataire reçoit une
-- notification, dans sa langue.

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
  langue text;
  delai integer := public.parametre_entier('reservation.delai_reponse_heures', 48);
begin
  -- Les occurrences suivantes d'une série suivent la première : elle seule
  -- a sa carte dans le fil et ses notifications.
  if coalesce(new.serie_rang, 1) > 1 then
    return new;
  end if;

  select pr.profil_id, pr.nom_entreprise into presta
  from public.prestataires pr where pr.id = new.prestataire_id;

  if new.prestation_id is not null then
    select * into p from public.prestations where id = new.prestation_id;
  end if;

  creneau := public.moment_reservation(new, 'fr');

  if tg_op = 'INSERT' then
    directe := p.mecanique = 'instantanee' and not new.urgence;
    details := case when directe then 'Réservation · ' else 'Demande de réservation · ' end || creneau
      || coalesce(E'\nPrestation : ' || p.titre, '')
      || coalesce(E'\nRépétition : ' || public.libelle_serie(new.serie_frequence, new.serie_occurrences), '');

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

    langue := public.langue_de(presta.profil_id);
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (presta.profil_id, 'nouvelle_demande',
            case when new.urgence then public.selon_langue(langue, 'Demande urgente', 'Urgent request')
                 when directe then public.selon_langue(langue, 'Nouvelle réservation', 'New booking')
                 else public.selon_langue(langue, 'Nouvelle demande', 'New request') end,
            coalesce(p.titre || ' · ', '') || public.moment_reservation(new, langue)
              || case when directe then '.'
                      else public.selon_langue(langue,
                             '. Vous avez ' || delai || ' h pour répondre.',
                             '. You have ' || delai || ' h to reply.') end,
            new.id);
  elsif new.statut is distinct from old.statut then
    langue := public.langue_de(new.client_id);
    if new.statut = 'confirmee' then
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
      values (new.client_id, 'reservation_confirmee',
              public.selon_langue(langue, 'Réservation confirmée', 'Booking confirmed'),
              presta.nom_entreprise || public.selon_langue(langue, ' a confirmé : ', ' confirmed: ')
                || public.moment_reservation(new, langue) || '.', new.id);
    elsif new.statut = 'refusee' then
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
      values (new.client_id, 'reservation_refusee',
              public.selon_langue(langue, 'Demande refusée', 'Request declined'),
              presta.nom_entreprise || public.selon_langue(langue, ' n''est pas disponible : ', ' is not available: ')
                || public.moment_reservation(new, langue) || '.', new.id);
    elsif new.statut = 'annulee' and old.statut = 'en_attente' and auth.uid() = new.client_id then
      -- Le client retire sa demande : le prestataire n'a plus à y répondre.
      -- (Une annulation par l'équipe a ses propres notifications.)
      langue := public.langue_de(presta.profil_id);
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
      values (presta.profil_id, 'reservation_annulee',
              public.selon_langue(langue, 'Demande annulée', 'Request cancelled'),
              coalesce((select nullif(btrim(nom_complet), '') from public.profils where id = new.client_id),
                       public.selon_langue(langue, 'Le client', 'The client'))
                || public.selon_langue(langue, ' a annulé sa demande : ', ' cancelled their request: ')
                || public.moment_reservation(new, langue) || '.', new.id);
    end if;
  end if;
  return new;
end;
$$;
