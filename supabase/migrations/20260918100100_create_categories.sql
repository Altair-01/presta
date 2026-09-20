-- Référentiel des catégories de prestations (décoration, mariage, ...).
-- Écriture réservée à l'équipe (service_role / dashboard) : pas de policy
-- insert/update/delete pour les rôles applicatifs.
-- Colonnes key/label/hint alignées sur apps/mobile/src/lib/categories.ts
-- (Category) pour que la migration ultérieure du catalogue vers Supabase
-- se fasse sans renommage.
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  label text not null,
  hint text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

comment on table public.categories is
  'Catégories de prestations (décoration, mariage, maquillage, ...) — référentiel commun.';

alter table public.categories enable row level security;

create policy "categories_select_authenticated"
  on public.categories for select
  to authenticated
  using (true);
