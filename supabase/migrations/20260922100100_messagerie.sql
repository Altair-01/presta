-- Messagerie : un fil par réservation, entre le client et le prestataire.
--
-- Le fil n'a pas de table propre : c'est la réservation. Il s'ouvre dès la
-- demande — le client a souvent des questions avant confirmation — et passe en
-- lecture seule quand la réservation est close (refusée, annulée, terminée).

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  auteur_id uuid not null references public.profils (id) on delete cascade,
  contenu text not null check (char_length(btrim(contenu)) between 1 and 2000),
  lu_le timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.messages is
  'Messages d''un fil de réservation. Lisibles par ses deux participants uniquement.';

create index if not exists messages_reservation_idx
  on public.messages (reservation_id, created_at);

-- Participant = client de la réservation ou propriétaire de la fiche
-- prestataire. Security definer : la réponse ne dépend pas des policies du
-- lecteur sur reservations, et ne divulgue qu'un booléen.
create or replace function public.est_participant(reservation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.reservations r
    join public.prestataires p on p.id = r.prestataire_id
    where r.id = reservation
      and (r.client_id = auth.uid() or p.profil_id = auth.uid())
  );
$$;

create or replace function public.fil_ouvert(reservation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.reservations r
    where r.id = reservation and r.statut in ('en_attente', 'confirmee')
  );
$$;

-- Seul le destinataire peut marquer un message comme lu ; rien d'autre ne
-- bouge une fois envoyé.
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
     or new.created_at is distinct from old.created_at then
    raise exception 'Un message envoyé ne peut plus être modifié';
  end if;
  if old.auteur_id = auth.uid() then
    raise exception 'On ne marque pas comme lu son propre message';
  end if;
  return new;
end;
$$;

create trigger messages_update_guard
  before update on public.messages
  for each row execute function public.messages_guard_update();

alter table public.messages enable row level security;

create policy "messages_select_participants"
  on public.messages for select
  to authenticated
  using (public.est_participant(reservation_id));

create policy "messages_insert_participants"
  on public.messages for insert
  to authenticated
  with check (
    auteur_id = auth.uid()
    and public.est_participant(reservation_id)
    and public.fil_ouvert(reservation_id)
  );

create policy "messages_update_participants"
  on public.messages for update
  to authenticated
  using (public.est_participant(reservation_id))
  with check (public.est_participant(reservation_id));

grant select, insert, update on public.messages to authenticated;

-- Diffusion en temps réel. Realtime applique les policies ci-dessus : un
-- abonné ne reçoit que les messages des fils dont il est participant.
alter publication supabase_realtime add table public.messages;
