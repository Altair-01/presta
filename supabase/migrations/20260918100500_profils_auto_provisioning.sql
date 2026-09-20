-- Crée automatiquement la ligne public.profils correspondant à tout nouvel
-- utilisateur Supabase Auth (sinon aucune FK vers profils(id) n'est
-- utilisable pour un utilisateur qui vient de s'inscrire).
--
-- Le rôle demandé à l'inscription est lu dans raw_user_meta_data (passé via
-- supabase.auth.signUp({ options: { data: { role } } }) côté app), mais
-- jamais fait confiance aveuglément : seules les valeurs 'client' et
-- 'prestataire' sont acceptées (whitelist), toute autre valeur — y compris
-- 'admin' — retombe sur 'client'. C'est cette whitelist qui empêche une
-- auto-élévation de privilège via les métadonnées d'inscription, que
-- security definer contourne sinon les policies de public.profils.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text := new.raw_user_meta_data ->> 'role';
begin
  insert into public.profils (id, role)
  values (
    new.id,
    case
      when requested_role in ('client', 'prestataire') then requested_role
      else 'client'
    end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
