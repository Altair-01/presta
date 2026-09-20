-- Fonctions utilitaires partagées par toutes les tables applicatives.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Profil applicatif : une ligne par utilisateur Supabase Auth.
create table if not exists public.profils (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'client'
    check (role in ('client', 'prestataire', 'admin')),
  nom_complet text,
  telephone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profils is
  'Profil applicatif lié à un utilisateur Supabase Auth (1 ligne par utilisateur).';

create trigger profils_set_updated_at
  before update on public.profils
  for each row execute function public.set_updated_at();

-- Vérifie si l'utilisateur courant est un administrateur Presta.
-- security invoker : s'appuie sur la policy "profils_select_own" ci-dessous,
-- qui autorise toujours un utilisateur à lire sa propre ligne.
create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1 from public.profils
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Empêche un utilisateur de s'auto-promouvoir (client -> prestataire/admin).
-- Seul le service_role (Edge Function / dashboard) ou un admin peut changer le rôle.
create or replace function public.profils_prevent_role_escalation()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and auth.role() <> 'service_role'
     and not public.is_admin() then
    raise exception 'Seul un administrateur peut modifier le rôle du profil';
  end if;
  return new;
end;
$$;

create trigger profils_role_guard
  before update on public.profils
  for each row execute function public.profils_prevent_role_escalation();

alter table public.profils enable row level security;

create policy "profils_select_own"
  on public.profils for select
  to authenticated
  using (id = auth.uid());

create policy "profils_insert_own"
  on public.profils for insert
  to authenticated
  with check (id = auth.uid());

create policy "profils_update_own"
  on public.profils for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
