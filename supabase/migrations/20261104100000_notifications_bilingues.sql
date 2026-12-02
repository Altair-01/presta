-- Notifications dans les deux langues (04/11/2026).
--
-- Une notification gardait un seul texte, écrit dans la langue du destinataire au moment de
-- l'envoi : après un changement de langue, ses notifications restaient dans l'ancienne. Le
-- serveur écrit désormais le titre et le corps en français ET en anglais (`textes`), et les
-- écrans affichent ceux de la langue actuelle. `titre` et `corps` restent écrits dans la langue
-- du destinataire : le push les envoie, et les builds ≤ 29 (iOS) / ≤ 22 (Android) les affichent.
--
-- Anciennes notifications (option A du cadrage) : rien n'est réécrit. Le déclencheur
-- `notifications_textes` note au moins la langue d'un texte reçu sans `textes` ; les écrans
-- traduisent les titres connus dans les deux sens et laissent le corps dans sa langue.
-- Ce qu'une personne a écrit (nom, titre d'une prestation) n'est jamais traduit.

alter table public.notifications add column textes jsonb;
alter table public.notifications add constraint notifications_textes_forme
  check (textes is null or (jsonb_typeof(textes) = 'object' and octet_length(textes::text) <= 8000));

create or replace function public.textes_notification(titre_fr text, corps_fr text, titre_en text, corps_en text)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select jsonb_build_object(
    'fr', jsonb_build_object('titre', titre_fr, 'corps', corps_fr),
    'en', jsonb_build_object('titre', titre_en, 'corps', corps_en));
$$;
revoke all on function public.textes_notification(text, text, text, text) from public, anon, authenticated;

-- Toute notification écrite sans `textes` (fonction future qui l'oublierait) garde au moins la
-- langue de son texte : celle du destinataire, comme `titre` et `corps`.
create or replace function public.notifications_textes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.textes is null then
    new.textes := jsonb_build_object(public.langue_de(new.destinataire_id),
                                     jsonb_build_object('titre', new.titre, 'corps', new.corps));
  end if;
  return new;
end;
$$;
revoke all on function public.notifications_textes() from public, anon, authenticated;

create trigger notifications_textes
  before insert on public.notifications
  for each row execute function public.notifications_textes();

-- Seul le statut de lecture reste modifiable par l'API.
create or replace function public.notifications_guard_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.destinataire_id is distinct from old.destinataire_id
          or new.type is distinct from old.type
          or new.titre is distinct from old.titre
          or new.corps is distinct from old.corps
          or new.textes is distinct from old.textes
          or new.reservation_id is distinct from old.reservation_id
          or new.created_at is distinct from old.created_at) then
    raise exception 'Seul le statut de lecture d''une notification est modifiable';
  end if;
  return new;
end;
$$;

-- Fonctions qui reçoivent déjà les deux langues.
create or replace function public.notifier_litige(destinataire uuid, reservation uuid, titre text, corps text, titre_en text, corps_en text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
  select destinataire, 'litige',
         public.selon_langue(public.langue_de(destinataire), titre, titre_en),
         public.selon_langue(public.langue_de(destinataire), corps, corps_en),
         reservation,
         public.textes_notification(titre, corps, titre_en, corps_en)
   where destinataire is not null;
$$;

create or replace function public.notifier_report(r reservations, destinataire uuid, fr_titre text, en_titre text, fr text, en text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  langue text := public.langue_de(destinataire);
begin
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
  values (destinataire, 'report', public.selon_langue(langue, fr_titre, en_titre), public.selon_langue(langue, fr, en), r.id,
          public.textes_notification(fr_titre, fr, en_titre, en));
end;
$$;

-- Les autres : mêmes textes, calculés pour chaque langue.

CREATE OR REPLACE FUNCTION public.admin_annuler_reservation(reservation uuid, raison text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.reservations;
  tp uuid;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  perform public.exiger('bookings.manage');
  select * into r from public.reservations where id = reservation;
  if not found then
    raise exception 'Introuvable' using errcode = 'PT404', hint = 'introuvable';
  end if;
  if r.statut not in ('en_attente', 'confirmee') then
    raise exception 'Réservation déjà close' using errcode = 'P0001', hint = 'deja_close';
  end if;
  if motif is null or char_length(motif) < 5 then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  select profil_id into tp from public.prestataires where id = r.prestataire_id;

  update public.reservations set statut = 'annulee' where id = reservation;
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
  select x.personne, 'reservation_annulee',
         public.selon_langue(public.langue_de(x.personne), 'Réservation annulée', 'Booking cancelled'),
         public.selon_langue(public.langue_de(x.personne),
           'L''équipe Presta Konnect a annulé cette réservation.',
           'The Presta Konnect team cancelled this booking.'),
         r.id,
         public.textes_notification(
           'Réservation annulée', 'L''équipe Presta Konnect a annulé cette réservation.',
           'Booking cancelled', 'The Presta Konnect team cancelled this booking.')
    from (values (r.client_id), (tp)) as x(personne)
   where x.personne is not null;
  perform public.journaliser('reservation.annuler', 'reservation', r.id::text,
    jsonb_build_object('statut', r.statut), jsonb_build_object('statut', 'annulee'), motif);
end;
$function$;


CREATE OR REPLACE FUNCTION public.auth_telephone_confirme()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  numero text := '+' || ltrim(new.phone, '+');
  langue text;
begin
  update public.profils_contact
     set telephone = null, telephone_verifie_le = null, updated_at = now()
   where telephone = numero and profil_id <> new.id;
  insert into public.profils_contact (profil_id, telephone, telephone_verifie_le)
  values (new.id, numero, new.phone_confirmed_at)
  on conflict (profil_id) do update
    set telephone = excluded.telephone, telephone_verifie_le = excluded.telephone_verifie_le, updated_at = now();
  langue := public.langue_de(new.id);
  insert into public.notifications (destinataire_id, type, titre, corps, textes)
  values (new.id, 'securite',
    public.selon_langue(langue, 'Numéro de téléphone changé', 'Phone number changed'),
    public.selon_langue(langue,
      'Votre numéro a été vérifié et enregistré. Si ce n''est pas vous, changez votre mot de passe et écrivez-nous.',
      'Your number was verified and saved. If this was not you, change your password and contact us.'),
    public.textes_notification(
      'Numéro de téléphone changé',
      'Votre numéro a été vérifié et enregistré. Si ce n''est pas vous, changez votre mot de passe et écrivez-nous.',
      'Phone number changed',
      'Your number was verified and saved. If this was not you, change your password and contact us.'));
  return new;
end;
$function$;


CREATE OR REPLACE FUNCTION public.cloturer_prestations()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record;
  nb integer := 0;
  langue text;
  titre_fr text; corps_fr text; titre_en text; corps_en text;
  entreprise text;
begin
  for r in
    select x.id from public.reservations x
     where x.statut = 'confirmee' and x.etat_prestation = 'a_venir'
       and public.fin_creneau(x) < now() - interval '3 days'
     for update skip locked
  loop
    perform set_config('presta.declaration', 'systeme', true);
    update public.reservations set etat_prestation = 'declaree_terminee' where id = r.id;
    nb := nb + 1;
  end loop;
  perform set_config('presta.declaration', '', true);

  for r in
    select x.id, x.client_id, x.prestataire_id, x.validation_echeance from public.reservations x
     where x.etat_prestation = 'declaree_terminee' and x.etat_cloture = 'en_attente'
       and x.validation_rappel_le is null
       and x.validation_echeance > now() and x.validation_echeance <= now() + interval '24 hours'
     for update skip locked
  loop
    langue := public.langue_de(r.client_id);
    select nom_entreprise into entreprise from public.prestataires where id = r.prestataire_id;
    corps_fr := 'Sans réponse de votre part d''ici le '
      || to_char(r.validation_echeance at time zone 'Africa/Dakar', 'DD/MM/YYYY "à" HH24"h"MI')
      || ', la prestation de ' || entreprise || ' sera confirmée.';
    corps_en := 'Without a reply from you by '
      || to_char(r.validation_echeance at time zone 'Africa/Dakar', 'DD/MM/YYYY "at" HH24:MI')
      || ', the service by ' || entreprise || ' will be confirmed.';
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
    values (r.client_id, 'validation_rappel',
      public.selon_langue(langue, 'Confirmez la prestation', 'Confirm the service'),
      public.selon_langue(langue, corps_fr, corps_en),
      r.id,
      public.textes_notification('Confirmez la prestation', corps_fr, 'Confirm the service', corps_en));
    update public.reservations set validation_rappel_le = now() where id = r.id;
  end loop;

  for r in
    select x.id from public.reservations x
     where x.etat_prestation = 'declaree_terminee' and x.etat_cloture = 'en_attente'
       and x.validation_echeance <= now()
       and not public.litige_actif(x.id)
     for update skip locked
  loop
    perform set_config('presta.validation', 'tacite', true);
    update public.reservations set statut = 'terminee' where id = r.id;
    nb := nb + 1;
  end loop;
  perform set_config('presta.validation', '', true);
  return nb;
end;
$function$;


CREATE OR REPLACE FUNCTION public.envoyer_rappels()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.reservations;
  presta record;
  demain date := (now() at time zone 'Africa/Dakar')::date + 1;
  envoyes integer := 0;
  langue text;
  titre_fr text; corps_fr text; titre_en text; corps_en text;
  quoi text;
  titre text;
  intro text;
  note text;
  details text[];
  lien text := public.adresse_site() || '/reservations';
begin
  for r in
    select * from public.reservations
     where statut = 'confirmee'
       and not urgence
       and date_evenement = demain
       and rappel_envoye_le is null
     order by id
     for update skip locked
  loop
    select pr.profil_id, pr.nom_entreprise into presta from public.prestataires pr where pr.id = r.prestataire_id;
    quoi := public.objet_reservation(r);

    -- Le client.
    langue := public.langue_de(r.client_id);
    titre := public.selon_langue(langue, 'C''est demain', 'It''s tomorrow');
    corps_fr := quoi || ' avec ' || presta.nom_entreprise || ' · ' || public.moment_reservation(r, 'fr') || '.';
    corps_en := quoi || ' with ' || presta.nom_entreprise || ' · ' || public.moment_reservation(r, 'en') || '.';
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
    values (r.client_id, 'rappel', titre, public.selon_langue(langue, corps_fr, corps_en), r.id,
            public.textes_notification('C''est demain', corps_fr, 'It''s tomorrow', corps_en));
    intro := public.selon_langue(langue, 'Rappel : ', 'Reminder: ') || quoi || public.selon_langue(langue, ' avec ', ' with ') || presta.nom_entreprise || '.';
    note := public.selon_langue(langue, 'Un empêchement ? Prévenez le prestataire au plus vite, depuis votre réservation.',
                                        'Something came up? Let the provider know as soon as possible, from your booking.');
    details := public.details_reservation(r, langue);
    perform public.envoyer_email(r.client_id, 'rappel', r.id,
      public.selon_langue(langue, 'Rappel · ', 'Reminder · ') || quoi || public.selon_langue(langue, ' demain', ' tomorrow'),
      public.email_html(langue, titre, intro, details, public.selon_langue(langue, 'Voir ma réservation', 'See my booking'), lien, note),
      public.email_texte(titre, intro, details, lien, note));

    -- Le prestataire.
    langue := public.langue_de(presta.profil_id);
    titre := public.selon_langue(langue, 'C''est demain', 'It''s tomorrow');
    corps_fr := quoi || ' pour ' || public.nom_client(r.client_id) || ' · ' || public.moment_reservation(r, 'fr') || '.';
    corps_en := quoi || ' for ' || public.nom_client(r.client_id) || ' · ' || public.moment_reservation(r, 'en') || '.';
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
    values (presta.profil_id, 'rappel', titre, public.selon_langue(langue, corps_fr, corps_en), r.id,
            public.textes_notification('C''est demain', corps_fr, 'It''s tomorrow', corps_en));
    intro := public.selon_langue(langue, 'Rappel : ', 'Reminder: ') || quoi || public.selon_langue(langue, ' pour ', ' for ') || public.nom_client(r.client_id) || '.';
    note := public.selon_langue(langue, 'Un empêchement ? Prévenez le client au plus vite, depuis la réservation.',
                                        'Something came up? Let the client know as soon as possible, from the booking.');
    details := public.details_reservation(r, langue);
    perform public.envoyer_email(presta.profil_id, 'rappel', r.id,
      public.selon_langue(langue, 'Rappel · ', 'Reminder · ') || quoi || public.selon_langue(langue, ' demain', ' tomorrow'),
      public.email_html(langue, titre, intro, details, public.selon_langue(langue, 'Voir la réservation', 'See the booking'), lien, note),
      public.email_texte(titre, intro, details, lien, note));

    update public.reservations set rappel_envoye_le = now() where id = r.id;
    envoyes := envoyes + 1;
  end loop;
  return envoyes;
end;
$function$;


CREATE OR REPLACE FUNCTION public.expirer_demandes()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'Africa/Dakar'
AS $function$
declare
  d record;
  nb integer := 0;
  maintenant timestamp := now() at time zone 'Africa/Dakar';
  langue text;
  titre_fr text; corps_fr text; titre_en text; corps_en text;
  presta_profil uuid;
  entreprise text;
  suite public.reservations;
begin
  if public.parametre_entier('reservation.expiration_active', 0) <> 1 then
    return 0;
  end if;
  for d in
    select r.* from public.reservations r
     where r.statut = 'en_attente' and public.demande_depassee(r)
     order by r.date_evenement, r.serie_rang nulls first
     for update skip locked
  loop
    update public.reservations set statut = 'expiree' where id = d.id;
    select p.profil_id, p.nom_entreprise into presta_profil, entreprise from public.prestataires p where p.id = d.prestataire_id;
    langue := public.langue_de(d.client_id);
    corps_fr := 'Votre demande à ' || entreprise || ' pour le ' || to_char(d.date_evenement, 'DD/MM/YYYY')
      || ' n''a pas reçu de réponse à temps : elle est close. Vous pouvez en faire une autre.';
    corps_en := 'Your request to ' || entreprise || ' for ' || to_char(d.date_evenement, 'DD/MM/YYYY')
      || ' wasn''t answered in time: it is closed. You can send another one.';
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
    values (d.client_id, 'demande_expiree',
            public.selon_langue(langue, 'Demande expirée', 'Request expired'),
            public.selon_langue(langue, corps_fr, corps_en),
            d.id,
            public.textes_notification('Demande expirée', corps_fr, 'Request expired', corps_en));
    langue := public.langue_de(presta_profil);
    corps_fr := 'La demande de ' || public.nom_client(d.client_id) || ' pour le ' || to_char(d.date_evenement, 'DD/MM/YYYY')
      || ' a expiré sans réponse.';
    corps_en := 'The request from ' || public.nom_client(d.client_id) || ' for ' || to_char(d.date_evenement, 'DD/MM/YYYY')
      || ' expired without a reply.';
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
    values (presta_profil, 'demande_expiree',
            public.selon_langue(langue, 'Demande expirée', 'Request expired'),
            public.selon_langue(langue, corps_fr, corps_en),
            d.id,
            public.textes_notification('Demande expirée', corps_fr, 'Request expired', corps_en));
    -- PK-20 : la série continue — la prochaine date en attente devient la tête ; le prestataire en
    -- est prévenu (son échéance, celle de la demande, ne change pas).
    if d.serie_id is not null then
      select x.* into suite from public.reservations x
       where x.serie_id = d.serie_id and x.serie_rang > d.serie_rang and x.statut = 'en_attente'
         and not public.demande_depassee(x)
       order by x.serie_rang limit 1;
      if suite.id is not null and public.tete_de_serie(suite) then
        corps_fr := 'Rappel : la demande de série de ' || public.nom_client(d.client_id) || ' attend toujours votre réponse ; '
          || 'prochaine date le ' || to_char(suite.date_evenement, 'DD/MM/YYYY') || '. Le délai de réponse de la demande ne change pas.';
        corps_en := 'Reminder: ' || public.nom_client(d.client_id) || '''s series request is still waiting for your reply; '
          || 'next date ' || to_char(suite.date_evenement, 'DD/MM/YYYY') || '. The request''s reply deadline is unchanged.';
        insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
        values (presta_profil, 'nouvelle_demande',
                public.selon_langue(langue, 'La série continue', 'The series continues'),
                public.selon_langue(langue, corps_fr, corps_en),
                suite.id,
                public.textes_notification('La série continue', corps_fr, 'The series continues', corps_en));
      end if;
      suite := null;
    end if;
    nb := nb + 1;
  end loop;
  return nb;
end;
$function$;


CREATE OR REPLACE FUNCTION public.notifier_cloture()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  entreprise text;
  titre_fr text; corps_fr text; titre_en text; corps_en text;
  langue text := public.langue_de(new.client_id);
begin
  if new.serie_rang is not null and new.serie_rang < new.serie_occurrences then
    return new;
  end if;
  select nom_entreprise into entreprise from public.prestataires where id = new.prestataire_id;
  corps_fr := 'Votre avis sur ' || entreprise || ' aide les prochains clients à choisir.';
  corps_en := 'Your review of ' || entreprise || ' helps future clients choose.';
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
  values (new.client_id, 'prestation_terminee',
          public.selon_langue(langue, 'Comment s''est passée la prestation ?', 'How did it go?'),
          public.selon_langue(langue, corps_fr, corps_en),
          new.id,
          public.textes_notification('Comment s''est passée la prestation ?', corps_fr, 'How did it go?', corps_en));
  return new;
end;
$function$;


CREATE OR REPLACE FUNCTION public.notifier_reservation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  titre_fr text; corps_fr text; titre_en text; corps_en text;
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
    titre_fr := case when new.urgence then 'Demande urgente' when directe then 'Nouvelle réservation' else 'Nouvelle demande' end;
    titre_en := case when new.urgence then 'Urgent request' when directe then 'New booking' else 'New request' end;
    corps_fr := public.nom_client(new.client_id) || ' · ' || coalesce(p.titre || ' · ', '') || public.moment_reservation(new, 'fr')
      || case when directe then '.' else '. Vous avez ' || delai || ' h pour répondre.' end;
    corps_en := public.nom_client(new.client_id) || ' · ' || coalesce(p.titre || ' · ', '') || public.moment_reservation(new, 'en')
      || case when directe then '.' else '. You have ' || delai || ' h to reply.' end;
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
    values (presta.profil_id, 'nouvelle_demande',
            public.selon_langue(langue, titre_fr, titre_en), public.selon_langue(langue, corps_fr, corps_en),
            new.id, public.textes_notification(titre_fr, corps_fr, titre_en, corps_en));
  elsif new.statut is distinct from old.statut then
    langue := public.langue_de(new.client_id);
    if new.statut = 'confirmee' then
      corps_fr := presta.nom_entreprise || ' a confirmé : ' || public.moment_reservation(new, 'fr') || '.';
      corps_en := presta.nom_entreprise || ' confirmed: ' || public.moment_reservation(new, 'en') || '.';
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
      values (new.client_id, 'reservation_confirmee',
              public.selon_langue(langue, 'Réservation confirmée', 'Booking confirmed'),
              public.selon_langue(langue, corps_fr, corps_en), new.id,
              public.textes_notification('Réservation confirmée', corps_fr, 'Booking confirmed', corps_en));
    elsif new.statut = 'refusee' then
      corps_fr := presta.nom_entreprise || ' n''est pas disponible : ' || public.moment_reservation(new, 'fr') || '.';
      corps_en := presta.nom_entreprise || ' is not available: ' || public.moment_reservation(new, 'en') || '.';
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
      values (new.client_id, 'reservation_refusee',
              public.selon_langue(langue, 'Demande refusée', 'Request declined'),
              public.selon_langue(langue, corps_fr, corps_en), new.id,
              public.textes_notification('Demande refusée', corps_fr, 'Request declined', corps_en));
    elsif new.statut = 'annulee' and old.statut = 'en_attente' and auth.uid() = new.client_id then
      -- Le client retire sa demande : le prestataire n'a plus à y répondre.
      -- (Une annulation par l'équipe a ses propres notifications.)
      langue := public.langue_de(presta.profil_id);
      corps_fr := public.nom_client(new.client_id) || ' a annulé sa demande : ' || public.moment_reservation(new, 'fr') || '.';
      corps_en := public.nom_client(new.client_id) || ' cancelled their request: ' || public.moment_reservation(new, 'en') || '.';
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
      values (presta.profil_id, 'reservation_annulee',
              public.selon_langue(langue, 'Demande annulée', 'Request cancelled'),
              public.selon_langue(langue, corps_fr, corps_en), new.id,
              public.textes_notification('Demande annulée', corps_fr, 'Request cancelled', corps_en));
    end if;
  end if;
  return new;
end;
$function$;


CREATE OR REPLACE FUNCTION public.profils_contact_historique()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  ancien text := case when tg_op = 'UPDATE' then old.telephone end;
  source text;
  langue text;
  titre_fr text; corps_fr text; titre_en text; corps_en text;
begin
  if new.telephone is not distinct from ancien then
    return new;
  end if;

  source := case
    when new.telephone is null then 'retrait'
    when new.telephone_verifie_le is not null then 'sms'
    -- À l'inscription, la ligne est créée par le serveur d'authentification (handle_new_user), sans
    -- jeton d'utilisateur. (Dans une fonction security definer, current_user est son propriétaire :
    -- c'est le rôle du jeton qui dit d'où vient l'écriture.)
    when tg_op = 'INSERT' and coalesce(auth.role(), '') not in ('authenticated', 'anon') then 'inscription'
    else 'declaration'
  end;

  insert into public.historique_telephone (profil_id, source, ancien, nouveau)
  values (new.profil_id, source, public.numero_masque(ancien), public.numero_masque(new.telephone));

  -- Avertir la personne, sauf à l'inscription (c'est elle qui vient de le donner) et pour un
  -- numéro vérifié par SMS (auth_telephone_confirme a déjà prévenu).
  if source in ('declaration', 'retrait') then
    langue := public.langue_de(new.profil_id);
    if source = 'retrait' then
      titre_fr := 'Numéro de téléphone retiré';
      titre_en := 'Phone number removed';
      corps_fr := 'Le numéro ' || public.numero_masque(ancien) || ' a été vérifié par SMS sur un autre compte et retiré du vôtre. Indiquez votre numéro à la prochaine connexion. Si c''est bien le vôtre, écrivez-nous.';
      corps_en := 'The number ' || public.numero_masque(ancien) || ' was verified by text message on another account and removed from yours. Enter your number at your next sign-in. If it is yours, contact us.';
    else
      titre_fr := case when ancien is null then 'Numéro de téléphone enregistré' else 'Numéro de téléphone changé' end;
      titre_en := case when ancien is null then 'Phone number saved' else 'Phone number changed' end;
      corps_fr := 'Votre numéro est désormais ' || public.numero_masque(new.telephone) || '. Il sert aussi à vous connecter. Si ce n''est pas vous, changez votre mot de passe et écrivez-nous.';
      corps_en := 'Your number is now ' || public.numero_masque(new.telephone) || '. It is also used to sign in. If this was not you, change your password and contact us.';
    end if;
    insert into public.notifications (destinataire_id, type, titre, corps, textes)
    values (new.profil_id, 'securite',
      public.selon_langue(langue, titre_fr, titre_en), public.selon_langue(langue, corps_fr, corps_en),
      public.textes_notification(titre_fr, corps_fr, titre_en, corps_en));
  end if;
  return new;
end;
$function$;


CREATE OR REPLACE FUNCTION public.relancer_prestataires()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'Africa/Dakar'
AS $function$
declare
  d record;
  nb integer := 0;
  langue text;
  titre_fr text; corps_fr text; titre_en text; corps_en text;
  delai integer := public.parametre_entier('reservation.delai_reponse_heures', 48);
begin
  for d in
    select r.id, r.client_id, p.profil_id, r.reponse_attendue_avant, r.date_evenement,
           (r.reponse_attendue_avant <= now()) as echue,
           rl.avant_echeance_le, rl.a_echeance_le
      from public.reservations r
      join public.prestataires p on p.id = r.prestataire_id
      left join public.relances_demandes rl on rl.reservation_id = r.id
     where r.statut = 'en_attente'
       and public.tete_de_serie(r)
       and r.reponse_attendue_avant < now() + interval '12 hours'
       -- À la mise en route, pas de relance pour une échéance passée depuis plus d'un jour.
       and r.reponse_attendue_avant > now() - interval '1 day'
       -- Une demande dépassée ne se confirme plus : rien à relancer.
       and not public.demande_depassee(r)
       and not exists (select 1 from public.propositions pr where pr.reservation_id = r.id)
       and (case when r.reponse_attendue_avant <= now() then rl.a_echeance_le is null
                 else rl.avant_echeance_le is null end)
     for update of r skip locked
  loop
    langue := public.langue_de(d.profil_id);
    if d.echue then
      titre_fr := 'Demande sans réponse';
      titre_en := 'Request without reply';
      corps_fr := 'Le délai de ' || delai || ' h est passé : ' || public.nom_client(d.client_id)
        || ' et l''équipe en sont prévenus. Vous pouvez encore confirmer ou refuser.';
      corps_en := 'The ' || delai || ' h deadline has passed: ' || public.nom_client(d.client_id)
        || ' and the team have been told. You can still accept or decline.';
    else
      titre_fr := 'Demande à traiter';
      titre_en := 'Request to answer';
      corps_fr := public.nom_client(d.client_id) || ' attend votre réponse avant le '
        || to_char(d.reponse_attendue_avant at time zone 'Africa/Dakar', 'DD/MM à HH24"h"MI') || '.';
      corps_en := public.nom_client(d.client_id) || ' is waiting for your reply before '
        || public.jour_court((d.reponse_attendue_avant at time zone 'Africa/Dakar')::date, 'en') || ', '
        || to_char(d.reponse_attendue_avant at time zone 'Africa/Dakar', 'HH24:MI') || '.';
    end if;
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
    values (d.profil_id, 'nouvelle_demande',
            public.selon_langue(langue, titre_fr, titre_en), public.selon_langue(langue, corps_fr, corps_en),
            d.id, public.textes_notification(titre_fr, corps_fr, titre_en, corps_en));
    insert into public.relances_demandes (reservation_id, avant_echeance_le, a_echeance_le)
    values (d.id, case when d.echue then null else now() end, case when d.echue then now() end)
    on conflict (reservation_id) do update
      set avant_echeance_le = coalesce(relances_demandes.avant_echeance_le, excluded.avant_echeance_le),
          a_echeance_le = coalesce(relances_demandes.a_echeance_le, excluded.a_echeance_le);
    nb := nb + 1;
  end loop;
  return nb;
end;
$function$;


CREATE OR REPLACE FUNCTION public.reservations_historique()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  langue text;
  titre_fr text; corps_fr text; titre_en text; corps_en text;
  entreprise text;
  echeance_fr text;
  echeance_en text;
begin
  if tg_op = 'INSERT' then
    perform public.consigner_evenement(new.id, 'creee', jsonb_build_object(
      'prestation', new.prestation_titre, 'date', new.date_evenement, 'estimation_fcfa', new.estimation_fcfa));
    return new;
  end if;

  if new.statut is distinct from old.statut and new.statut in ('confirmee', 'refusee', 'annulee') then
    perform public.consigner_evenement(new.id, new.statut, jsonb_build_object('avant', old.statut));
  end if;

  if new.etat_prestation = 'declaree_terminee' and old.etat_prestation = 'a_venir' then
    perform public.consigner_evenement(new.id, 'prestation_declaree',
      jsonb_build_object('par', new.declaree_par, 'echeance', new.validation_echeance));
    langue := public.langue_de(new.client_id);
    select nom_entreprise into entreprise from public.prestataires where id = new.prestataire_id;
    echeance_fr := to_char(new.validation_echeance at time zone 'Africa/Dakar', 'DD/MM/YYYY "à" HH24"h"MI');
    echeance_en := to_char(new.validation_echeance at time zone 'Africa/Dakar', 'DD/MM/YYYY "at" HH24:MI');
    if new.declaree_par = 'systeme' then
      corps_fr := 'La prestation de ' || entreprise || ' du ' || to_char(new.date_evenement, 'DD/MM/YYYY')
        || ' est passée. Confirmez-la ou signalez un problème avant le ' || echeance_fr
        || ' ; sans réponse, elle sera confirmée.';
      corps_en := 'The service by ' || entreprise || ' on ' || to_char(new.date_evenement, 'DD/MM/YYYY')
        || ' is over. Confirm it or report a problem before ' || echeance_en
        || '; without a reply, it will be confirmed.';
    else
      corps_fr := entreprise || ' indique avoir terminé la prestation du ' || to_char(new.date_evenement, 'DD/MM/YYYY')
        || '. Confirmez-la ou signalez un problème avant le ' || echeance_fr
        || ' ; sans réponse, elle sera confirmée.';
      corps_en := entreprise || ' says the service on ' || to_char(new.date_evenement, 'DD/MM/YYYY')
        || ' is complete. Confirm it or report a problem before ' || echeance_en
        || '; without a reply, it will be confirmed.';
    end if;
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
    values (new.client_id, 'prestation_declaree',
      public.selon_langue(langue, 'Prestation terminée ?', 'Service completed?'),
      public.selon_langue(langue, corps_fr, corps_en),
      new.id,
      public.textes_notification('Prestation terminée ?', corps_fr, 'Service completed?', corps_en));
  end if;

  if new.etat_prestation = 'contestee' and old.etat_prestation is distinct from 'contestee' then
    perform public.consigner_evenement(new.id, 'prestation_contestee', '{}'::jsonb);
  end if;

  if new.etat_prestation = 'validee' and old.etat_prestation is distinct from 'validee' then
    perform public.consigner_evenement(new.id, 'prestation_validee',
      jsonb_build_object('methode', new.validation_methode), new.validation_methode);
    perform public.cloturer_si_possible(new.id);
  end if;
  return new;
end;
$function$;


CREATE OR REPLACE FUNCTION public.signaler_demandes_sans_reponse()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  demande record;
  nb integer := 0;
  delai integer := public.parametre_entier('reservation.delai_reponse_heures', 48);
  langue text;
  titre_fr text; corps_fr text; titre_en text; corps_en text;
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
    corps_fr := demande.nom_entreprise || ' n''a pas répondu dans les ' || delai || ' h. '
      || 'L''équipe Presta Konnect est prévenue et revient vers vous.';
    corps_en := demande.nom_entreprise || ' hasn''t replied within ' || delai || ' h. '
      || 'The Presta Konnect team has been told and will get back to you.';
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
    values (demande.client_id, 'demande_sans_reponse',
            public.selon_langue(langue, 'Pas encore de réponse', 'No reply yet'),
            public.selon_langue(langue, corps_fr, corps_en),
            demande.id,
            public.textes_notification('Pas encore de réponse', corps_fr, 'No reply yet', corps_en));

    -- L'équipe qui gère les réservations.
    corps_fr := demande.nom_entreprise || ' n''a pas répondu à une demande pour le '
      || to_char(demande.date_evenement, 'DD/MM/YYYY') || ' (délai de ' || delai || ' h dépassé).';
    corps_en := demande.nom_entreprise || ' hasn''t replied to a request for '
      || public.jour_court(demande.date_evenement, 'en') || ' (' || delai || ' h deadline passed).';
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id, textes)
    select m.profil_id, 'demande_sans_reponse',
           public.selon_langue(public.langue_de(m.profil_id), 'Demande sans réponse', 'Request without reply'),
           public.selon_langue(public.langue_de(m.profil_id), corps_fr, corps_en),
           demande.id,
           public.textes_notification('Demande sans réponse', corps_fr, 'Request without reply', corps_en)
    from public.admin_membres m
    where public.permission_de(m.profil_id, 'bookings.manage');

    update public.reservations set signalee_sans_reponse_le = now() where id = demande.id;
    nb := nb + 1;
  end loop;
  return nb;
end;
$function$;

