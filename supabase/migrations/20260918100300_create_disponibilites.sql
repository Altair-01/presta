-- Disponibilité (ou indisponibilité) d'un prestataire à une date donnée.
create table if not exists public.disponibilites (
  id uuid primary key default gen_random_uuid(),
  prestataire_id uuid not null references public.prestataires (id) on delete cascade,
  date date not null,
  disponible boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (prestataire_id, date)
);

comment on table public.disponibilites is
  'Calendrier de disponibilité d''un prestataire, une ligne par date renseignée.';

create index if not exists disponibilites_prestataire_id_idx on public.disponibilites (prestataire_id);

create trigger disponibilites_set_updated_at
  before update on public.disponibilites
  for each row execute function public.set_updated_at();

alter table public.disponibilites enable row level security;

-- Visible par tout utilisateur connecté (nécessaire pour vérifier une date
-- avant de réserver).
create policy "disponibilites_select_authenticated"
  on public.disponibilites for select
  to authenticated
  using (true);

create policy "disponibilites_insert_own"
  on public.disponibilites for insert
  to authenticated
  with check (
    exists (
      select 1 from public.prestataires
      where id = prestataire_id and profil_id = auth.uid()
    )
  );

create policy "disponibilites_update_own"
  on public.disponibilites for update
  to authenticated
  using (
    exists (
      select 1 from public.prestataires
      where id = prestataire_id and profil_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.prestataires
      where id = prestataire_id and profil_id = auth.uid()
    )
  );

create policy "disponibilites_delete_own"
  on public.disponibilites for delete
  to authenticated
  using (
    exists (
      select 1 from public.prestataires
      where id = prestataire_id and profil_id = auth.uid()
    )
  );
