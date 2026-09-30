-- Preuve de l'acceptation des conditions : quelle version, et quand.
--
-- L'inscription (application et site) présente les conditions d'utilisation
-- et la politique de confidentialité ; créer son compte vaut acceptation. On
-- garde la version acceptée et la date, écrites par le serveur à la création
-- du profil : la version vient de l'inscription (métadonnées du compte), la
-- date est celle du serveur. Personne ne les réécrit ensuite depuis l'API.

alter table public.profils
  add column if not exists conditions_version text
    check (conditions_version is null or conditions_version ~ '^[0-9]{1,2}\.[0-9]{1,2}$'),
  add column if not exists conditions_acceptees_le timestamptz;

comment on column public.profils.conditions_version is
  'Version des conditions d''utilisation acceptée à l''inscription (null : compte antérieur).';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text := new.raw_user_meta_data ->> 'role';
  nom text := nullif(left(btrim(new.raw_user_meta_data ->> 'nom_complet'), 120), '');
  version text := new.raw_user_meta_data ->> 'conditions';
  acceptee boolean := version ~ '^[0-9]{1,2}\.[0-9]{1,2}$';
begin
  insert into public.profils (id, role, nom_complet, conditions_version, conditions_acceptees_le)
  values (
    new.id,
    case
      when requested_role in ('client', 'prestataire') then requested_role
      else 'client'
    end,
    nom,
    case when acceptee then version end,
    case when acceptee then now() end
  );
  return new;
end;
$$;

-- Ni à l'insertion (le profil naît du déclencheur ci-dessus), ni ensuite : ces
-- deux colonnes ne s'écrivent pas depuis l'API.
create or replace function public.profils_conditions_serveur()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.conditions_version := null;
    new.conditions_acceptees_le := null;
  elsif new.conditions_version is distinct from old.conditions_version
     or new.conditions_acceptees_le is distinct from old.conditions_acceptees_le then
    raise exception 'Acceptation des conditions écrite par le serveur' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.profils_conditions_serveur() from public, anon, authenticated;

drop trigger if exists profils_conditions_serveur on public.profils;
create trigger profils_conditions_serveur
  before insert or update on public.profils
  for each row execute function public.profils_conditions_serveur();
