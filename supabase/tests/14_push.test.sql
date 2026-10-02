-- Envoi des notifications push à Expo : avec le jeton d'accès s'il est rangé
-- dans Vault, sans sinon (ANO-031). La transaction est annulée : la requête
-- mise en file n'est jamais envoyée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn', '{"nom_complet": "Awa Test", "role": "client"}');

select public.envoyer_expo('a0000000-0000-4000-8000-000000000001', 'systeme', 'Titre', '[{"to": "ExponentPushToken[audit]"}]'::jsonb);
select ok(
  (select not (headers ? 'Authorization') from net.http_request_queue order by id desc limit 1),
  'sans jeton dans Vault : envoi sans en-tête d’authentification'
);

select vault.create_secret('jeton-de-test', 'expo_access_token');
select public.envoyer_expo('a0000000-0000-4000-8000-000000000001', 'systeme', 'Titre', '[{"to": "ExponentPushToken[audit]"}]'::jsonb);
select is(
  (select headers ->> 'Authorization' from net.http_request_queue order by id desc limit 1),
  'Bearer jeton-de-test',
  'avec le jeton rangé dans Vault : envoi authentifié'
);
select ok(
  not has_function_privilege('authenticated', 'public.envoyer_expo(uuid, text, text, jsonb)', 'execute'),
  'personne ne peut appeler l’envoi depuis l’API'
);

select * from finish();
rollback;
