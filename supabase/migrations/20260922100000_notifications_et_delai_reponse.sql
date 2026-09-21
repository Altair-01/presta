-- Notifications in-app et règle des 48 h.
--
-- Un prestataire a 48 h pour répondre à une demande. Passé ce délai, la
-- demande n'est ni annulée ni relancée automatiquement : elle est signalée au
-- client et à l'équipe (profils admin), qui décident de la suite.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  destinataire_id uuid not null references public.profils (id) on delete cascade,
  type text not null check (type in (
    'nouvelle_demande',
    'reservation_confirmee',
    'reservation_refusee',
    'demande_sans_reponse'
  )),
  titre text not null,
  corps text not null,
  reservation_id uuid references public.reservations (id) on delete cascade,
  lue_le timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.notifications is
  'Notifications in-app. Créées uniquement côté serveur (triggers et tâches planifiées), jamais par le client.';

create index if not exists notifications_destinataire_idx
  on public.notifications (destinataire_id, created_at desc);

-- Le destinataire ne peut que marquer une notification comme lue.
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
          or new.reservation_id is distinct from old.reservation_id
          or new.created_at is distinct from old.created_at) then
    raise exception 'Seul le statut de lecture d''une notification est modifiable';
  end if;
  return new;
end;
$$;

create trigger notifications_update_guard
  before update on public.notifications
  for each row execute function public.notifications_guard_update();

alter table public.notifications enable row level security;

create policy "notifications_select_destinataire"
  on public.notifications for select
  to authenticated
  using (destinataire_id = auth.uid());

create policy "notifications_update_destinataire"
  on public.notifications for update
  to authenticated
  using (destinataire_id = auth.uid())
  with check (destinataire_id = auth.uid());

grant select, update on public.notifications to authenticated;

-- Échéance de réponse, et trace du signalement pour ne pas le répéter.
alter table public.reservations
  add column if not exists reponse_attendue_avant timestamptz not null default (now() + interval '48 hours'),
  add column if not exists signalee_sans_reponse_le timestamptz;

create index if not exists reservations_en_attente_echeance_idx
  on public.reservations (reponse_attendue_avant)
  where statut = 'en_attente' and signalee_sans_reponse_le is null;

-- Les traitements serveur (tâche planifiée, triggers en security definer)
-- tournent sous un rôle privilégié et ne relèvent pas des règles réservées
-- aux utilisateurs de l'API. Sans cette exemption, signaler une demande sans
-- réponse lèverait « Non autorisé ».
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
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if new.prestataire_id is distinct from old.prestataire_id
     or new.client_id is distinct from old.client_id
     or new.date_evenement is distinct from old.date_evenement
     or new.acompte_statut is distinct from old.acompte_statut
     or new.reponse_attendue_avant is distinct from old.reponse_attendue_avant
     or new.signalee_sans_reponse_le is distinct from old.signalee_sans_reponse_le then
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

-- Notifications déclenchées par le cycle de vie d'une réservation.
create or replace function public.notifier_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  presta record;
begin
  select p.profil_id, p.nom_entreprise into presta
  from public.prestataires p where p.id = new.prestataire_id;

  if tg_op = 'INSERT' then
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (presta.profil_id, 'nouvelle_demande', 'Nouvelle demande',
            'Demande pour le ' || to_char(new.date_evenement, 'DD/MM/YYYY')
            || '. Vous avez 48 h pour répondre.', new.id);
  elsif new.statut is distinct from old.statut then
    if new.statut = 'confirmee' then
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
      values (new.client_id, 'reservation_confirmee', 'Réservation confirmée',
              presta.nom_entreprise || ' a confirmé le '
              || to_char(new.date_evenement, 'DD/MM/YYYY') || '.', new.id);
    elsif new.statut = 'refusee' then
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
      values (new.client_id, 'reservation_refusee', 'Demande refusée',
              presta.nom_entreprise || ' n''est pas disponible le '
              || to_char(new.date_evenement, 'DD/MM/YYYY') || '.', new.id);
    end if;
  end if;
  return new;
end;
$$;

create trigger reservations_notifier
  after insert or update on public.reservations
  for each row execute function public.notifier_reservation();

-- Signale au client et aux admins les demandes restées sans réponse.
create or replace function public.signaler_demandes_sans_reponse()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  demande record;
  nb integer := 0;
begin
  for demande in
    select r.id, r.client_id, r.date_evenement, p.nom_entreprise
    from public.reservations r
    join public.prestataires p on p.id = r.prestataire_id
    where r.statut = 'en_attente'
      and r.signalee_sans_reponse_le is null
      and r.reponse_attendue_avant < now()
    for update of r skip locked
  loop
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (demande.client_id, 'demande_sans_reponse', 'Pas encore de réponse',
            demande.nom_entreprise || ' n''a pas répondu dans les 48 h. '
            || 'L''équipe Presta Konnect est prévenue et revient vers vous.', demande.id);

    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    select a.id, 'demande_sans_reponse', 'Demande sans réponse',
           demande.nom_entreprise || ' n''a pas répondu à une demande pour le '
           || to_char(demande.date_evenement, 'DD/MM/YYYY') || ' (délai de 48 h dépassé).',
           demande.id
    from public.profils a
    where a.role = 'admin';

    update public.reservations set signalee_sans_reponse_le = now() where id = demande.id;
    nb := nb + 1;
  end loop;
  return nb;
end;
$$;

revoke all on function public.signaler_demandes_sans_reponse() from public, anon, authenticated;

create extension if not exists pg_cron;

select cron.schedule(
  'signaler-demandes-sans-reponse',
  '*/15 * * * *',
  $$select public.signaler_demandes_sans_reponse()$$
);
