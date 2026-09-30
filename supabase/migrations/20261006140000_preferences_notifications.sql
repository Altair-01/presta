-- Gestion des notifications : ce que chacun reçoit sur son téléphone.
--
-- Toutes les notifications restent écrites dans la table `notifications` et
-- consultables dans l'écran du même nom. Ce que la personne choisit, c'est ce
-- qui part en plus sur son téléphone (push), par catégorie :
--   - messages       : nouveau message dans une conversation ;
--   - demandes       : nouvelle demande reçue (prestataires) ;
--   - reservations   : confirmation, refus, annulation, demande restée sans
--                      réponse, fin de prestation ;
--   - litiges        : échanges et décisions d'un litige.
-- Sans ligne, tout est reçu. Le serveur tient ces choix : c'est lui qui
-- envoie, l'application ne fait que les afficher.

create table if not exists public.preferences_notifications (
  profil_id uuid primary key references public.profils (id) on delete cascade,
  messages boolean not null default true,
  demandes boolean not null default true,
  reservations boolean not null default true,
  litiges boolean not null default true,
  maj_le timestamptz not null default now()
);

comment on table public.preferences_notifications is
  'Catégories de notifications envoyées sur le téléphone (push). Sans ligne : toutes.';

alter table public.preferences_notifications enable row level security;
revoke all on public.preferences_notifications from anon, authenticated;
grant select, insert, update on public.preferences_notifications to authenticated;

drop policy if exists "preferences_select_proprietaire" on public.preferences_notifications;
create policy "preferences_select_proprietaire"
  on public.preferences_notifications for select to authenticated
  using (profil_id = auth.uid());

drop policy if exists "preferences_insert_proprietaire" on public.preferences_notifications;
create policy "preferences_insert_proprietaire"
  on public.preferences_notifications for insert to authenticated
  with check (profil_id = auth.uid());

drop policy if exists "preferences_update_proprietaire" on public.preferences_notifications;
create policy "preferences_update_proprietaire"
  on public.preferences_notifications for update to authenticated
  using (profil_id = auth.uid())
  with check (profil_id = auth.uid());

-- La date de mise à jour est celle du serveur.
create or replace function public.preferences_notifications_maj()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.maj_le := now();
  return new;
end;
$$;
revoke all on function public.preferences_notifications_maj() from public, anon, authenticated;

drop trigger if exists preferences_notifications_maj on public.preferences_notifications;
create trigger preferences_notifications_maj
  before insert or update on public.preferences_notifications
  for each row execute function public.preferences_notifications_maj();

-- ─── Ce que souhaite la personne ──────────────────────────────────────────
create or replace function public.push_souhaite(personne uuid, categorie text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select case categorie
             when 'messages' then p.messages
             when 'demandes' then p.demandes
             when 'reservations' then p.reservations
             when 'litiges' then p.litiges
           end
      from public.preferences_notifications p
     where p.profil_id = personne
  ), true);
$$;
revoke all on function public.push_souhaite(uuid, text) from public, anon, authenticated;

/** Catégorie d'un type de notification. */
create or replace function public.categorie_notification(type text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
           when type = 'nouvelle_demande' then 'demandes'
           when type = 'litige' then 'litiges'
           else 'reservations'
         end;
$$;

-- ─── Push d'une notification : seulement si la catégorie est souhaitée ────
create or replace function public.envoyer_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
   where a.profil_id = new.destinataire_id;
  -- Sans appareil, la notification reste consultable dans l'app, c'est tout.
  perform public.envoyer_expo(new.destinataire_id, 'notification', new.titre, messages);
  return new;
end;
$$;

-- ─── Push d'un nouveau message : seulement si les messages sont souhaités ─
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
