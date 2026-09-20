-- Avis clients : pilier de la confiance dans le dossier Presta Konnect.
-- Un avis est adossé à une réservation terminée — pas d'avis sans prestation,
-- et un seul avis par réservation.
create table if not exists public.avis (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null unique references public.reservations (id) on delete cascade,
  prestataire_id uuid not null references public.prestataires (id) on delete cascade,
  client_id uuid not null references public.profils (id) on delete cascade,
  note integer not null check (note between 1 and 5),
  commentaire text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.avis is
  'Avis laissé par un client après une prestation terminée. Public en lecture.';

create index if not exists avis_prestataire_id_idx on public.avis (prestataire_id);

create trigger avis_set_updated_at
  before update on public.avis
  for each row execute function public.set_updated_at();

-- Vérifie la cohérence avec la réservation et verrouille ce qui ne doit plus
-- bouger. En trigger plutôt qu'en policy : la comparaison entre la nouvelle
-- ligne et la réservation est ambiguë à écrire dans un WITH CHECK.
create or replace function public.avis_guard()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  reservation public.reservations%rowtype;
begin
  if tg_op = 'UPDATE' then
    if new.reservation_id is distinct from old.reservation_id
       or new.prestataire_id is distinct from old.prestataire_id
       or new.client_id is distinct from old.client_id then
      raise exception 'Un avis reste rattaché à sa réservation';
    end if;
    return new;
  end if;

  select * into reservation from public.reservations where id = new.reservation_id;
  if reservation.prestataire_id is distinct from new.prestataire_id then
    raise exception 'L''avis doit viser le prestataire de la réservation';
  end if;
  if reservation.client_id is distinct from new.client_id then
    raise exception 'Seul le client de la réservation peut laisser l''avis';
  end if;
  return new;
end;
$$;

create trigger avis_coherence
  before insert or update on public.avis
  for each row execute function public.avis_guard();

alter table public.avis enable row level security;

-- Les avis sont publics : ils servent à choisir avant même d'avoir un compte.
create policy "avis_select_tous"
  on public.avis for select
  to anon, authenticated
  using (true);

-- Seul le client d'une réservation terminée peut déposer son avis.
create policy "avis_insert_client"
  on public.avis for insert
  to authenticated
  with check (
    client_id = auth.uid()
    and exists (
      select 1 from public.reservations r
      where r.id = reservation_id
        and r.client_id = auth.uid()
        and r.statut = 'terminee'
    )
  );

create policy "avis_update_auteur"
  on public.avis for update
  to authenticated
  using (client_id = auth.uid())
  with check (client_id = auth.uid());

-- Suppression réservée à la modération (espace administrateur).
create policy "avis_delete_admin"
  on public.avis for delete
  to authenticated
  using (public.is_admin());

-- Note moyenne et nombre d'avis, pour l'affichage et le tri du catalogue.
-- security_invoker : la vue applique les policies de celui qui la lit, elle
-- n'ouvre donc aucun accès que les tables n'accordent pas déjà.
create or replace view public.prestataires_notes
with (security_invoker = true) as
select
  p.id as prestataire_id,
  count(a.id) as nb_avis,
  round(avg(a.note)::numeric, 1) as note_moyenne
from public.prestataires p
left join public.avis a on a.prestataire_id = p.id
group by p.id;
