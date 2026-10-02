-- Un jeton dont la session est fermée, ou dont le compte est bloqué, ne sert
-- plus (ANO-011, ANO-013). Transaction annulée.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@tests.sn', '{"nom_complet": "Awa Test", "role": "client"}');
insert into auth.sessions (id, user_id) values ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001');

select set_config('request.jwt.claims',
  '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated", "session_id": "c0000000-0000-4000-8000-000000000001"}', true);
set local role authenticated;
select ok(public.session_ouverte(), 'session ouverte : accès');
select lives_ok($$ select public.verifier_session() $$, 'PostgREST laisse passer la requête');
select is(current_setting('response.headers', true), '[{"Cache-Control": "no-store"}]', 'et sa réponse ne sera gardée par aucun cache (ANO-023)');
select lives_ok($$ select 1 from public.notifications $$, 'le temps réel et la lecture fonctionnent');
reset role;

-- La personne se déconnecte : la session disparaît.
delete from auth.sessions where id = 'c0000000-0000-4000-8000-000000000001';
set local role authenticated;
select ok(not public.session_ouverte(), 'session fermée : plus d’accès');
select throws_ok($$ select public.verifier_session() $$, 'PT401', null, 'PostgREST refuse la requête (401)');
select is_empty($$ select 1 from public.notifications $$, 'le temps réel ne voit plus rien');
reset role;

-- Compte bloqué par l'équipe, même avec une session encore présente.
insert into auth.sessions (id, user_id) values ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001');
update public.profils set statut_compte = 'bloque' where id = 'a0000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims',
  '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated", "session_id": "c0000000-0000-4000-8000-000000000002"}', true);
set local role authenticated;
select ok(not public.session_ouverte(), 'compte bloqué : plus d’accès, session ou non');
reset role;

-- Un visiteur n'est pas concerné.
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select lives_ok($$ select public.verifier_session() $$, 'un visiteur passe');
reset role;

select * from finish();
rollback;
