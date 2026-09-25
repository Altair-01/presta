-- Favoris : un prestataire gardé de côté, pour le retrouver sans le chercher.
--
-- Privés : chacun ne voit que les siens. Le prestataire ne sait pas qui l'a
-- mis en favori ; il n'en connaît que le nombre, plus tard, dans ses
-- statistiques.

create table if not exists public.favoris (
  profil_id uuid not null references public.profils (id) on delete cascade,
  prestataire_id uuid not null references public.prestataires (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profil_id, prestataire_id)
);

create index if not exists favoris_prestataire_idx on public.favoris (prestataire_id);

alter table public.favoris enable row level security;

create policy "favoris_select_soi"
  on public.favoris for select
  to authenticated
  using (profil_id = auth.uid());

-- On ne garde que des fiches publiées, et au plus deux cents.
create policy "favoris_insert_soi"
  on public.favoris for insert
  to authenticated
  with check (
    profil_id = auth.uid()
    and exists (select 1 from public.prestataires p where p.id = prestataire_id and p.verifie)
    and (select count(*) from public.favoris f where f.profil_id = auth.uid()) < 200
  );

create policy "favoris_delete_soi"
  on public.favoris for delete
  to authenticated
  using (profil_id = auth.uid());

grant select, insert, delete on public.favoris to authenticated;
