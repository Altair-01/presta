-- État de l'envoi des e-mails dans la supervision. Transaction annulée : la
-- clé posée ici dans Vault et les réponses simulées de pg_net disparaissent.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'super@tests.sn', '{"nom_complet": "Super Test", "role": "client"}');
insert into public.admin_membres (profil_id, role_cle) values ('a0000000-0000-4000-8000-000000000001', 'super_admin');
delete from vault.secrets where name = 'resend_api_key';
delete from public.envois_email;

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select is((public.admin_supervision(7) -> 'emails' ->> 'cle')::boolean, false, 'sans clé : la supervision le dit');
select throws_ok($$ select public.etat_emails(now()) $$, '42501', null, 'etat_emails n’est pas appelable par l’API');
reset role;

select vault.create_secret('re_cle_de_test_secrete', 'resend_api_key');
-- Trois envois : accepté, refusé par Resend (message avec une adresse), sans réponse.
insert into net._http_response (id, status_code, content) values
  (-101, 200, '{"id":"x"}'),
  (-102, 403, '{"statusCode":403,"message":"You can only send testing emails to your own email address (khady@exemple.sn)."}');
insert into public.envois_email (destinataire_id, type, requete_id) values
  ('a0000000-0000-4000-8000-000000000001', 'alerte', -101),
  ('a0000000-0000-4000-8000-000000000001', 'alerte', -102),
  ('a0000000-0000-4000-8000-000000000001', 'alerte', -103);

set local role authenticated;
create temp table etat on commit drop as select public.admin_supervision(7) -> 'emails' as e;
reset role;
select is((select (e ->> 'cle')::boolean from etat), true, 'clé posée : la supervision le dit');
select ok((select e::text not like '%re_cle_de_test%' from etat), 'la valeur de la clé ne sort jamais');
select is((select (e ->> 'envoyes')::int from etat), 3, 'trois envois');
select is((select (e ->> 'acceptes')::int from etat), 1, 'un accepté');
select is((select (e ->> 'refuses')::int from etat), 1, 'un refusé');
select is((select (e ->> 'sans_reponse')::int from etat), 1, 'un sans réponse');
select is((select e -> 'derniere_erreur' ->> 'message' from etat),
  'You can only send testing emails to your own email address ([e-mail]).', 'erreur de Resend lisible, adresse masquée');

select * from finish();
rollback;
