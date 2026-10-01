-- « Introuvable » répond 404, pas 500.
--
-- PostgREST traduit une erreur levée avec le code P0002 en réponse 500 : un
-- litige, une réservation ou un compte inexistant passait pour une panne du
-- serveur (audit du 01/10/2026, ANO-005). PT404 est le code que PostgREST
-- traduit en 404. Les applications s'appuient sur l'indice (« introuvable »),
-- qui ne change pas. Pour toute nouvelle fonction : PT404.
do $$
declare
  f record;
begin
  for f in
    select p.oid from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.prosrc like '%errcode = ''P0002''%'
  loop
    execute replace(pg_get_functiondef(f.oid), 'errcode = ''P0002''', 'errcode = ''PT404''');
  end loop;
end;
$$;
