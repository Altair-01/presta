# Version 0.5 — publication

## État

| | Version | Où |
|---|---|---|
| **Applicable à sa publication** | **0.5 — 5 novembre 2026** | `docs/legal/01`, `02`, `03` et `06` (détail des cookies, page `/cookies`), compilés dans `apps/web/src/contenu/juridique.ts` ; `VERSION_CONDITIONS = '0.5'` (`@presta/schemas`) |
| Précédente | 0.4 — 27 octobre 2026 | historique Git ; enregistrée pour les comptes inscrits avant la publication |

Date retenue par l'éditrice : **5 novembre 2026**. CGU, article 2 : les comptes existants sont
informés 15 jours avant ; la 0.5 s'applique à eux le **20 novembre 2026** (proposé, à confirmer
par l'avocat). **Rien ne leur est demandé** (décision de l'éditrice).

Le paiement de l'acompte n'est **pas** dans la 0.5 : projet distinct, `projets/paiement-acompte.md`.

## Ce qui reste avant et après la mise en ligne

1. Validation de la version par l'éditrice ; avis de l'avocat sur les questions encadrées dans
   chaque texte (`00-note-au-client.md`, section 3).
2. Champs entre crochets : téléphone de l'éditrice ; durée de conservation des mesures chez
   Vercel ; entités des sous-traitants confirmées avec les contrats acceptés.
3. Revue technique indépendante de la PR, fusion, puis `./scripts/deployer-site.sh` (site).
4. **Information des comptes existants** dans les Services (aucun moyen groupé n'existe encore).
5. Nouvelle build des applications : elles embarquent `VERSION_CONDITIONS` ; une build déjà
   installée continue d'enregistrer 0.4 à l'inscription (section « Transition »).
6. Inventaire des cookies revérifié avec la clé Turnstile de production.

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
3. **La personne confirme** : à l'inscription (création du compte) ; le client
   renvoie le numéro et l'empreinte **présentés**.
4. **Le serveur vérifie et consigne** : il n'enregistre l'acceptation que si la version présentée
   est la version publiée ; sinon, refus avec un motif (`conditions_perimees`), et le client
   recharge les textes et redemande. Chaque acceptation va dans un historique en insertion seule
   (personne, version, empreinte, date, canal : site ou build, mode : inscription ou
   réacceptation). `profils.conditions_version` reste la dernière version acceptée, pour les
   builds existantes ; l'historique existant (inscriptions déjà faites) est gardé tel quel.
5. **Anciennes builds** (qui envoient une version figée, sans empreinte) : leur acceptation est
   consignée **comme déclarée par la build**, marquée « présentation non vérifiée », sans jamais
   être réécrite en version publiée. Aucune confirmation ne leur est redemandée (décision de
   l'éditrice, 05/11/2026).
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
- **Décision de l'éditrice (05/11/2026) : rien n'est demandé aux utilisateurs existants**, ni
  pour la correction factuelle de la 0.4 (hébergeur), ni pour la 0.5. La nouvelle version
  s'applique selon l'article 2 des CGU, après l'information de 15 jours ; seule une confirmation
  explicite (inscription) est enregistrée comme acceptation.
