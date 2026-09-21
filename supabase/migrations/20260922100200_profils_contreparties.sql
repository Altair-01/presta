-- Un client et un prestataire liés par une réservation doivent pouvoir lire
-- le profil l'un de l'autre : nom affiché dans le fil de messages et dans les
-- demandes reçues. Hors de cette relation, un profil reste privé.
--
-- Vérification en security definer : écrite directement en policy, elle
-- relirait reservations puis prestataires, dont la policy appelle is_admin(),
-- qui relit profils — récursion infinie.
create or replace function public.est_contrepartie(profil uuid)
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
    where (r.client_id = profil and p.profil_id = auth.uid())
       or (p.profil_id = profil and r.client_id = auth.uid())
  );
$$;

create policy "profils_select_contreparties"
  on public.profils for select
  to authenticated
  using (public.est_contrepartie(id));

-- Le nom est désormais demandé à l'inscription et transmis dans les
-- métadonnées, comme le rôle.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text := new.raw_user_meta_data ->> 'role';
  nom text := nullif(left(btrim(new.raw_user_meta_data ->> 'nom_complet'), 120), '');
begin
  insert into public.profils (id, role, nom_complet)
  values (
    new.id,
    case
      when requested_role in ('client', 'prestataire') then requested_role
      else 'client'
    end,
    nom
  );
  return new;
end;
$$;
