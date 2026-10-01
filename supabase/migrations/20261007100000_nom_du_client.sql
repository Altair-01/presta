-- Le client nommé dans les notifications.
--
-- Un client sans nom (compte ancien, ou créé par l'équipe) apparaissait comme
-- « Un client » en tête de la notification d'un message : le prestataire ne
-- savait pas qui lui écrivait. Il est désormais désigné partout de la même
-- façon — son nom, sinon « Client #XXXX » (début de son identifiant), comme
-- dans les listes de conversations des applications (`nomClient`). La
-- notification d'une nouvelle demande dit aussi qui la fait.

create or replace function public.nom_client(profil uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select nullif(btrim(nom_complet), '') from public.profils where id = profil),
    'Client #' || upper(left(profil::text, 4))
  );
$$;
-- Réservée aux fonctions du serveur : les applications ont `nomClient`.
revoke all on function public.nom_client(uuid) from public, anon, authenticated;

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
            public.nom_client(new.client_id) || ' · ' || coalesce(p.titre || ' · ', '') || public.moment_reservation(new, langue)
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
              public.nom_client(new.client_id)
                || public.selon_langue(langue, ' a annulé sa demande : ', ' cancelled their request: ')
                || public.moment_reservation(new, langue) || '.', new.id);
    end if;
  end if;
  return new;
end;
$$;

-- ─── Push d'un nouveau message : l'expéditeur nommé ─────────────────────
create or replace function public.pousser_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  conv record;
  destinataire uuid;
  expediteur text;
  corps text;
  envois jsonb;
  langue text;
  total bigint;
  reponse text[];
begin
  -- La carte de demande a déjà sa notification.
  if new.type = 'demande' then
    return new;
  end if;

  select c.client_id, p.profil_id as prestataire_profil, p.nom_entreprise
    into conv
    from public.conversations c
    join public.prestataires p on p.id = c.prestataire_id
   where c.id = new.conversation_id;

  if new.auteur_id = conv.client_id then
    destinataire := conv.prestataire_profil;
  else
    destinataire := conv.client_id;
  end if;
  -- La personne a coupé les notifications de messages sur son téléphone.
  if not public.push_souhaite(destinataire, 'messages') then
    return new;
  end if;
  langue := public.langue_de(destinataire);

  if new.auteur_id = conv.client_id then
    expediteur := public.nom_client(new.auteur_id);
  else
    expediteur := conv.nom_entreprise;
  end if;

  if exists (
    select 1 from public.messages
     where conversation_id = new.conversation_id
       and auteur_id = new.auteur_id
       and lu_le is null
       and id <> new.id
  ) then
    return new;
  end if;

  if new.type = 'proposition' and langue = 'en' then
    select total_fcfa into total from public.propositions where id = new.proposition_id;
  end if;
  reponse := case when langue = 'en' then regexp_match(new.contenu, '^Devis de ([0-9  ]+) FCFA (accepté|refusé)\.$') end;

  corps := case
    when new.type = 'media' and new.media_type = 'video' then public.selon_langue(langue, 'Vidéo', 'Video')
    when new.type = 'media' and new.media_type = 'document' then 'Document'
    when new.type = 'media' then 'Photo'
    when total is not null then 'Quote: ' || public.fcfa_texte(total, 'en')
    when reponse is not null then 'Quote of ' || public.fcfa_texte(regexp_replace(reponse[1], '\D', '', 'g')::bigint, 'en')
      || case when reponse[2] = 'accepté' then ' accepted.' else ' declined.' end
    else left(new.contenu, 140)
  end;

  select jsonb_agg(jsonb_build_object(
           'to', a.jeton,
           'title', expediteur,
           'body', corps,
           'sound', 'default',
           'data', jsonb_build_object(
             'type', 'message',
             'conversation_id', new.conversation_id,
             'reservation_id', new.reservation_id)
         ))
    into envois
    from public.appareils a
   where a.profil_id = destinataire;

  -- Au journal des envois : ni l'expéditeur, ni le texte.
  perform public.envoyer_expo(destinataire, 'message', null, envois);
  return new;
end;
$$;
