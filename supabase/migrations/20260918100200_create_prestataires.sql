-- Fiche prestataire publique, rattachée à un profil (role = 'prestataire').
create table if not exists public.prestataires (
  id uuid primary key default gen_random_uuid(),
  profil_id uuid not null unique references public.profils (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete restrict,
  nom_entreprise text not null,
  description text,
  ville text,
  cover_image_url text,
  verifie boolean not null default false,
  verifie_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.prestataires is
  'Fiche prestataire (catalogue), rattachée 1-1 à un profil utilisateur.';
comment on column public.prestataires.verifie is
  'Badge vérifié — modifiable uniquement par l''équipe (service_role/admin), jamais par le prestataire lui-même.';

create index if not exists prestataires_category_id_idx on public.prestataires (category_id);

create trigger prestataires_set_updated_at
  before update on public.prestataires
  for each row execute function public.set_updated_at();

-- Empêche un prestataire de s'auto-attribuer le badge vérifié.
create or replace function public.prestataires_prevent_self_verification()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (new.verifie is distinct from old.verifie
      or new.verifie_at is distinct from old.verifie_at)
     and auth.role() <> 'service_role'
     and not public.is_admin() then
    raise exception 'Seule l''équipe Presta peut modifier le badge vérifié';
  end if;
  return new;
end;
$$;

create trigger prestataires_verification_guard
  before update on public.prestataires
  for each row execute function public.prestataires_prevent_self_verification();

alter table public.prestataires enable row level security;

-- Catalogue visible par tout utilisateur connecté.
create policy "prestataires_select_authenticated"
  on public.prestataires for select
  to authenticated
  using (true);

-- Un utilisateur ne peut créer sa fiche prestataire que pour lui-même,
-- avec role='prestataire' déjà posé sur son profil, et jamais pré-vérifiée.
create policy "prestataires_insert_own"
  on public.prestataires for insert
  to authenticated
  with check (
    profil_id = auth.uid()
    and verifie = false
    and exists (
      select 1 from public.profils
      where id = auth.uid() and role = 'prestataire'
    )
  );

create policy "prestataires_update_own"
  on public.prestataires for update
  to authenticated
  using (profil_id = auth.uid())
  with check (profil_id = auth.uid());

create policy "prestataires_delete_own"
  on public.prestataires for delete
  to authenticated
  using (profil_id = auth.uid());
