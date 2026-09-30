-- Sessions : chacun voit et ferme les siennes, jamais celles des autres ; les
-- limites d'inactivité se lisent sans compte (le site les applique avant même
-- de savoir qui est connecté). Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ibou@tests.sn', '{"nom_complet": "Ibou Test", "role": "client"}');
insert into auth.sessions (id, user_id, created_at, updated_at, user_agent, ip) values
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', now() - interval '2 days', now() - interval '1 hour',
   'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1', '41.82.10.1'),
  ('e0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', now() - interval '1 day', now(),
   'Presta/9 CFNetwork/3826 Darwin/25.0.0', '41.82.10.2'),
  ('e0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000003', now(), now(), 'okhttp/4.12.0', '41.82.10.3');

select is(
  (select (public.limites_session() ->> 'inactivite_minutes')::int),
  60,
  'les limites de session ont leurs valeurs par défaut'
);

set local role anon;
select lives_ok($$ select public.limites_session() $$, 'un visiteur lit les limites de session');
select throws_ok($$ select * from public.mes_sessions() $$, '42501', null, 'un visiteur ne liste aucune session');
reset role;

-- Awa, connectée sur sa session d'application.
select set_config('request.jwt.claims',
  '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated", "session_id": "e0000000-0000-4000-8000-000000000002"}', true);
set local role authenticated;
select results_eq(
  $$ select id::text, courante from public.mes_sessions() order by id $$,
  $$ values ('e0000000-0000-4000-8000-000000000001', false), ('e0000000-0000-4000-8000-000000000002', true) $$,
  'on voit ses propres sessions, et laquelle est la sienne'
);
select public.fermer_une_session('e0000000-0000-4000-8000-000000000003');
select public.fermer_une_session('e0000000-0000-4000-8000-000000000001');
reset role;

select is(
  (select count(*)::int from auth.sessions where id = 'e0000000-0000-4000-8000-000000000003'),
  1,
  'on ne ferme pas la session de quelqu''un d''autre'
);
select is(
  (select count(*)::int from auth.sessions where id = 'e0000000-0000-4000-8000-000000000001'),
  0,
  'on ferme une de ses sessions à distance'
);
select is(
  (select count(*)::int from auth.sessions where user_id = 'a0000000-0000-4000-8000-000000000001'),
  1,
  'les autres sessions restent ouvertes'
);

select * from finish();
rollback;
