-- Demande de réservation d'un client auprès d'un prestataire.
-- Le montant de l'acompte n'est pas stocké ici : le paiement (Wave/Orange
-- Money) est géré par une Edge Function qui recalcule et vérifie le montant
-- côté serveur ; cette table ne garde que le statut du paiement.
create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  prestataire_id uuid not null references public.prestataires (id) on delete restrict,
  client_id uuid not null references public.profils (id) on delete restrict,
  date_evenement date not null,
  message text,
  statut text not null default 'en_attente'
    check (statut in ('en_attente', 'confirmee', 'refusee', 'annulee', 'terminee')),
  acompte_statut text not null default 'non_paye'
    check (acompte_statut in ('non_paye', 'paye')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.reservations is
  'Demande de réservation client -> prestataire, avec statut de cycle de vie et statut de paiement.';
comment on column public.reservations.acompte_statut is
  'Modifiable uniquement par le service_role (webhook de paiement), jamais par le client ou le prestataire.';

create index if not exists reservations_prestataire_id_idx on public.reservations (prestataire_id);
create index if not exists reservations_client_id_idx on public.reservations (client_id);

create trigger reservations_set_updated_at
  before update on public.reservations
  for each row execute function public.set_updated_at();

-- Verrouille les colonnes sensibles et les transitions de statut :
-- - personne (hors service_role) ne peut changer prestataire_id, client_id,
--   date_evenement ou acompte_statut après création ;
-- - le client ne peut qu'annuler une réservation en attente ;
-- - le prestataire ne peut que confirmer/refuser une demande en attente,
--   ou clore une réservation confirmée.
create or replace function public.reservations_guard_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  is_client boolean := auth.uid() = old.client_id;
  is_prestataire boolean := exists (
    select 1 from public.prestataires
    where id = old.prestataire_id and profil_id = auth.uid()
  );
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  if new.prestataire_id is distinct from old.prestataire_id
     or new.client_id is distinct from old.client_id
     or new.date_evenement is distinct from old.date_evenement
     or new.acompte_statut is distinct from old.acompte_statut then
    raise exception 'Modification non autorisée sur cette réservation';
  end if;

  if is_prestataire then
    if new.statut is distinct from old.statut
       and not (
         (old.statut = 'en_attente' and new.statut in ('confirmee', 'refusee'))
         or (old.statut = 'confirmee' and new.statut = 'terminee')
       ) then
      raise exception 'Transition de statut non autorisée pour le prestataire';
    end if;
  elsif is_client then
    if new.statut is distinct from old.statut
       and not (old.statut = 'en_attente' and new.statut = 'annulee') then
      raise exception 'Un client ne peut qu''annuler une réservation en attente';
    end if;
  else
    raise exception 'Non autorisé';
  end if;

  return new;
end;
$$;

create trigger reservations_update_guard
  before update on public.reservations
  for each row execute function public.reservations_guard_update();

alter table public.reservations enable row level security;

create policy "reservations_select_involved"
  on public.reservations for select
  to authenticated
  using (
    client_id = auth.uid()
    or exists (
      select 1 from public.prestataires
      where id = prestataire_id and profil_id = auth.uid()
    )
  );

create policy "reservations_insert_client"
  on public.reservations for insert
  to authenticated
  with check (
    client_id = auth.uid()
    and statut = 'en_attente'
    and acompte_statut = 'non_paye'
  );

create policy "reservations_update_involved"
  on public.reservations for update
  to authenticated
  using (
    client_id = auth.uid()
    or exists (
      select 1 from public.prestataires
      where id = prestataire_id and profil_id = auth.uid()
    )
  )
  with check (
    client_id = auth.uid()
    or exists (
      select 1 from public.prestataires
      where id = prestataire_id and profil_id = auth.uid()
    )
  );
