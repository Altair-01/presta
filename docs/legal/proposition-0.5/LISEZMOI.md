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

## Trois versions à distinguer

| Notion | Définition | Où elle vit aujourd'hui |
|---|---|---|
| **Version publiée** | Le texte en vigueur sur le site à un instant donné | `VERSION_JURIDIQUE` (`apps/web/src/contenu/juridique.ts`), ligne « Version » de `docs/legal/` |
| **Version présentée** | Le texte que la personne a eu sous les yeux (ou à portée d'un lien) au moment d'accepter | Nulle part : l'application ouvre les pages du site, qui montrent la version publiée, quelle que soit la build |
| **Version acceptée** | Celle que la personne a confirmée, par un geste à elle (créer son compte, ou un bouton « J'accepte ») | `profils.conditions_version` et `conditions_acceptees_le`, posés par le serveur à l'inscription d'après la valeur **envoyée par le client** (`VERSION_CONDITIONS`, figée dans chaque build) |

Le serveur ne doit **jamais** écrire de lui-même la version publiée comme version acceptée : ce ne
serait la preuve d'aucun geste de la personne. De même, avoir ouvert un lien vers un texte mis à
jour n'établit pas qu'elle l'a accepté.

## Mécanisme proposé (à implémenter plus tard ; aucune migration dans cette PR)

1. **Le serveur fournit la version publiée** : une lecture publique (par exemple
   `conditions_en_vigueur()`) rend le numéro, la date et une empreinte des textes publiés.
2. **Le client présente cette version** : il affiche les liens vers les textes de ce numéro, et
   garde le numéro et l'empreinte reçus.
3. **La personne confirme** : à l'inscription (création du compte) ou par « J'accepte » ; le client
   renvoie le numéro et l'empreinte **présentés**.
4. **Le serveur vérifie et consigne** : il n'enregistre l'acceptation que si la version présentée
   est la version publiée ; sinon, refus avec un motif (`conditions_perimees`), et le client
   recharge les textes et redemande. Chaque acceptation va dans un historique en insertion seule
   (personne, version, empreinte, date, canal : site ou build, mode : inscription ou
   réacceptation). `profils.conditions_version` reste la dernière version acceptée, pour les
   builds existantes ; l'historique existant (inscriptions déjà faites) est gardé tel quel.
5. **Anciennes builds** (qui envoient une version figée, sans empreinte) : leur acceptation est
   consignée **comme déclarée par la build**, marquée « présentation non vérifiée », sans jamais
   être réécrite en version publiée ; si cette version n'est plus la version publiée, la personne
   est invitée à confirmer la nouvelle à sa prochaine connexion sur une build à jour ou sur le
   site. Une version minimale d'application peut être exigée si l'avocat l'estime nécessaire.
6. **Erreurs** : version présentée périmée (texte changé entre l'affichage et l'envoi) → refus et
   nouvel affichage ; empreinte inconnue → refus ; panne du serveur → l'inscription n'aboutit pas,
   rien n'est enregistré à moitié.

## Transition site / applications

- **Textes affichés** : le site montre la version publiée ; l'application ouvre les pages du site
  (`apps/mobile/src/lib/juridique.ts`), donc la même version, dès le déploiement.
- **Version enregistrée à l'inscription aujourd'hui** : la valeur envoyée par le client. Le site
  envoie 0.5 dès son déploiement ; **une build déjà installée continue d'envoyer 0.4** alors
  qu'elle affiche la 0.5. Sans le mécanisme ci-dessus, cet écart n'est ni détecté ni corrigé :
  à mettre en place avant la publication, ou à accepter en connaissance de cause (avis de l'avocat).

## Utilisateurs existants

- Leur compte garde `conditions_version = '0.4'` et sa date : c'est la version qu'ils ont acceptée,
  et elle ne sera pas réécrite.
- CGU, article 2 : ils sont informés **dans les Services** au moins 15 jours avant ; sans
  suppression de leur compte, la nouvelle version s'applique à la date annoncée. **Aucun moyen
  d'informer tout le monde n'existe aujourd'hui** (pas de bandeau ni de notification groupée) :
  à construire avant la publication (une build antérieure à la 11 ne connaît pas les nouveaux
  types de notification).
- Information seule (acceptation par l'usage, article 2) ou **réacceptation explicite** (étape 3 du
  mécanisme, à la prochaine connexion) : **à trancher par l'avocat**. Dans les deux cas, seule une
  confirmation explicite est enregistrée comme acceptation.
