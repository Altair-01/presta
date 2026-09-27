-- Textes écrits par le serveur dans la langue de chaque destinataire.
--
-- Notifications (dans l'application et en push) et notifications push directes
-- étaient toujours en français, même pour un compte réglé en anglais. Chaque
-- compte a désormais une langue, envoyée par l'application ; chaque texte est
-- écrit dans celle de son destinataire, dates et heures comprises
-- (« Wed 30 Sep · 14:00 – 15:30 (1.5 h) »). Les messages d'une conversation,
-- partagés par deux personnes, restent en français : les applications les
-- redisent dans leur langue.
--
-- Au passage :
--   - le délai de réponse cité dans les textes suit le paramètre réglé par
--     l'équipe, et n'est plus « 48 h » écrit en dur ;
--   - l'alerte « demande sans réponse » va aux membres de l'équipe qui gèrent
--     les réservations (et non plus à l'ancien rôle « admin », qui n'a plus
--     de titulaire) ;
--   - l'annulation par l'équipe n'envoie plus deux push à chaque partie (la
--     notification pousse déjà).

-- ─── Langue de chaque compte ───────────────────────────────────────────────
create table public.langues_profils (
  profil_id uuid primary key references public.profils (id) on delete cascade,
  langue text not null check (langue in ('fr', 'en')),
  maj_le timestamptz not null default now()
);
alter table public.langues_profils enable row level security;
revoke all on public.langues_profils from anon, authenticated;

/** Langue d'un compte : « fr » tant que l'application n'a rien dit. */
create or replace function public.langue_de(personne uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select l.langue from public.langues_profils l where l.profil_id = personne), 'fr');
$$;
revoke all on function public.langue_de(uuid) from public, anon, authenticated;

/** La langue de l'interface du compte connecté, envoyée par l'application. */
create or replace function public.definir_langue(langue text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise' using errcode = '42501', hint = 'connexion_requise';
  end if;
  if definir_langue.langue is null or definir_langue.langue not in ('fr', 'en') then
    raise exception 'Langue inconnue' using errcode = 'P0001', hint = 'langue_inconnue';
  end if;
  insert into public.langues_profils (profil_id, langue)
  values (auth.uid(), definir_langue.langue)
  on conflict (profil_id) do update set langue = excluded.langue, maj_le = now()
   where langues_profils.langue is distinct from excluded.langue;
end;
$$;
revoke all on function public.definir_langue(text) from public, anon;
grant execute on function public.definir_langue(text) to authenticated;

-- ─── Formats ───────────────────────────────────────────────────────────────
create or replace function public.selon_langue(langue text, fr text, en text)
returns text
language sql
immutable
as $$
  select case when langue = 'en' then en else fr end;
$$;

/** « mer. 30 sept. » / « Wed 30 Sep ». */
create or replace function public.jour_court(d date, langue text)
returns text
language sql
immutable
set search_path = public
as $$
  select case when langue = 'en' then to_char(d, 'Dy FMDD Mon') else public.jour_court(d) end;
$$;

/** « 14h00 » / « 14:00 ». */
create or replace function public.heure_courte(h time, langue text)
returns text
language sql
immutable
set search_path = public
as $$
  select case when langue = 'en' then to_char(h, 'HH24:MI') else public.heure_courte(h) end;
$$;

/** « 400 000 FCFA » / « 400,000 FCFA ». */
create or replace function public.fcfa_texte(montant bigint, langue text)
returns text
language sql
immutable
set search_path = public
as $$
  select case when langue = 'en' then to_char(montant, 'FM999,999,999,999') || ' FCFA' else public.fcfa_texte(montant) end;
$$;

/** Créneau d'une réservation : « Wed 30 Sep · 14:00 – 15:30 (1.5 h) ». */
create or replace function public.resume_creneau(r public.reservations, langue text)
returns text
language sql
stable
set search_path = public
as $$
  select case when langue <> 'en' then public.resume_creneau(r)
  else case r.type_creneau
    when 'journee' then public.jour_court(r.date_evenement, 'en') || ' · whole day'
    when 'horaire' then public.jour_court(r.date_evenement, 'en') || ' · '
      || public.heure_courte(r.heure_debut, 'en') || ' – '
      || public.heure_courte((r.heure_debut + make_interval(mins => (r.duree_heures * 60)::int))::time, 'en')
      || ' (' || rtrim(to_char(r.duree_heures, 'FM990.9'), '.') || ' h)'
    else 'from ' || public.jour_court(r.date_evenement, 'en') || ' to ' || public.jour_court(r.date_fin, 'en')
      || ' (' || (r.date_fin - r.date_evenement + 1) || ' days)'
  end end;
$$;

/** Moment d'une demande : urgence, livraison ou créneau. */
create or replace function public.moment_reservation(r public.reservations, langue text)
returns text
language sql
stable
set search_path = public
as $$
  select case
    when r.urgence then public.selon_langue(langue, 'Urgence · dès que possible', 'Urgent · as soon as possible')
    when r.hors_calendrier then public.selon_langue(langue,
      'À livrer pour le ' || to_char(r.date_evenement, 'DD/MM/YYYY'),
      'To deliver by ' || public.jour_court(r.date_evenement, 'en'))
    else public.resume_creneau(r, langue)
  end;
$$;

/** « chaque semaine, 4 fois » / « every week, 4 times ». */
create or replace function public.libelle_serie(frequence text, occurrences smallint, langue text)
returns text
language sql
immutable
set search_path = public
as $$
  select case when langue <> 'en' then public.libelle_serie(frequence, occurrences)
         else case frequence
                when 'hebdo' then 'every week'
                when 'bimensuel' then 'every two weeks'
                when 'mensuel' then 'every month'
              end || ', ' || occurrences || ' times'
         end;
$$;

-- ─── Réservations : demande, confirmation, refus ───────────────────────────
-- Le message « demande » du fil reste en français (les applications affichent
-- la carte à partir de la réservation) ; les notifications suivent la langue
-- de leur destinataire.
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
    end if;
  end if;
  return new;
end;
$$;

-- ─── Fin de prestation ─────────────────────────────────────────────────────
create or replace function public.notifier_cloture()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  entreprise text;
  langue text := public.langue_de(new.client_id);
begin
  if new.serie_rang is not null and new.serie_rang < new.serie_occurrences then
    return new;
  end if;
  select nom_entreprise into entreprise from public.prestataires where id = new.prestataire_id;
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
  values (new.client_id, 'prestation_terminee',
          public.selon_langue(langue, 'Comment s''est passée la prestation ?', 'How did it go?'),
          public.selon_langue(langue,
            'Votre avis sur ' || entreprise || ' aide les prochains clients à choisir.',
            'Your review of ' || entreprise || ' helps future clients choose.'),
          new.id);
  return new;
end;
$$;

-- ─── Demandes restées sans réponse ─────────────────────────────────────────
create or replace function public.signaler_demandes_sans_reponse()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  demande record;
  nb integer := 0;
  delai integer := public.parametre_entier('reservation.delai_reponse_heures', 48);
  langue text;
begin
  for demande in
    select r.id, r.client_id, r.date_evenement, p.nom_entreprise
    from public.reservations r
    join public.prestataires p on p.id = r.prestataire_id
    where r.statut = 'en_attente'
      and r.signalee_sans_reponse_le is null
      and r.reponse_attendue_avant < now()
      and not exists (select 1 from public.propositions pr where pr.reservation_id = r.id)
    for update of r skip locked
  loop
    langue := public.langue_de(demande.client_id);
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (demande.client_id, 'demande_sans_reponse',
            public.selon_langue(langue, 'Pas encore de réponse', 'No reply yet'),
            public.selon_langue(langue,
              demande.nom_entreprise || ' n''a pas répondu dans les ' || delai || ' h. '
                || 'L''équipe Presta Konnect est prévenue et revient vers vous.',
              demande.nom_entreprise || ' hasn''t replied within ' || delai || ' h. '
                || 'The Presta Konnect team has been told and will get back to you.'),
            demande.id);

    -- L'équipe qui gère les réservations.
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    select m.profil_id, 'demande_sans_reponse',
           public.selon_langue(public.langue_de(m.profil_id), 'Demande sans réponse', 'Request without reply'),
           public.selon_langue(public.langue_de(m.profil_id),
             demande.nom_entreprise || ' n''a pas répondu à une demande pour le '
               || to_char(demande.date_evenement, 'DD/MM/YYYY') || ' (délai de ' || delai || ' h dépassé).',
             demande.nom_entreprise || ' hasn''t replied to a request for '
               || public.jour_court(demande.date_evenement, 'en') || ' (' || delai || ' h deadline passed).'),
           demande.id
    from public.admin_membres m
    where public.permission_de(m.profil_id, 'bookings.manage');

    update public.reservations set signalee_sans_reponse_le = now() where id = demande.id;
    nb := nb + 1;
  end loop;
  return nb;
end;
$$;

-- ─── Annulation par l'équipe ───────────────────────────────────────────────
-- La notification pousse déjà : plus d'envoi push en double.
create or replace function public.admin_annuler_reservation(reservation uuid, raison text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.reservations;
  tp uuid;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  perform public.exiger('bookings.manage');
  select * into r from public.reservations where id = reservation;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if r.statut not in ('en_attente', 'confirmee') then
    raise exception 'Réservation déjà close' using errcode = 'P0001', hint = 'deja_close';
  end if;
  if motif is null or char_length(motif) < 5 then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  select profil_id into tp from public.prestataires where id = r.prestataire_id;

  update public.reservations set statut = 'annulee' where id = reservation;
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
  select x.personne, 'reservation_annulee',
         public.selon_langue(public.langue_de(x.personne), 'Réservation annulée', 'Booking cancelled'),
         public.selon_langue(public.langue_de(x.personne),
           'L''équipe Presta Konnect a annulé cette réservation.',
           'The Presta Konnect team cancelled this booking.'),
         r.id
    from (values (r.client_id), (tp)) as x(personne)
   where x.personne is not null;
  perform public.journaliser('reservation.annuler', 'reservation', r.id::text,
    jsonb_build_object('statut', r.statut), jsonb_build_object('statut', 'annulee'), motif);
end;
$$;

-- ─── Litiges ───────────────────────────────────────────────────────────────
-- Titres et textes fixes dans la langue du destinataire ; un texte écrit par
-- l'équipe (message, décision) reste tel qu'elle l'a écrit.
drop function if exists public.notifier_litige(uuid, uuid, text, text);
create or replace function public.notifier_litige(destinataire uuid, reservation uuid,
                                                  titre text, corps text, titre_en text, corps_en text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
  select destinataire, 'litige',
         public.selon_langue(public.langue_de(destinataire), titre, titre_en),
         public.selon_langue(public.langue_de(destinataire), corps, corps_en),
         reservation
   where destinataire is not null;
$$;
revoke all on function public.notifier_litige(uuid, uuid, text, text, text, text) from public, anon, authenticated;

create or replace function public.ouvrir_litige(reservation uuid, motif text, description text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  moi uuid := auth.uid();
  r public.reservations;
  titulaire uuid;
  adverse uuid;
  texte text := nullif(left(btrim(coalesce(description, '')), 4000), '');
  nouveau uuid;
begin
  if moi is null then
    raise exception 'Connexion requise' using errcode = '42501', hint = 'connexion_requise';
  end if;
  select * into r from public.reservations where id = ouvrir_litige.reservation;
  select profil_id into titulaire from public.prestataires where id = r.prestataire_id;
  if r.id is null or moi not in (r.client_id, titulaire) then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if r.statut not in ('confirmee', 'terminee', 'annulee') then
    raise exception 'Réservation non concernée' using errcode = 'P0001', hint = 'reservation_non_eligible';
  end if;
  if coalesce(r.date_fin, r.date_evenement) < current_date - public.parametre_entier('litiges.delai_ouverture_jours', 30) then
    raise exception 'Délai dépassé' using errcode = 'P0001', hint = 'delai_depasse';
  end if;
  if ouvrir_litige.motif not in ('prestation_non_realisee', 'qualite', 'retard', 'annulation', 'paiement', 'comportement', 'autre') then
    raise exception 'Motif inconnu' using errcode = 'P0001', hint = 'motif_inconnu';
  end if;
  if texte is null or char_length(texte) < 10 then
    raise exception 'Décrivez le problème' using errcode = 'P0001', hint = 'description_requise';
  end if;
  if exists (select 1 from public.litiges l where l.reservation_id = r.id and l.statut in ('ouvert', 'en_examen', 'attente_infos')) then
    raise exception 'Un litige est déjà ouvert' using errcode = 'P0001', hint = 'deja_ouvert';
  end if;
  adverse := case when moi = r.client_id then titulaire else r.client_id end;
  insert into public.litiges (reservation_id, ouvert_par, partie_adverse, motif, description)
  values (r.id, moi, adverse, ouvrir_litige.motif, texte)
  returning id into nouveau;
  perform public.notifier_litige(adverse, r.id,
    'Litige ouvert',
    'Un litige a été ouvert sur une réservation. L''équipe Presta Konnect va l''examiner ; vous pouvez y répondre.',
    'Dispute opened',
    'A dispute has been opened on a booking. The Presta Konnect team will review it; you can reply to it.');
  return nouveau;
end;
$$;

create or replace function public.admin_ecrire_litige(litige uuid, contenu text, interne boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.litiges;
  texte text := nullif(left(btrim(coalesce(contenu, '')), 4000), '');
begin
  perform public.exiger('disputes.manage');
  select * into l from public.litiges where id = litige;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if texte is null then
    raise exception 'Message vide' using errcode = 'P0001', hint = 'message_vide';
  end if;
  insert into public.litige_messages (litige_id, auteur_id, auteur_role, contenu, interne)
  values (l.id, auth.uid(), 'equipe', texte, coalesce(admin_ecrire_litige.interne, false));
  update public.litiges set maj_le = now() where id = l.id;
  perform public.journaliser(case when admin_ecrire_litige.interne then 'litige.note_interne' else 'litige.message' end, 'litige', l.id::text);
  if not coalesce(admin_ecrire_litige.interne, false) then
    perform public.notifier_litige(l.ouvert_par, l.reservation_id, 'Litige : message de l''équipe', left(texte, 140),
                                   'Dispute: message from the team', left(texte, 140));
    perform public.notifier_litige(l.partie_adverse, l.reservation_id, 'Litige : message de l''équipe', left(texte, 140),
                                   'Dispute: message from the team', left(texte, 140));
  end if;
end;
$$;

create or replace function public.admin_decider_litige(litige uuid, statut text, decision text default null,
                                                       remboursement_propose integer default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.litiges;
  texte text := nullif(left(btrim(coalesce(admin_decider_litige.decision, '')), 2000), '');
begin
  perform public.exiger('disputes.manage');
  select * into l from public.litiges where id = litige for update;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if admin_decider_litige.statut not in ('en_examen', 'attente_infos', 'resolu', 'rejete', 'clos') then
    raise exception 'Statut invalide' using errcode = 'P0001', hint = 'statut_invalide';
  end if;
  if admin_decider_litige.statut in ('resolu', 'rejete', 'clos', 'attente_infos') and (texte is null or char_length(texte) < 5) then
    raise exception 'Décision requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  if remboursement_propose is not null and remboursement_propose < 0 then
    raise exception 'Montant invalide' using errcode = 'P0001', hint = 'hors_limites';
  end if;
  update public.litiges
     set statut = admin_decider_litige.statut,
         decision = coalesce(texte, litiges.decision),
         remboursement_propose_fcfa = coalesce(remboursement_propose, litiges.remboursement_propose_fcfa),
         traite_par = auth.uid(),
         traite_le = case when admin_decider_litige.statut in ('resolu', 'rejete', 'clos') then now() else litiges.traite_le end,
         maj_le = now()
   where id = l.id;
  perform public.journaliser('litige.' || admin_decider_litige.statut, 'litige', l.id::text,
    jsonb_build_object('statut', l.statut, 'remboursement_propose', l.remboursement_propose_fcfa),
    jsonb_build_object('statut', admin_decider_litige.statut, 'remboursement_propose', coalesce(remboursement_propose, l.remboursement_propose_fcfa)),
    texte);
  if texte is not null then
    insert into public.litige_messages (litige_id, auteur_id, auteur_role, contenu)
    values (l.id, auth.uid(), 'equipe', texte);
    perform public.notifier_litige(l.ouvert_par, l.reservation_id, 'Litige : décision de l''équipe', left(texte, 140),
                                   'Dispute: the team’s decision', left(texte, 140));
    perform public.notifier_litige(l.partie_adverse, l.reservation_id, 'Litige : décision de l''équipe', left(texte, 140),
                                   'Dispute: the team’s decision', left(texte, 140));
  end if;
end;
$$;

-- ─── Notifications push directes de l'équipe ───────────────────────────────
create or replace function public.admin_activer_prestation(prestation uuid, actif boolean, raison text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.prestations;
  titulaire uuid;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  perform public.exiger('catalog.write');
  select * into p from public.prestations where id = prestation for update;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if motif is null or char_length(motif) < 5 then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  if p.actif = admin_activer_prestation.actif then
    return;
  end if;
  update public.prestations set actif = admin_activer_prestation.actif where id = p.id;
  select profil_id into titulaire from public.prestataires where id = p.prestataire_id;
  perform public.journaliser(case when admin_activer_prestation.actif then 'prestation.activer' else 'prestation.desactiver' end,
    'prestataire', p.prestataire_id::text, jsonb_build_object('prestation', p.titre, 'actif', p.actif),
    jsonb_build_object('prestation', p.titre, 'actif', admin_activer_prestation.actif), motif);
  if not admin_activer_prestation.actif then
    perform public.pousser(titulaire,
      public.selon_langue(public.langue_de(titulaire), 'Prestation désactivée', 'Service deactivated'),
      public.selon_langue(public.langue_de(titulaire),
        'L''équipe Presta Konnect a désactivé « ' || p.titre || ' ». Écrivez-nous pour en savoir plus.',
        'The Presta Konnect team deactivated “' || p.titre || '”. Write to us to find out more.'),
      jsonb_build_object('type', 'prestation'));
  end if;
end;
$$;

create or replace function public.admin_changer_statut_compte(personne uuid, statut text, raison text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cible public.profils;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  select * into cible from public.profils where id = personne;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  perform public.exiger(case when exists (select 1 from public.prestataires where profil_id = personne)
                             then 'providers.suspend' else 'users.write' end);
  if personne = auth.uid() then
    raise exception 'Action impossible sur son propre compte' using errcode = 'P0001', hint = 'soi_meme';
  end if;
  if exists (select 1 from public.admin_membres where profil_id = personne)
     and not public.a_la_permission('admins.manage') then
    raise exception 'Compte de l''équipe' using errcode = '42501', hint = 'permission_refusee';
  end if;
  if statut not in ('actif', 'suspendu') then
    raise exception 'Statut invalide' using errcode = 'P0001', hint = 'statut_invalide';
  end if;
  if cible.statut_compte = 'bloque' then
    raise exception 'Débloquer d''abord' using errcode = 'P0001', hint = 'debloquer_dabord';
  end if;
  if statut = cible.statut_compte then
    return jsonb_build_object('statut', statut);
  end if;
  if statut = 'suspendu' and (motif is null or char_length(motif) < 5) then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;

  update public.profils
     set statut_compte = statut,
         statut_motif = case when statut = 'actif' then null else motif end,
         statut_depuis = now()
   where id = personne;
  perform public.journaliser(case when statut = 'suspendu' then 'compte.suspendre' else 'compte.reactiver' end,
    'profil', personne::text, jsonb_build_object('statut', cible.statut_compte), jsonb_build_object('statut', statut), motif);
  if statut = 'suspendu' then
    perform public.pousser(personne,
      public.selon_langue(public.langue_de(personne), 'Compte suspendu', 'Account suspended'),
      public.selon_langue(public.langue_de(personne),
        'Votre compte Presta Konnect est suspendu. Écrivez à l''équipe pour en savoir plus.',
        'Your Presta Konnect account is suspended. Write to the team to find out more.'),
      jsonb_build_object('type', 'compte'));
  end if;
  return jsonb_build_object('statut', statut);
end;
$$;

create or replace function public.admin_moderer_avis(avis uuid, masquer boolean, motif text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.avis;
  raison text := nullif(left(btrim(coalesce(motif, '')), 1000), '');
begin
  perform public.exiger('reviews.manage');
  select * into a from public.avis where id = admin_moderer_avis.avis for update;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if raison is null or char_length(raison) < 5 then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  if masquer = (a.masque_le is not null) then
    return;
  end if;
  update public.avis
     set masque_le = case when masquer then now() end,
         masque_par = case when masquer then auth.uid() end,
         masque_motif = case when masquer then raison end
   where id = a.id;
  perform public.journaliser(case when masquer then 'avis.masquer' else 'avis.restaurer' end, 'avis', a.id::text,
    jsonb_build_object('visible', a.masque_le is null), jsonb_build_object('visible', not masquer), raison);
  if masquer then
    perform public.pousser(a.client_id,
      public.selon_langue(public.langue_de(a.client_id), 'Avis masqué', 'Review hidden'),
      public.selon_langue(public.langue_de(a.client_id),
        'L''équipe Presta Konnect a masqué l''un de vos avis. Écrivez-nous pour en savoir plus.',
        'The Presta Konnect team hid one of your reviews. Write to us to find out more.'),
      jsonb_build_object('type', 'avis'));
  end if;
end;
$$;

create or replace function public.examiner_verification(prestataire uuid, valider boolean, motif text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fiche public.prestataires;
  langue text;
begin
  if not public.a_la_permission('providers.validate') then
    raise exception 'Non autorisé' using errcode = 'P0001', hint = 'non_autorise';
  end if;
  select * into fiche from public.prestataires where id = prestataire;
  if not exists (select 1 from public.verifications where prestataire_id = prestataire and statut = 'soumise') then
    raise exception 'Aucun dossier en attente d''examen' using errcode = 'P0001', hint = 'rien_a_examiner';
  end if;
  langue := public.langue_de(fiche.profil_id);

  if valider then
    update public.verifications
       set statut = 'validee', examinee_le = now(), examinee_par = auth.uid(), motif_refus = null
     where prestataire_id = prestataire;
    update public.prestataires set verifie = true, verifie_at = now() where id = prestataire;
    perform public.pousser(fiche.profil_id,
      public.selon_langue(langue, 'Votre fiche est vérifiée', 'Your profile is verified'),
      public.selon_langue(langue, fiche.nom_entreprise || ' est désormais visible des clients.',
                                  fiche.nom_entreprise || ' is now visible to clients.'),
      jsonb_build_object('type', 'verification'));
    perform public.journaliser('prestataire.valider', 'prestataire', prestataire::text,
      jsonb_build_object('verifie', fiche.verifie), jsonb_build_object('verifie', true));
  else
    motif := nullif(left(btrim(coalesce(motif, '')), 500), '');
    if motif is null then
      raise exception 'Indiquez au prestataire ce qu''il doit corriger' using errcode = 'P0001', hint = 'motif_requis';
    end if;
    update public.verifications
       set statut = 'refusee', examinee_le = now(), examinee_par = auth.uid(), motif_refus = motif
     where prestataire_id = prestataire;
    perform public.pousser(fiche.profil_id,
      public.selon_langue(langue, 'Dossier à compléter', 'Your application needs changes'), motif,
      jsonb_build_object('type', 'verification'));
    perform public.journaliser('prestataire.demander_correction', 'prestataire', prestataire::text,
      jsonb_build_object('verification', 'soumise'), jsonb_build_object('verification', 'refusee'), motif);
  end if;
end;
$$;

-- ─── Push d'un nouveau message ─────────────────────────────────────────────
-- Les textes écrits par le serveur (devis, réponse à un devis, pièce jointe)
-- sont redits dans la langue du destinataire ; un message écrit par une
-- personne part tel quel.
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
  langue := public.langue_de(destinataire);

  if new.auteur_id = conv.client_id then
    select coalesce(nullif(btrim(nom_complet), ''), public.selon_langue(langue, 'Un client', 'A client')) into expediteur
      from public.profils where id = new.auteur_id;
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
