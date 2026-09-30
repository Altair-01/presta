-- Invariants de la base : ce qui doit être vrai de toutes les tables.
-- Lancement : `supabase test db` (base locale). Tout se passe dans une
-- transaction annulée : rien ne reste en base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select is_empty(
  $$ select c.relname
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity $$,
  'RLS activée sur chaque table publique'
);

select is_empty(
  $$ select table_name || ' : ' || privilege_type
       from information_schema.role_table_grants
      where table_schema = 'public' and grantee = 'anon'
        and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE') $$,
  'anon n''écrit dans aucune table'
);

select is_empty(
  $$ select table_name || ' : ' || grantee
       from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon', 'authenticated')
        and privilege_type = 'TRUNCATE' $$,
  'aucun rôle d''API n''a TRUNCATE'
);

-- Les fonctions d'administration commencent par exiger une permission : un
-- visiteur anonyme ne peut en appeler aucune.
select is_empty(
  $$ select p.proname
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'admin\_%'
        and has_function_privilege('anon', p.oid, 'execute') $$,
  'aucune fonction admin_* exécutable par anon'
);

-- Les fichiers privés restent privés.
select is(
  (select array_agg(id order by id) from storage.buckets where not public),
  array['litiges', 'messages', 'verifications'],
  'conversations, dossiers de vérification et litiges : stockage privé'
);

select * from finish();
rollback;
