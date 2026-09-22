-- Une demande de réservation porte sur un créneau de l'une de ces trois formes :
--   journee : une date entière ;
--   horaire : une date, une heure de début et une durée en heures ;
--   periode : plusieurs jours consécutifs, de date_evenement à date_fin.
-- La demande ouvre le fil de messages : son premier message la récapitule.

alter table public.reservations
  add column if not exists type_creneau text not null default 'journee'
    check (type_creneau in ('journee', 'horaire', 'periode')),
  add column if not exists heure_debut time,
  add column if not exists duree_heures numeric(4, 1),
  add column if not exists date_fin date,
  add column if not exists lieu text check (lieu is null or char_length(lieu) <= 200),
  add column if not exists nb_personnes integer
    check (nb_personnes is null or nb_personnes between 1 and 10000);

-- Chaque forme a ses champs, et seulement ceux-là. Une plage horaire tient
-- dans la journée : elle ne passe pas minuit.
alter table public.reservations add constraint reservations_creneau_coherent check (
  (type_creneau = 'journee'
     and heure_debut is null and duree_heures is null and date_fin is null)
  or (type_creneau = 'horaire'
     and heure_debut is not null and date_fin is null
     and duree_heures > 0
     and extract(epoch from heure_debut) / 3600 + duree_heures <= 24)
  or (type_creneau = 'periode'
     and date_fin > date_evenement
     and heure_debut is null and duree_heures is null)
);

-- « sam. 3 oct. », sans dépendre de la locale du serveur.
create or replace function public.jour_court(d date)
returns text
language sql
immutable
as $$
  select (array['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'])[extract(isodow from d)]
      || ' ' || extract(day from d)::int
      || ' ' || (array['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août',
                       'sept.', 'oct.', 'nov.', 'déc.'])[extract(month from d)];
$$;

create or replace function public.heure_courte(h time)
returns text
language sql
immutable
as $$
  select extract(hour from h)::int || 'h' || lpad(extract(minute from h)::int::text, 2, '0');
$$;

-- Créneau lisible : « sam. 3 oct. · 14h00 – 17h00 (3 h) ».
create or replace function public.resume_creneau(r public.reservations)
returns text
language sql
stable
as $$
  select case r.type_creneau
    when 'journee' then public.jour_court(r.date_evenement) || ' · journée entière'
    when 'horaire' then public.jour_court(r.date_evenement) || ' · '
      || public.heure_courte(r.heure_debut) || ' – '
      || public.heure_courte((r.heure_debut + make_interval(mins => (r.duree_heures * 60)::int))::time)
      -- « 3 h », « 2,5 h » : ni point final, ni point décimal.
      || ' (' || replace(rtrim(to_char(r.duree_heures, 'FM990.9'), '.'), '.', ',') || ' h)'
    else 'du ' || public.jour_court(r.date_evenement) || ' au ' || public.jour_court(r.date_fin)
      || ' (' || (r.date_fin - r.date_evenement + 1) || ' jours)'
  end;
$$;

-- Distingue la demande (message structuré, écrit par le serveur) des
-- messages libres.
alter table public.messages
  add column if not exists type text not null default 'texte' check (type in ('texte', 'demande'));

-- Seul le serveur écrit un message de type « demande ».
drop policy if exists "messages_insert_participants" on public.messages;
create policy "messages_insert_participants"
  on public.messages for insert
  to authenticated
  with check (
    auteur_id = auth.uid()
    and type = 'texte'
    and public.est_participant(reservation_id)
    and public.fil_ouvert(reservation_id)
  );

create or replace function public.messages_guard_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.reservation_id is distinct from old.reservation_id
     or new.auteur_id is distinct from old.auteur_id
     or new.contenu is distinct from old.contenu
     or new.type is distinct from old.type
     or new.created_at is distinct from old.created_at then
    raise exception 'Un message envoyé ne peut plus être modifié';
  end if;
  if old.auteur_id = auth.uid() then
    raise exception 'On ne marque pas comme lu son propre message';
  end if;
  return new;
end;
$$;

-- Nouvelle demande : premier message du fil + notification au prestataire,
-- tous deux porteurs du créneau. Remplace la version précédente.
create or replace function public.notifier_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  presta record;
  creneau text := public.resume_creneau(new);
  details text;
begin
  select p.profil_id, p.nom_entreprise into presta
  from public.prestataires p where p.id = new.prestataire_id;

  if tg_op = 'INSERT' then
    details := 'Demande de réservation · ' || creneau
      || coalesce(E'\nLieu : ' || nullif(btrim(new.lieu), ''), '')
      || coalesce(E'\nPersonnes : ' || new.nb_personnes, '')
      || coalesce(E'\n\n' || nullif(btrim(new.message), ''), '');

    insert into public.messages (reservation_id, auteur_id, contenu, type)
    values (new.id, new.client_id, details, 'demande');

    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (presta.profil_id, 'nouvelle_demande', 'Nouvelle demande',
            creneau || '. Vous avez 48 h pour répondre.', new.id);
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
