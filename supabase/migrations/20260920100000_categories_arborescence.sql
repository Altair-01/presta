-- Le catalogue passe de 8 catégories à plat à une arborescence
-- macro-catégorie > métier (dossier Presta Konnect).
alter table public.categories
  add column if not exists parent_id uuid references public.categories (id) on delete cascade;

create index if not exists categories_parent_id_idx on public.categories (parent_id);

comment on column public.categories.parent_id is
  'NULL = macro-catégorie ; sinon métier rattaché à sa macro-catégorie.';

-- La gestion du catalogue appartient à l'espace administrateur : jusqu'ici
-- seul le service_role pouvait écrire (aucune policy d'écriture).
create policy "categories_insert_admin"
  on public.categories for insert
  to authenticated
  with check (public.is_admin());

create policy "categories_update_admin"
  on public.categories for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "categories_delete_admin"
  on public.categories for delete
  to authenticated
  using (public.is_admin());
