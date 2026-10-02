-- Réponses de l'API jamais conservées (audit du 01/10/2026, ANO-023).
--
-- L'appli iOS gardait sur le disque, dans le cache d'URL du système, la
-- connexion (adresse, mot de passe, jetons) et les réponses de l'API (profil,
-- réservations, notifications) ; Android garde de même les réponses lues, un
-- navigateur aussi. Le correctif est d'abord dans l'appli (module
-- sans-cache-http). En plus, chaque réponse de l'API REST porte désormais
-- « Cache-Control: no-store », qui interdit à tout cache — appareil,
-- navigateur, intermédiaire — de la garder. L'authentification et le stockage
-- ne passent pas par ici : l'appli s'en charge.
--
-- La fonction écrit désormais un en-tête : elle n'est plus « stable ».

create or replace function public.verifier_session()
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  perform set_config('response.headers', '[{"Cache-Control": "no-store"}]', true);
  if auth.role() = 'authenticated' and not public.session_ouverte() then
    raise exception 'Session fermée' using errcode = 'PT401', hint = 'session_fermee';
  end if;
end;
$$;
