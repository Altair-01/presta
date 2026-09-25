-- Conversation avant réservation.
--
-- Jusqu'ici, le fil était la réservation : pas de question possible avant
-- d'avoir demandé une date. Désormais un client et un prestataire partagent
-- une conversation unique, ouverte dès la première question ; chaque
-- réservation vient s'y ranger, avec sa carte récapitulative.
--
-- Compatibilité : les versions installées écrivent et lisent encore par
-- réservation. Chaque message garde donc sa réservation quand il en a une —
-- y compris un message écrit dans la conversation, rattaché à la réservation
-- en cours — et la conversation se déduit d'elle.

-- ---------------------------------------------------------------------------
-- La conversation : une par couple client / fiche prestataire.
-- ---------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profils (id) on delete cascade,
  prestataire_id uuid not null references public.prestataires (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (client_id, prestataire_id)
);

comment on table public.conversations is
  'Échange entre un client et un prestataire, avant comme après réservation.';

create index if not exists conversations_prestataire_idx
  on public.conversations (prestataire_id);

-- Participant : le client, ou le propriétaire de la fiche. Security definer,
-- pour les mêmes raisons que est_participant : pas de récursion de policies,
-- et seul un booléen sort.
create or replace function public.participe_conversation(conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversations c
    join public.prestataires p on p.id = c.prestataire_id
    where c.id = conversation
      and (c.client_id = auth.uid() or p.profil_id = auth.uid())
  );
$$;

revoke all on function public.participe_conversation(uuid) from public, anon;
grant execute on function public.participe_conversation(uuid) to authenticated;

-- Retrouve ou crée la conversation d'un couple. Usage interne : aucun
-- contrôle d'identité ici, les appelants s'en chargent.
create or replace function public.conversation_de(client uuid, prestataire uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  trouvee uuid;
begin
  insert into public.conversations (client_id, prestataire_id)
  values (client, prestataire)
  on conflict (client_id, prestataire_id) do nothing
  returning id into trouvee;
  if trouvee is null then
    select id into trouvee from public.conversations
     where client_id = client and prestataire_id = prestataire;
  end if;
  return trouvee;
end;
$$;

revoke all on function public.conversation_de(uuid, uuid) from public, anon, authenticated;

alter table public.conversations enable row level security;

create policy "conversations_select_participants"
  on public.conversations for select
  to authenticated
  using (public.participe_conversation(id));

-- Pas d'écriture directe : on ouvre une conversation par la fonction
-- ci-dessous, qui vérifie la fiche et limite le démarchage.
grant select on public.conversations to authenticated;

-- ---------------------------------------------------------------------------
-- Ouvrir une conversation depuis une fiche, avant toute réservation.
-- ---------------------------------------------------------------------------
create or replace function public.ouvrir_conversation(prestataire uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  moi uuid := auth.uid();
  existante uuid;
  recentes int;
begin
  if moi is null then
    raise exception 'Connectez-vous pour écrire' using errcode = 'P0001', hint = 'non_connecte';
  end if;

  select id into existante from public.conversations
   where client_id = moi and prestataire_id = prestataire;
  if existante is not null then
    return existante;
  end if;

  -- Une fiche vérifiée, qui n'est pas la sienne.
  if not exists (
    select 1 from public.prestataires
     where id = prestataire and verifie and profil_id <> moi
  ) then
    raise exception 'Ce prestataire n''est pas joignable' using errcode = 'P0001', hint = 'prestataire_indisponible';
  end if;

  -- Contre le démarchage de masse : dix nouvelles conversations par jour.
  select count(*) into recentes from public.conversations
   where client_id = moi and created_at > now() - interval '24 hours';
  if recentes >= 10 then
    raise exception 'Trop de nouvelles conversations aujourd''hui' using errcode = 'P0001', hint = 'trop_de_conversations';
  end if;

  return public.conversation_de(moi, prestataire);
end;
$$;

revoke all on function public.ouvrir_conversation(uuid) from public, anon;
grant execute on function public.ouvrir_conversation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Chaque réservation se range dans la conversation du couple.
-- ---------------------------------------------------------------------------
alter table public.reservations
  add column if not exists conversation_id uuid references public.conversations (id) on delete set null;

create index if not exists reservations_conversation_idx
  on public.reservations (conversation_id, created_at);

create or replace function public.reservations_ranger_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.conversation_id := public.conversation_de(new.client_id, new.prestataire_id);
  elsif coalesce(auth.role(), '') in ('authenticated', 'anon') then
    -- Voir 20260925130000 : auth.role(), jamais current_user, dans une
    -- fonction à privilèges élevés.
    new.conversation_id := old.conversation_id;
  end if;
  return new;
end;
$$;

revoke all on function public.reservations_ranger_conversation() from public, anon, authenticated;

drop trigger if exists reservations_conversation on public.reservations;
create trigger reservations_conversation
  before insert or update on public.reservations
  for each row execute function public.reservations_ranger_conversation();

-- Rangement des réservations existantes, sans toucher à leur date de mise à jour.
alter table public.reservations disable trigger reservations_set_updated_at;
update public.reservations
   set conversation_id = public.conversation_de(client_id, prestataire_id)
 where conversation_id is null;
alter table public.reservations enable trigger reservations_set_updated_at;

-- La conversation date de sa première réservation, pas de cette migration.
update public.conversations c
   set created_at = r.premiere
  from (select conversation_id, min(created_at) as premiere
          from public.reservations group by conversation_id) r
 where r.conversation_id = c.id;

-- ---------------------------------------------------------------------------
-- Les messages appartiennent à la conversation.
-- ---------------------------------------------------------------------------
alter table public.messages
  add column if not exists conversation_id uuid references public.conversations (id) on delete cascade;

update public.messages m
   set conversation_id = r.conversation_id
  from public.reservations r
 where r.id = m.reservation_id and m.conversation_id is null;

alter table public.messages alter column reservation_id drop not null;
alter table public.messages alter column conversation_id set not null;

create index if not exists messages_conversation_idx
  on public.messages (conversation_id, created_at);

-- Relie chaque nouveau message à sa conversation et, s'il y en a une, à la
-- réservation en cours : c'est ce que lisent les versions installées.
create or replace function public.messages_rattacher()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.reservation_id is not null then
    -- La réservation fait foi : on ne glisse pas un message dans la
    -- conversation d'un autre en l'annonçant sur sa propre réservation.
    select conversation_id into new.conversation_id
      from public.reservations where id = new.reservation_id;
  elsif new.conversation_id is not null then
    select id into new.reservation_id
      from public.reservations
     where conversation_id = new.conversation_id
       and statut in ('en_attente', 'confirmee')
     order by created_at desc
     limit 1;
  end if;
  return new;
end;
$$;

revoke all on function public.messages_rattacher() from public, anon, authenticated;

drop trigger if exists messages_rattacher on public.messages;
create trigger messages_rattacher
  before insert on public.messages
  for each row execute function public.messages_rattacher();

-- Lecture et accusé de lecture : les deux participants de la conversation.
drop policy if exists "messages_select_participants" on public.messages;
create policy "messages_select_participants"
  on public.messages for select
  to authenticated
  using (public.participe_conversation(conversation_id));

drop policy if exists "messages_update_participants" on public.messages;
create policy "messages_update_participants"
  on public.messages for update
  to authenticated
  using (public.participe_conversation(conversation_id))
  with check (public.participe_conversation(conversation_id));

-- Envoi : la conversation est toujours ouverte. Seul un message adressé
-- explicitement à une réservation close reste refusé, comme avant.
drop policy if exists "messages_insert_participants" on public.messages;
create policy "messages_insert_participants"
  on public.messages for insert
  to authenticated
  with check (
    auteur_id = auth.uid()
    and type in ('texte', 'media')
    and public.participe_conversation(conversation_id)
    and (reservation_id is null or public.fil_ouvert(reservation_id))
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
     or new.conversation_id is distinct from old.conversation_id
     or new.auteur_id is distinct from old.auteur_id
     or new.contenu is distinct from old.contenu
     or new.type is distinct from old.type
     or new.media_chemin is distinct from old.media_chemin
     or new.media_type is distinct from old.media_type
     or new.created_at is distinct from old.created_at then
    raise exception 'Un message envoyé ne peut plus être modifié';
  end if;
  if old.auteur_id = auth.uid() then
    raise exception 'On ne marque pas comme lu son propre message';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profils : on voit le nom de celui avec qui on converse.
-- ---------------------------------------------------------------------------
create or replace function public.est_contrepartie(profil uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversations c
    join public.prestataires p on p.id = c.prestataire_id
    where (c.client_id = profil and p.profil_id = auth.uid())
       or (p.profil_id = profil and c.client_id = auth.uid())
  ) or exists (
    select 1
    from public.reservations r
    join public.prestataires p on p.id = r.prestataire_id
    where (r.client_id = profil and p.profil_id = auth.uid())
       or (p.profil_id = profil and r.client_id = auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Pièces jointes : le premier segment du chemin est une réservation (versions
-- installées) ou une conversation.
-- ---------------------------------------------------------------------------
create or replace function public.est_participant_du_chemin(chemin text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  dossier uuid;
begin
  begin
    dossier := (storage.foldername(chemin))[1]::uuid;
  exception when others then
    return false;
  end;
  return public.participe_conversation(dossier) or public.est_participant(dossier);
end;
$$;

-- ---------------------------------------------------------------------------
-- Push à chaque message de l'autre partie. Pas de ligne de notification :
-- les versions installées ne sauraient pas l'afficher. Un seul push tant que
-- le destinataire n'a pas lu : on ne réveille pas un téléphone par message.
-- ---------------------------------------------------------------------------
create or replace function public.pousser_message()
returns trigger
language plpgsql
security definer
set search_path = public, net
as $$
declare
  conv record;
  destinataire uuid;
  expediteur text;
  corps text;
  envois jsonb;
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
    select coalesce(nullif(btrim(nom_complet), ''), 'Un client') into expediteur
      from public.profils where id = new.auteur_id;
  else
    destinataire := conv.client_id;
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

  corps := case
    when new.type = 'media' and new.media_type = 'video' then 'Vidéo'
    when new.type = 'media' then 'Photo'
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

  if envois is null then
    return new;
  end if;

  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := envois,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json')
  );
  return new;
end;
$$;

revoke all on function public.pousser_message() from public, anon, authenticated;

drop trigger if exists messages_push on public.messages;
create trigger messages_push
  after insert on public.messages
  for each row execute function public.pousser_message();
