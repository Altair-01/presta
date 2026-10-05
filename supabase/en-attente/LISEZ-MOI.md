# Migrations en attente

Ces fichiers sont prêts et testés, mais ne doivent pas encore partir en
production. Ils restent hors de `supabase/migrations/` et `supabase/tests/` :
`./scripts/deployer-site.sh` refuse tout déploiement tant qu'une migration du
dossier `migrations/` n'est pas en production.

## Pièces d'identité : consultation toujours journalisée

`20261009100000_pieces_identite_journal.sql` et `16_pieces_identite.test.sql`
(revue technique du 05/10/2026).

Aujourd'hui, un membre de l'équipe qui a `providers.read` (Modération, Support,
Opérations, Admin) peut lister et signer les pièces d'identité directement par
l'API de stockage, sans passer par `admin_consulter_piece`, donc sans trace au
journal. Avec cette migration, le stockage ne signe une pièce pour l'équipe que
dans les deux minutes qui suivent sa consultation journalisée.

Le site passe déjà par la consultation journalisée. L'appli aussi à partir de
la **build 13** (écran d'examen des dossiers). Les builds précédentes signent
les pièces directement : poussée trop tôt, cette migration vide leur écran
d'examen (le site, lui, continue de fonctionner).

**Quand la build 13 est installée par l'équipe :**

1. Renommer la migration avec un horodatage postérieur à la dernière migration
   en production (sinon `supabase db push` la refuse), puis la déplacer dans
   `supabase/migrations/`.
2. Déplacer `16_pieces_identite.test.sql` dans `supabase/tests/`.
3. `supabase migration up` (base locale), puis `supabase test db`.
4. `supabase db push`, puis `./scripts/controles.sh`.

Décision métier encore ouverte : faut-il que la Modération et le Support voient
les pièces d'identité ? Aujourd'hui, `providers.read` le leur permet.
