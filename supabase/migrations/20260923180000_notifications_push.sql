-- Notifications push.
--
-- Les notifications existent déjà en base et s'affichent dans l'application.
-- Il leur manquait d'atteindre un prestataire qui n'a pas l'application
-- ouverte — ce qui vide de son sens le délai de 48 h affiché au client.
--
-- L'envoi part de la base : un trigger sur `notifications` appelle l'API push
-- d'Expo pour les appareils du destinataire. Pas de secret à stocker, et une
-- notification ne peut pas être « oubliée » par le client.

-- pg_net crée toujours son propre schéma « net », quel que soit le schéma demandé.
create extension if not exists pg_net;

-- ---------------------------------------------------------------------------
-- Appareils d'un utilisateur : un jeton de notification par appareil.
-- ---------------------------------------------------------------------------
create table if not exists public.appareils (
  jeton text primary key,
  profil_id uuid not null references public.profils (id) on delete cascade,
  plateforme text not null check (plateforme in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.appareils is
  'Jetons de notification push, un par appareil. Lisibles et modifiables par leur seul propriétaire.';

create index if not exists appareils_profil_idx on public.appareils (profil_id);

drop trigger if exists appareils_set_updated_at on public.appareils;
create trigger appareils_set_updated_at
  before update on public.appareils
  for each row execute function public.set_updated_at();

alter table public.appareils enable row level security;

create policy "appareils_select_proprietaire"
  on public.appareils for select
  to authenticated
  using (profil_id = auth.uid());

create policy "appareils_insert_proprietaire"
  on public.appareils for insert
  to authenticated
  with check (profil_id = auth.uid());

create policy "appareils_update_proprietaire"
  on public.appareils for update
  to authenticated
  using (profil_id = auth.uid())
  with check (profil_id = auth.uid());

create policy "appareils_delete_proprietaire"
  on public.appareils for delete
  to authenticated
  using (profil_id = auth.uid());

grant select, insert, update, delete on public.appareils to authenticated;

-- ---------------------------------------------------------------------------
-- Envoi : une requête par notification, vers les appareils du destinataire.
-- ---------------------------------------------------------------------------
create or replace function public.envoyer_push()
returns trigger
language plpgsql
security definer
set search_path = public, net
as $$
declare
  messages jsonb;
begin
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

  -- Personne n'a installé l'application, ou pas encore autorisé les
  -- notifications : la notification reste consultable dans l'app, c'est tout.
  if messages is null then
    return new;
  end if;

  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := messages,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Accept', 'application/json'
    )
  );
  return new;
end;
$$;

revoke all on function public.envoyer_push() from public, anon, authenticated;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push
  after insert on public.notifications
  for each row execute function public.envoyer_push();
