-- Rappel la veille et e-mails de confirmation.
--
-- Le dossier de présentation promettait « confirmations et rappels par e-mail
-- et dans l'application ». Désormais :
-- 1. La veille d'une prestation confirmée, client et prestataire reçoivent un
--    rappel : notification dans l'application (et push, selon le réglage
--    « Réservations ») et e-mail. Une tâche horaire, de 8 h à 20 h (heure de
--    Dakar), s'en charge ; chaque date n'a qu'un rappel.
-- 2. E-mails : au prestataire, chaque nouvelle demande ou réservation ; au
--    client, sa réservation confirmée (la réservation directe comprise).
--
-- Les e-mails partent de la base, comme les push : pg_net appelle l'API de
-- Resend avec une clé rangée dans Vault sous le nom `resend_api_key` — posée
-- dans le tableau de bord, jamais dans une migration. Sans clé (base locale,
-- ou tant qu'elle n'est pas posée), rien ne part et le reste fonctionne. Les
-- adresses de démonstration et de test ne reçoivent rien. Chaque e-mail est
-- rédigé dans la langue de son destinataire.

-- ─── Le type « rappel » ──────────────────────────────────────────────────
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type = any (array['nouvelle_demande', 'reservation_confirmee', 'reservation_refusee', 'demande_sans_reponse',
                           'prestation_terminee', 'reservation_annulee', 'litige', 'rappel']));

alter table public.reservations add column if not exists rappel_envoye_le timestamptz;

-- ─── Journal des e-mails : à qui, pour quoi, quand — ni l'adresse, ni le texte ─
create table public.envois_email (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  destinataire_id uuid references public.profils (id) on delete cascade,
  type text not null,
  reservation_id uuid references public.reservations (id) on delete set null,
  requete_id bigint
);
create index envois_email_date_idx on public.envois_email (created_at desc);
alter table public.envois_email enable row level security;
revoke all on public.envois_email from anon, authenticated;

-- ─── Outils ──────────────────────────────────────────────────────────────
create or replace function public.html_echappe(t text)
returns text
language sql
immutable
set search_path = public
as $$
  select replace(replace(replace(replace(replace(coalesce(t, ''),
         '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#39;');
$$;

/** Adresse du site, pour les liens des e-mails. */
create or replace function public.adresse_site()
returns text
language sql
immutable
as $$
  select 'https://prestakonnect.com'::text;
$$;

/** Une adresse qui peut recevoir un e-mail : ni démonstration, ni test. */
create or replace function public.email_envoyable(adresse text)
returns boolean
language sql
immutable
as $$
  select coalesce(adresse ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$', false)
     and adresse !~* '@(demo\.presta-konnect\.sn|tests\.sn|audit\.test)$'
     and adresse !~* '\.(test|invalid|example|localhost)$'
     and adresse !~* '@(example|exemple)\.';
$$;

/** Ce qui est réservé : la prestation, sinon le métier du prestataire. */
create or replace function public.objet_reservation(r public.reservations)
returns text
language sql
stable
set search_path = public
as $$
  select coalesce(
    nullif(btrim(r.prestation_titre), ''),
    (select c.label from public.prestataires p join public.categories c on c.id = p.category_id where p.id = r.prestataire_id),
    'Prestation'
  );
$$;

/** Les lignes de détail d'une réservation : moment, lieu, prix. */
create or replace function public.details_reservation(r public.reservations, langue text)
returns text[]
language sql
stable
set search_path = public
as $$
  select array[
    public.moment_reservation(r, langue),
    case when nullif(btrim(r.lieu), '') is not null
         then public.selon_langue(langue, 'Lieu : ', 'Place: ') || btrim(r.lieu) end,
    case
      when r.prix_convenu_fcfa is not null
        then public.selon_langue(langue, 'Prix convenu : ', 'Agreed price: ') || public.fcfa_texte(r.prix_convenu_fcfa::bigint, langue)
      when r.estimation_fcfa is not null
        then public.selon_langue(langue, 'Estimation : ', 'Estimate: ') || public.fcfa_texte(r.estimation_fcfa::bigint, langue)
          || coalesce(public.selon_langue(langue, ' à ', ' to ') || public.fcfa_texte(r.estimation_max_fcfa::bigint, langue), '')
    end
  ];
$$;

/**
 * Un e-mail aux couleurs de Presta Konnect, comme ceux de l'authentification :
 * titre, introduction, détails (une ligne chacun), bouton, note. Tout texte
 * est échappé : un nom ou un titre ne peut pas injecter de HTML.
 */
create or replace function public.email_html(langue text, titre text, intro text, details text[], bouton text, lien text, note text)
returns text
language sql
immutable
set search_path = public
as $$
  select '<!doctype html><html lang="' || case when langue = 'en' then 'en' else 'fr' end || '"><head><meta charset="utf-8">'
    || '<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Presta Konnect</title></head>'
    || '<body style="margin:0;padding:0;background:#f4f2ec;font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif;color:#0d1133;">'
    || '<div style="display:none;max-height:0;overflow:hidden;">' || public.html_echappe(intro) || '</div>'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2ec;"><tr><td align="center" style="padding:32px 16px;">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;">'
    || '<tr><td style="background:#0d1133;padding:20px 24px;"><span style="color:#f4efe3;font-size:19px;font-weight:600;letter-spacing:-0.01em;">presta konnect</span></td></tr>'
    || '<tr><td style="padding:28px 24px;">'
    || '<h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;">' || public.html_echappe(titre) || '</h1>'
    || '<p style="margin:0 0 18px;font-size:16px;line-height:1.55;color:#3d4263;">' || public.html_echappe(intro) || '</p>'
    || coalesce('<div style="margin:0 0 22px;padding:14px 16px;background:#f4f2ec;border-radius:12px;font-size:15px;line-height:1.6;">'
         || (select string_agg(public.html_echappe(d), '<br>' order by n)
               from unnest(details) with ordinality as x(d, n)
              where nullif(btrim(d), '') is not null)
         || '</div>', '')
    || '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#de4f77;border-radius:999px;">'
    || '<a href="' || public.html_echappe(lien) || '" style="display:inline-block;padding:14px 24px;color:#0d1133;font-size:16px;font-weight:600;text-decoration:none;">'
    || public.html_echappe(bouton) || '</a></td></tr></table>'
    || coalesce('<p style="margin:22px 0 0;font-size:14px;line-height:1.55;color:#5c6080;">' || public.html_echappe(nullif(note, '')) || '</p>', '')
    || '</td></tr></table>'
    || '<p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#7a7d95;">Presta Konnect · '
    || '<a href="mailto:contact@prestakonnect.com" style="color:#7a7d95;">contact@prestakonnect.com</a></p>'
    || '</td></tr></table></body></html>';
$$;

/** La version texte du même e-mail (lue par certains clients, et utile contre les indésirables). */
create or replace function public.email_texte(titre text, intro text, details text[], lien text, note text)
returns text
language sql
immutable
as $$
  select titre || E'\n\n' || intro
    || coalesce(E'\n\n' || (select string_agg(d, E'\n' order by n)
                              from unnest(details) with ordinality as x(d, n)
                             where nullif(btrim(d), '') is not null), '')
    || E'\n\n' || lien
    || coalesce(E'\n\n' || nullif(note, ''), '')
    || E'\n\n— Presta Konnect · contact@prestakonnect.com';
$$;

-- ─── Envoi ───────────────────────────────────────────────────────────────
/** Envoi par l'API de Resend, noté au journal. Sans clé ou sans adresse valable : rien. */
create or replace function public.envoyer_email(destinataire uuid, type text, reservation uuid, sujet text, html text, texte text)
returns void
language plpgsql
security definer
set search_path = public, net
as $$
declare
  adresse text;
  cle text;
  requete bigint;
begin
  select email into adresse from auth.users where id = destinataire;
  if not public.email_envoyable(adresse) then
    return;
  end if;
  select decrypted_secret into cle from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if cle is null then
    return;
  end if;
  requete := net.http_post(
    url := 'https://api.resend.com/emails',
    body := jsonb_build_object(
      'from', 'Presta Konnect <contact@prestakonnect.com>',
      'to', jsonb_build_array(adresse),
      'reply_to', 'contact@prestakonnect.com',
      'subject', sujet,
      'html', html,
      'text', texte),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || cle)
  );
  insert into public.envois_email (destinataire_id, type, reservation_id, requete_id)
  values (destinataire, type, reservation, requete);
end;
$$;

-- ─── Réservations : nouvelle demande (prestataire), confirmation (client) ──
create or replace function public.emails_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  presta record;
  langue text;
  quoi text;
  directe boolean;
  delai integer := public.parametre_entier('reservation.delai_reponse_heures', 48);
  titre text;
  intro text;
  note text;
  details text[];
  lien text := public.adresse_site() || '/reservations';
begin
  -- Comme pour les notifications : la première date d'une série parle pour toute la série.
  if coalesce(new.serie_rang, 1) > 1 then
    return new;
  end if;
  select pr.profil_id, pr.nom_entreprise into presta from public.prestataires pr where pr.id = new.prestataire_id;
  quoi := public.objet_reservation(new);

  if tg_op = 'INSERT' then
    langue := public.langue_de(presta.profil_id);
    directe := not new.urgence and exists (
      select 1 from public.prestations where id = new.prestation_id and mecanique = 'instantanee');
    titre := case when new.urgence then public.selon_langue(langue, 'Demande urgente', 'Urgent request')
                  when directe then public.selon_langue(langue, 'Nouvelle réservation', 'New booking')
                  else public.selon_langue(langue, 'Nouvelle demande', 'New request') end;
    intro := public.nom_client(new.client_id)
      || case when new.urgence then public.selon_langue(langue, ' a besoin de vous au plus vite : ', ' needs you as soon as possible: ')
              when directe then public.selon_langue(langue, ' a réservé : ', ' booked: ')
              else public.selon_langue(langue, ' vous a envoyé une demande : ', ' sent you a request: ') end
      || quoi || '.';
    note := case when directe
                 then public.selon_langue(langue, 'La réservation est confirmée : le créneau est bloqué dans votre calendrier.',
                                                  'The booking is confirmed: the slot is blocked in your calendar.')
                 else public.selon_langue(langue, 'Vous avez ' || delai || ' h pour répondre, depuis l''application ou le site.',
                                                  'You have ' || delai || ' h to reply, from the app or the website.') end;
    details := public.details_reservation(new, langue);
    perform public.envoyer_email(presta.profil_id, 'nouvelle_demande', new.id, titre || ' · ' || quoi,
      public.email_html(langue, titre, intro, details, public.selon_langue(langue, 'Voir la demande', 'See the request'), lien, note),
      public.email_texte(titre, intro, details, lien, note));

  elsif new.statut = 'confirmee' and old.statut is distinct from 'confirmee' then
    langue := public.langue_de(new.client_id);
    titre := public.selon_langue(langue, 'Réservation confirmée', 'Booking confirmed');
    intro := presta.nom_entreprise || public.selon_langue(langue, ' a confirmé votre réservation : ', ' confirmed your booking: ') || quoi || '.';
    note := public.selon_langue(langue, 'Une question, un changement ? Écrivez au prestataire depuis votre réservation.',
                                        'A question or a change? Message the provider from your booking.');
    details := public.details_reservation(new, langue);
    perform public.envoyer_email(new.client_id, 'reservation_confirmee', new.id, titre || ' · ' || quoi,
      public.email_html(langue, titre, intro, details, public.selon_langue(langue, 'Voir ma réservation', 'See my booking'), lien, note),
      public.email_texte(titre, intro, details, lien, note));
  end if;
  return new;
end;
$$;

create trigger reservations_emails
  after insert or update of statut on public.reservations
  for each row execute function public.emails_reservation();

-- ─── Rappel la veille ────────────────────────────────────────────────────
create or replace function public.envoyer_rappels()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.reservations;
  presta record;
  demain date := (now() at time zone 'Africa/Dakar')::date + 1;
  envoyes integer := 0;
  langue text;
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
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (r.client_id, 'rappel', titre,
            quoi || public.selon_langue(langue, ' avec ', ' with ') || presta.nom_entreprise || ' · ' || public.moment_reservation(r, langue) || '.',
            r.id);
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
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (presta.profil_id, 'rappel', titre,
            quoi || public.selon_langue(langue, ' pour ', ' for ') || public.nom_client(r.client_id) || ' · ' || public.moment_reservation(r, langue) || '.',
            r.id);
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
$$;

-- Toutes les heures de 8 h à 20 h (Dakar vit à l'heure UTC, sans heure d'été).
select cron.schedule('rappels-veille', '0 8-20 * * *', 'select public.envoyer_rappels()');

-- ─── Droits : tout ceci reste côté serveur ───────────────────────────────
revoke all on function public.html_echappe(text) from public, anon, authenticated;
revoke all on function public.email_envoyable(text) from public, anon, authenticated;
revoke all on function public.objet_reservation(public.reservations) from public, anon, authenticated;
revoke all on function public.details_reservation(public.reservations, text) from public, anon, authenticated;
revoke all on function public.email_html(text, text, text, text[], text, text, text) from public, anon, authenticated;
revoke all on function public.email_texte(text, text, text[], text, text) from public, anon, authenticated;
revoke all on function public.envoyer_email(uuid, text, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.emails_reservation() from public, anon, authenticated;
revoke all on function public.envoyer_rappels() from public, anon, authenticated;
