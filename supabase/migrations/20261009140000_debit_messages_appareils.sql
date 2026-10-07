-- Trois points de l'audit du 01/10/2026 (07/10/2026).
--
-- ANO-009 — Débit des messages : un compte pouvait envoyer des dizaines de
-- messages par seconde, chacun suivi d'une notification. Au-delà de
-- `messagerie.messages_par_minute` (30 par défaut) messages écrits par une
-- même personne en une minute, l'envoi est refusé (P0001, hint « trop_vite »).
-- Les messages écrits par le serveur (récapitulatif de demande, devis) ne
-- comptent pas.
--
-- ANO-033 — Déconnexion sans réseau : le téléphone restait inscrit aux
-- notifications du compte. Chaque appareil est désormais lié à la session qui
-- l'a enregistré (`appareils.session_id`) ; une session fermée ou expirée ne
-- reçoit plus rien. L'application finit en outre la déconnexion (session
-- fermée côté serveur, appareil retiré) dès que le réseau revient.
-- Les appareils enregistrés avant cette migration (session inconnue) gardent
-- leurs notifications jusqu'à leur prochain enregistrement.
--
-- Aucune donnée existante ne change.

-- ─── ANO-009 : débit des messages ─────────────────────────────────────────
insert into public.parametres (cle, valeur, libelle, section, minimum, maximum)
values ('messagerie.messages_par_minute', '30', 'Messages qu''une personne peut envoyer par minute', 'moderation', 5, 120)
on conflict (cle) do nothing;

create index if not exists messages_auteur_date_idx on public.messages (auteur_id, created_at desc);

create or replace function public.messages_debit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or new.auteur_id is distinct from auth.uid() or new.type not in ('texte', 'media') then
    return new;
  end if;
  if (select count(*) from public.messages m
       where m.auteur_id = new.auteur_id and m.type in ('texte', 'media')
         and m.created_at > now() - interval '1 minute')
     >= public.parametre_entier('messagerie.messages_par_minute', 30) then
    raise exception 'Trop de messages en peu de temps' using errcode = 'P0001', hint = 'trop_vite';
  end if;
  return new;
end;
$$;
revoke all on function public.messages_debit() from public, anon, authenticated;
drop trigger if exists messages_debit on public.messages;
create trigger messages_debit before insert on public.messages
  for each row execute function public.messages_debit();

-- ─── ANO-033 : appareils liés à leur session ──────────────────────────────
alter table public.appareils add column if not exists session_id uuid;

/** La session de l'enregistrement, posée par le serveur (jamais lue du client). */
create or replace function public.appareils_session()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.session_id := case when auth.uid() = new.profil_id then nullif(auth.jwt() ->> 'session_id', '')::uuid end;
  return new;
end;
$$;
revoke all on function public.appareils_session() from public, anon, authenticated;
drop trigger if exists appareils_session on public.appareils;
create trigger appareils_session before insert or update on public.appareils
  for each row execute function public.appareils_session();

/** Un appareil reçoit les notifications tant que sa session est ouverte (inconnue : par défaut, oui). */
create or replace function public.appareil_actif(session uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select session is null or exists (select 1 from auth.sessions s where s.id = session);
$$;
revoke all on function public.appareil_actif(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.envoyer_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  messages jsonb;
begin
  -- Toujours consultable dans l'application ; sur le téléphone, si souhaité.
  if not public.push_souhaite(new.destinataire_id, public.categorie_notification(new.type)) then
    return new;
  end if;
  select jsonb_agg(jsonb_build_object(
           'to', a.jeton,
           'title', new.titre,
           'body', new.corps,
           'sound', 'default',
           -- Lu par l'application au toucher, pour ouvrir le bon écran.
           'data', jsonb_build_object('type', new.type, 'reservation_id', new.reservation_id)
         ))
    into messages
    from public.appareils a
   where a.profil_id = new.destinataire_id
     and public.appareil_actif(a.session_id);
  -- Sans appareil, la notification reste consultable dans l'app, c'est tout.
  perform public.envoyer_expo(new.destinataire_id, 'notification', new.titre, messages);
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.pousser_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
   where a.profil_id = destinataire
     and public.appareil_actif(a.session_id);

  -- Au journal des envois : ni l'expéditeur, ni le texte.
  perform public.envoyer_expo(destinataire, 'message', null, envois);
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.pousser(destinataire uuid, titre text, corps text, donnees jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'net'
AS $function$
declare
  envois jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', a.jeton, 'title', titre, 'body', corps, 'sound', 'default', 'data', donnees))
    into envois
    from public.appareils a
   where a.profil_id = destinataire
     and public.appareil_actif(a.session_id);
  perform public.envoyer_expo(destinataire, 'systeme', titre, envois);
end;
$function$;
