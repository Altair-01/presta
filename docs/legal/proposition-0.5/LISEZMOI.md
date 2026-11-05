# Proposition 0.5 — statut et publication

## Deux versions à ne pas confondre

| | Version | Où |
|---|---|---|
| **Applicable** (acceptée par les utilisateurs) | **0.4 — 27 octobre 2026** | `docs/legal/01` à `03`, publiée sur le site (`apps/web/src/contenu/juridique.ts`), envoyée à l'inscription (`VERSION_CONDITIONS = '0.4'`, `@presta/schemas`), enregistrée dans `profils.conditions_version` |
| **Proposée** (non applicable) | 0.5 — 5 novembre 2026 | ce dossier : `01`, `02`, `03`, `06` (détail des cookies) |

`scripts/juridique.mjs` ne lit que `docs/legal/` : rien de ce dossier ne part sur le site. Il
refuse de compiler si la version des textes diffère de `VERSION_CONDITIONS`.

Le paiement de l'acompte n'est **pas** dans la 0.5 : projet distinct, `../projets/paiement-acompte.md`.

## Avant de publier

1. Avis de l'avocat sur la 0.5 (questions encadrées dans chaque texte) et arbitrage des
   formalités CDP (`../04-dossier-cdp.md`, section 1).
2. Champs restants complétés : téléphone de l'éditrice (mentions légales) ; entités des
   sous-traitants confirmées avec les contrats acceptés (Supabase Pte. Ltd., Plus Five Five, Inc.).
3. Inventaire des cookies revérifié (`06-detail-des-cookies.md`) : tests `e2e/inventaire-stockage.spec.ts`
   et `src/lib/inventaire-cookies.test.ts`, plus la vérification avec la clé Turnstile de production.
4. Date d'entrée en vigueur fixée, **15 jours au moins** après l'annonce (CGU, article 2).

## Publier (une seule PR, dans cet ordre)

1. Remplacer `docs/legal/01` à `03` par ceux de ce dossier et y ajouter `06-detail-des-cookies.md` ;
   mettre à jour la date de la ligne « Version » si elle change.
2. `VERSION_CONDITIONS = '0.5'` dans `packages/schemas/src/index.ts`.
3. `node scripts/juridique.mjs` (il vérifie l'accord des versions) : la page `/cookies` s'ouvre
   d'elle-même (elle répond 404 tant que son texte n'est pas publié).
4. Contrôles (`scripts/controles.sh`), puis `./scripts/deployer-site.sh`.
5. Nouvelle build des applications (elles embarquent `VERSION_CONDITIONS`).

## Transition site / applications

- **Textes affichés** : le site montre la version publiée ; l'application ouvre les pages du site
  (`apps/mobile/src/lib/juridique.ts`), donc la même version, dès le déploiement.
- **Version enregistrée à l'inscription** : c'est la valeur envoyée par le client. Le site envoie
  0.5 dès son déploiement ; **une build déjà installée continue d'envoyer 0.4** alors qu'elle
  affiche la 0.5. L'écart dure jusqu'à la mise à jour de toutes les builds.
  Recommandation, avant la publication : que le serveur enregistre lui-même la version en vigueur
  (paramètre, lu par `handle_new_user`), au lieu de la valeur envoyée. Cela demande une migration :
  non faite ici, à décider.

## Utilisateurs existants

- Leur compte garde `conditions_version = '0.4'` et sa date : c'est la version qu'ils ont acceptée.
- CGU, article 2 : ils sont informés **dans les Services** au moins 15 jours avant ; sans
  suppression de leur compte, la nouvelle version s'applique à la date annoncée. **Aucun moyen
  d'informer tout le monde n'existe aujourd'hui** (pas de bandeau ni de notification groupée) :
  à construire avant la publication (bandeau sur le site et dans l'application, ou notification
  à chacun ; une build antérieure à la 11 ne connaît pas les nouveaux types de notification).
- Faut-il une nouvelle acceptation explicite (écran à la prochaine connexion, nouvelle date
  enregistrée) plutôt que l'acceptation par l'usage ? **À trancher par l'avocat.**
