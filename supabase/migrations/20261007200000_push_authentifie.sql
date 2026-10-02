-- Notifications push : envoi authentifié auprès d'Expo (audit du 01/10/2026,
-- ANO-031).
--
-- Sans jeton d'accès, le service d'Expo accepte une notification de quiconque
-- connaît le jeton d'un téléphone : un tiers qui en obtiendrait un pourrait
-- envoyer des messages au nom de Presta Konnect (hameçonnage). Expo permet
-- d'exiger un jeton d'accès (réglage « Enhanced Security for Push
-- Notifications » du projet) ; la fonction l'envoie désormais s'il est rangé
-- dans Vault sous « expo_access_token », comme la clé Resend. Tant qu'il n'y
-- est pas, l'envoi reste sans jeton : rien ne casse avant l'activation.
--
-- Ordre d'activation : créer le jeton sur expo.dev, le ranger dans Vault, puis
-- seulement activer le réglage dans le projet Expo.

create or replace function public.envoyer_expo(destinataire uuid, origine text, titre text, envois jsonb)
returns void
language plpgsql
security definer
set search_path = public, net
as $$
declare
  requete bigint;
  jeton text;
begin
  if envois is null or jsonb_array_length(envois) = 0 then
    return;
  end if;
  select decrypted_secret into jeton from vault.decrypted_secrets where name = 'expo_access_token' limit 1;
  requete := net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := envois,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json')
      || case when jeton is null then '{}'::jsonb else jsonb_build_object('Authorization', 'Bearer ' || jeton) end
  );
  insert into public.envois_push (destinataire_id, origine, titre, nb_appareils, requete_id)
  values (destinataire, origine, left(titre, 200), jsonb_array_length(envois), requete);
end;
$$;

revoke all on function public.envoyer_expo(uuid, text, text, jsonb) from public, anon, authenticated;
