-- Droits du rôle d'administration.
--
-- Le durcissement de septembre a retiré des privilèges à `anon` et
-- `authenticated`, jamais à `service_role` : tous les garde-fous l'exemptent
-- explicitement, puisqu'il ne sert que côté serveur, avec une clé qui
-- n'atteint jamais un appareil.
--
-- La base distante s'est pourtant retrouvée sans `select` sur `categories`,
-- là où la base locale l'avait — un écart qui ne se voit qu'au moment où un
-- script d'administration échoue. On rend donc ces droits explicites plutôt
-- que de dépendre des privilèges par défaut, qui varient selon le rôle ayant
-- créé chaque table.

grant usage on schema public to service_role;

grant select, insert, update, delete
  on all tables in schema public to service_role;

grant usage, select
  on all sequences in schema public to service_role;

grant execute
  on all functions in schema public to service_role;

-- Les tables créées plus tard hériteront des mêmes droits.
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;

alter default privileges in schema public
  grant usage, select on sequences to service_role;

alter default privileges in schema public
  grant execute on functions to service_role;
