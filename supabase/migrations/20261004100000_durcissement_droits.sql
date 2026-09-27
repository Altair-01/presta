-- Audit de sécurité (lot 4 de l'espace administrateur) : défense en profondeur.
--
-- Un visiteur (anon) n'écrit jamais dans les tables publiques : toutes les
-- écritures demandent une session. La RLS refusait déjà ces écritures ; les
-- droits les refusent désormais aussi, au cas où une règle serait un jour trop
-- large.
--
-- TRUNCATE n'est pas soumis à la RLS : aucun rôle d'API ne doit le détenir.
-- REFERENCES et TRIGGER ne servent qu'à créer des objets (migrations).
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- Tables créées plus tard par les migrations : mêmes droits par défaut.
alter default privileges for role postgres in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from authenticated;
