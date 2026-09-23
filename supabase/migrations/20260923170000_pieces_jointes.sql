-- Photos et vidéos dans les conversations.
--
-- Différence essentielle avec les photos de fiches : une conversation est
-- privée. Le bucket n'est donc pas public — on lit une pièce jointe par URL
-- signée, et seuls les deux participants du fil peuvent la demander.
-- Le chemin porte l'autorisation : `messages/<reservation_id>/<fichier>`.

-- ---------------------------------------------------------------------------
-- Colonnes : le chemin de la pièce jointe et sa nature.
-- ---------------------------------------------------------------------------
alter table public.messages
  add column if not exists media_chemin text,
  add column if not exists media_type text check (media_type in ('image', 'video'));

comment on column public.messages.media_chemin is
  'Chemin dans le bucket privé « messages » ; jamais une URL publique.';

alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages add constraint messages_type_check
  check (type in ('texte', 'demande', 'media'));

-- Un message porte du texte, ou une pièce jointe, jamais rien.
alter table public.messages drop constraint if exists messages_contenu_check;
alter table public.messages drop constraint if exists messages_contenu_ou_media;
alter table public.messages add constraint messages_contenu_ou_media check (
  case
    when type = 'media' then
      media_chemin is not null
      and media_type is not null
      and char_length(media_chemin) <= 400
      and char_length(coalesce(contenu, '')) <= 2000
    else
      media_chemin is null
      and media_type is null
      and char_length(btrim(contenu)) between 1 and 2000
  end
);

-- `contenu` reste non nul : une pièce jointe sans légende porte une chaîne vide.
alter table public.messages alter column contenu set default '';

-- ---------------------------------------------------------------------------
-- Envoi : un participant d'un fil ouvert peut poster du texte ou une pièce
-- jointe. Rien d'autre, et jamais au nom d'un autre.
-- ---------------------------------------------------------------------------
drop policy if exists "messages_insert_participants" on public.messages;

create policy "messages_insert_participants"
  on public.messages for insert
  to authenticated
  with check (
    auteur_id = auth.uid()
    and type in ('texte', 'media')
    and public.est_participant(reservation_id)
    and public.fil_ouvert(reservation_id)
  );

-- Le garde-fou verrouille aussi la pièce jointe : un message envoyé ne change
-- plus, seul son accusé de lecture bouge.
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
-- Stockage privé des pièces jointes.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'messages',
  'messages',
  false, -- privé : l'accès passe par une URL signée, jamais par un lien deviné
  26214400, -- 25 Mo, de quoi porter une courte vidéo
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Le premier segment du chemin est un identifiant de réservation. Un cast
-- direct dans une policy échouerait sur un chemin mal formé : on l'isole ici.
create or replace function public.est_participant_du_chemin(chemin text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  reservation uuid;
begin
  begin
    reservation := (storage.foldername(chemin))[1]::uuid;
  exception when others then
    return false;
  end;
  return public.est_participant(reservation);
end;
$$;

revoke all on function public.est_participant_du_chemin(text) from public, anon;
grant execute on function public.est_participant_du_chemin(text) to authenticated;

drop policy if exists "messages_media_lecture_participants" on storage.objects;
drop policy if exists "messages_media_envoi_participants" on storage.objects;

create policy "messages_media_lecture_participants"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'messages'
    and public.est_participant_du_chemin(name)
  );

create policy "messages_media_envoi_participants"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'messages'
    and owner = auth.uid()
    and public.est_participant_du_chemin(name)
  );
