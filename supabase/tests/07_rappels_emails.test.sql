-- Rappel la veille et e-mails de confirmation. Les e-mails sont vérifiés dans
-- la file de pg_net : la transaction est annulée, rien ne part réellement.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Une clé de test : sans elle, aucun e-mail n'est préparé.
select vault.create_secret('cle-de-test', 'resend_api_key');

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@courriel.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@courriel.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}'),
  ('a0000000-0000-4000-8000-000000000003', 'demo@demo.presta-konnect.sn', '{"nom_complet": "Démo", "role": "client"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier <b>Pape</b>', 'dakar', true, now());

create temporary view courriels as
  select convert_from(body, 'utf8')::jsonb as corps from net.http_request_queue where url = 'https://api.resend.com/emails';
grant select on courriels to authenticated;

-- ─── Nouvelle demande : un e-mail au prestataire ────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement)
values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000001', current_date + 1);
reset role;
select is(
  (select count(*)::int from courriels where corps -> 'to' ->> 0 = 'pape@courriel.sn' and corps ->> 'subject' like 'Nouvelle demande · %'),
  1,
  'le prestataire reçoit un e-mail pour la nouvelle demande'
);
select ok(
  (select corps ->> 'html' like '%Awa Test vous a envoyé une demande%' from courriels where corps -> 'to' ->> 0 = 'pape@courriel.sn'),
  'l''e-mail dit qui fait la demande'
);
select is(
  (select corps ->> 'from' from courriels limit 1),
  'Presta Konnect <contact@prestakonnect.com>',
  'les e-mails partent de contact@prestakonnect.com'
);

-- ─── Confirmation : un e-mail au client ─────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000001';
reset role;
select is(
  (select count(*)::int from courriels where corps -> 'to' ->> 0 = 'awa@courriel.sn' and corps ->> 'subject' like 'Réservation confirmée · %'),
  1,
  'le client reçoit un e-mail de confirmation'
);
select ok(
  (select corps ->> 'html' like '%Atelier &lt;b&gt;Pape&lt;/b&gt; a confirmé%' and corps ->> 'html' not like '%<b>Pape</b>%'
     from courriels where corps -> 'to' ->> 0 = 'awa@courriel.sn'),
  'un nom ne peut pas injecter de HTML dans l''e-mail'
);
select is(
  (select count(*)::int from public.envois_email where reservation_id = 'c0000000-0000-4000-8000-000000000001'),
  2,
  'chaque e-mail est noté au journal (sans adresse ni texte)'
);

-- ─── Rappel la veille ───────────────────────────────────────────────────
select is(public.envoyer_rappels(), 1, 'une réservation confirmée pour demain reçoit son rappel');
select is(
  (select count(*)::int from public.notifications where reservation_id = 'c0000000-0000-4000-8000-000000000001' and type = 'rappel'),
  2,
  'client et prestataire ont chacun leur notification de rappel'
);
select is(
  (select count(*)::int from courriels where corps ->> 'subject' like 'Rappel · %demain'),
  2,
  'et chacun son e-mail de rappel'
);
select is(public.envoyer_rappels(), 0, 'un seul rappel par date');
select ok(
  (select corps ->> 'text' like '%https://prestakonnect.com/reservations%' from courriels where corps ->> 'subject' like 'Rappel%' limit 1),
  'la version texte porte le lien vers les réservations'
);

-- ─── Ce qui ne part pas ─────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement)
values ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000003', current_date + 3);
reset role;
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000002';
reset role;
select is(
  (select count(*)::int from courriels where corps -> 'to' ->> 0 like '%demo.presta-konnect.sn'),
  0,
  'une adresse de démonstration ne reçoit rien'
);

delete from vault.secrets where name = 'resend_api_key';
select public.envoyer_email('a0000000-0000-4000-8000-000000000001', 'test', null, 'Sujet', '<p>x</p>', 'x');
select is(
  (select count(*)::int from courriels where corps ->> 'subject' = 'Sujet'),
  0,
  'sans clé dans Vault, rien ne part'
);

select * from finish();
rollback;
