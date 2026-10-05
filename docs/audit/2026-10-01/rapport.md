# Rapport d'audit — Presta Konnect

Audit complet et campagne de tests de bout en bout, menés du 1er au 2 octobre 2026 sur
le site (prestakonnect.com), l'API et la base (Supabase), l'application iOS, l'application
Android et l'espace d'administration.

- Matrice des tests : [`matrice-tests.csv`](matrice-tests.csv) — 199 tests, colonnes de la
  section 30 de la mission.
- Anomalies : [`anomalies.md`](anomalies.md) — 47 fiches (constat, reproduction, cause,
  impact, correctif, retest).
- Chiffres du tableau de bord : [`tableau.json`](tableau.json), produits par
  `outils/tableau.py` à partir du registre `outils/registre.py`.
- Architecture : [`01-architecture.md`](01-architecture.md) ; fonctionnalités :
  [`02-fonctionnalites.csv`](02-fonctionnalites.csv) ; rôles et permissions :
  [`03-roles-permissions.md`](03-roles-permissions.md).

---

## 1. Synthèse

**État général.** Les fondations sont saines. Les règles d'accès de la base ont tenu
contre chaque tentative croisée entre comptes, dans les 21 scénarios d'autorisation.
Aucun secret n'est exposé, les injections échouent, et les sessions du site sont bien
protégées. L'audit a néanmoins trouvé **47 anomalies, dont aucune critique et
5 hautes**. Quatre des cinq hautes sont corrigées : deux sont **en production depuis le
5 octobre** (ANO‑011, ANO‑016), deux attendent encore la build 13 pour l'appli
(ANO‑003, ANO‑023). La cinquième, l'absence de double authentification pour l'équipe,
attend une décision.

| Tests | Nombre | | Anomalies | Nombre |
|---|---:|---|---|---:|
| Total | **199** | | Critical | **0** |
| PASS | 168 | | High | 5 (4 corrigées, 1 ouverte) |
| FAIL | 3 | | Medium | 14 (10 corrigées, 1 en partie, 3 ouvertes) |
| BLOCKED | 5 | | Low | 23 (17 corrigées, 1 en partie, 5 ouvertes) |
| PARTIAL | 16 | | Informational | 5 (3 ouvertes, 2 constats) |
| N/A | 7 | | **Corrigées** | **31**, dont 11 attendent la build 13 |

Les 3 échecs restants correspondent à des anomalies ouvertes qui demandent une décision
ou une validation juridique, pas un correctif de code immédiat :

- SES‑013 : pas de double authentification pour l'équipe (ANO‑010) ;
- SEC‑013 : pas de supervision ni d'alertes (ANO‑014) ;
- RGPD‑007 : durées de conservation annoncées mais non appliquées (ANO‑041).

**Décision** (mise à jour du 5 octobre). Les 9 migrations sont en production et le
site est déployé. **NO‑GO maintenu** tant que la build 13 n'est pas livrée : la
build 12 garde mot de passe et jetons dans son cache (section 3). **GO conditionnel**
à la livraison de la build 13 iOS et Android : les limites d'authentification de
Supabase ont été vérifiées le 5 octobre. La mise en ligne publique suppose en outre les validations
juridiques listées à la section 10.

---

## 2. Périmètre et méthode

- **Environnement de test** : base Supabase **locale** (Docker), site compilé en mode
  production et servi en local (port 3400). La compilation est refusée si un fichier
  servi nomme le projet distant. S'y ajoutent l'iPhone 17 du simulateur (iOS 27, build
  Release du code actuel) et un émulateur Android **créé pour l'audit** (« presta‑audit »,
  Android 16, accès root), raccordé à la base locale par `adb reverse`.
- **Production** : uniquement des observations passives de visiteur (en‑têtes, TLS, pages
  et images publiques, état des migrations en lecture seule). Aucune connexion, aucune
  écriture, aucune attaque. Un écart à signaler : sur l'émulateur Android personnel, une
  ancienne version de l'appli (2026‑09‑24), qui pointait vers la production, a été ouverte
  une fois par erreur. Elle a chargé l'accueil public comme le ferait un visiteur, sans
  connexion ni action ; l'audit s'est poursuivi sur un émulateur dédié.
- **Comptes** : uniquement des comptes jetables (`@audit.test`, `@m.test`), créés et
  supprimés par le banc d'audit (`apps/web/e2e/audit/preparation.ts`, `nettoyage.ts`,
  `mobile.mjs`). Aucune donnée réelle.
- **Outils** : Playwright (Chromium, WebKit, iPhone 13), axe‑core 4.13, pgTAP, psql, curl,
  `simctl`, `adb`/`uiautomator`, `aapt2`/`apksigner`, `codesign`.
- **Règle suivie** (section 34) : chaque problème a été reproduit et sa cause établie
  avant correction. Le test initial a ensuite été rejoué, puis la non‑régression
  complète (section 13).
- **Rejouer** : `supabase test db` ; `pnpm --filter web test:e2e` ;
  `pnpm --filter web test:audit` ; `python3 docs/audit/2026-10-01/outils/registre.py`.

---

## 3. Go / No‑Go

Critères de la section 37, un par un, avec leur preuve.

| Critère | Constat | Preuve | Verdict |
|---|---|---|---|
| Accès non autorisé à des données privées | Le compartiment public `fiches` se listait, et les visiteurs avaient des droits sur des tables privées. Corrigé, **en production depuis le 5 octobre**. | ANO‑006, ANO‑008 ; API‑001, API‑016, AUTHZ‑001 à 009, UPL‑008 | ✅ (migration 150000 en production) |
| Élévation de privilèges | Aucune : 53 fonctions d'administration refusées aux clients et prestataires ; rôle, vérification, statut et acompte non modifiables par l'intéressé. | AUTHZ‑010 à 015, WEB‑005 à 007 | ✅ |
| Contournement de paiement | Sans objet : aucun paiement en ligne. L'acompte déclaratif n'est pas modifiable par les parties. | PAY‑001, FRAUD‑009, AUTHZ‑015 | ✅ (à reprendre avec le paiement) |
| Accès à des comptes tiers | Le jeton d'accès restait valable après déconnexion, révocation ou blocage. L'appli iOS gardait mot de passe et jetons dans son cache HTTP. Côté serveur, corrigé et **en production depuis le 5 octobre** ; côté iOS, corrigé dans la build 13. | ANO‑011 (SES‑004, 007, 014), ANO‑023 (IOS‑008) | ⛔ jusqu'à la build 13 |
| Exposition de secrets | Aucune, ni dans le site, ni dans les applis, ni dans l'historique Git. | SEC‑004, SEC‑009, SEC‑011, IOS‑005, AND‑005, CODE‑005 | ✅ |
| Vulnérabilité critique | Aucune trouvée. | Matrice complète | ✅ |
| Réservation frauduleuse | Double réservation par requêtes simultanées, limite de demandes contournée, auto‑réservation (faux avis). Corrigé, **en production depuis le 5 octobre**. | ANO‑016 à 018 ; FRAUD‑001, 002, 006, 008 | ✅ (migration 170000 en production) |
| Fuite importante de données | Aucune côté serveur. Côté appareil, ANO‑023 (cache iOS) et ANO‑027 (images Android) sont corrigées dans la build 13. | IOS‑008, AND‑007 | ⚠️ build 13 |
| Jeton réutilisable après révocation | Même cause qu'ANO‑011, corrigée et **en production depuis le 5 octobre**. Le jeton de rafraîchissement, lui, était déjà bien révoqué. | SES‑003, SES‑005, AUTHZ‑020 | ✅ (migration 160000 en production) |
| Endpoint admin sans autorisation | Aucun : fonctions d'administration, fonctions serveur et pages d'administration contrôlées. | AUTHZ‑010, API‑014, WEB‑005 à 007 | ✅ |

**Raisons techniques du No‑Go.** Au 1er octobre, la production fonctionnait sur
l'ancien code de la base : un jeton intercepté restait utilisable après déconnexion,
deux clients pouvaient être confirmés sur le même créneau, et la liste des photos
publiques était énumérable.

Mise à jour du 5 octobre : les 9 migrations 20261007130000 à 20261007210000 sont en
production (`supabase migration list` : 74 migrations sur 74), ce qui règle ces trois
points côté serveur. L'ancien site fonctionnait sur la nouvelle base : catalogue, fiche
et photos publiques vérifiés en visiteur. Le site a ensuite été déployé le même jour :
nouvelle version en ligne, branchée sur la base de production, en‑têtes de sécurité
présents (vérifié en visiteur).

Reste bloquant : l'appli de la build 12 garde mot de passe et jetons dans son cache
HTTP (ANO‑023). Le correctif est dans la build 13.

**Ce qui n'est pas bloquant mais fortement recommandé avant l'ouverture au public** :

- double authentification de l'équipe (ANO‑010, High) ;
- CAPTCHA contre les attaques distribuées sur les mots de passe, après développement
  (ANO‑013, SCRUM‑89) ;
- supervision et alertes (ANO‑014) ;
- validations juridiques (section 10).

---

## 4. Tableau de bord

Tableau de bord avec graphiques : [`tableau-de-bord.html`](tableau-de-bord.html), publié
en page privée sur <https://claude.ai/artifact/EBFKUC76qRwi4piunSWJFg> (accessible au
propriétaire et aux personnes avec qui il la partage). Chiffres par domaine ci‑dessous ;
un test peut relever de plusieurs domaines.

| Domaine | Total | PASS | FAIL | BLOCKED | PARTIAL | N/A |
|---|---:|---:|---:|---:|---:|---:|
| Web | 30 | 28 | 0 | 2 | 0 | 0 |
| API | 61 | 56 | 0 | 0 | 2 | 3 |
| iOS | 31 | 21 | 0 | 3 | 5 | 2 |
| Android | 29 | 20 | 0 | 3 | 4 | 2 |
| Admin | 23 | 20 | 2 | 0 | 1 | 0 |
| E2E (automatisés) | 125 | 119 | 1 | 0 | 5 | 0 |
| Security | 70 | 65 | 2 | 0 | 1 | 2 |
| Performance | 10 | 8 | 0 | 1 | 1 | 0 |
| Privacy | 17 | 10 | 1 | 1 | 4 | 1 |
| Code / CI‑CD | 10 | 7 | 0 | 0 | 3 | 0 |

---

## 5. Fonctionnel (Web)

- **Testé** : 22 tests WEB et 30 tests de bout en bout historiques couvrant les parcours
  visiteur, client, prestataire et administration.
  - Erreurs : adresse ou fiche inexistante, saisies extrêmes.
  - Accès : pages privées hors session, pages réservées à un autre rôle.
  - Saisie : double clic, champs invalides, 5 000 caractères, émojis, injections.
  - Session : retour arrière après déconnexion, déconnexion dans un autre onglet,
    inactivité.
  - Réseau : API lente ou en erreur, coupure réseau, planning.
  - Affichage : défilement horizontal ; WebKit et iPhone.
- **Comment** : Playwright sur le site en mode production, base locale (`03-web.spec.ts`,
  `03-planning.spec.ts`, `e2e/*.spec.ts`).
- **Fonctionne** : tous les parcours, les refus de rôle, les saisies hostiles, la reprise
  après coupure.
- **Corrigé** :
  - ANO‑003 (High) : l'enregistrement du planning hebdomadaire se faisait en deux temps.
    Une coupure entre les deux effaçait le planning ; il passe désormais par une seule
    fonction transactionnelle.
  - ANO‑004 : pages 404 et 500 par défaut.
  - ANO‑002 : erreurs de chargement présentées comme des listes vides.
  - ANO‑034 : décalage de mise en page.
- **Non testé** : la connexion sous WebKit (WEB‑020). WebKit refuse les cookies `Secure`
  en HTTP local ; à vérifier sur un site de préproduction en HTTPS.
- **Retest** : WEB‑021 et 022 (planning), campagne complète au vert.

## 6. Sécurité

| Anomalie | Gravité | Impact | Preuve | Recommandation | Statut |
|---|---|---|---|---|---|
| ANO‑011 Jeton valable après déconnexion, révocation, blocage | High | Session volée utilisable jusqu'à 1 h, compte bloqué encore actif | SES‑004, 007, 014 | Contrôle de session à chaque requête (`verifier_session`) | Corrigée, migration 160000 |
| ANO‑016 Double réservation simultanée | High | Deux clients confirmés pour un créneau | FRAUD‑001 : 4 confirmées sur 5 | Verrou transactionnel par prestataire | Corrigée, migration 170000 |
| ANO‑023 Mot de passe et jetons dans le cache HTTP de l'appli | High | Vol de session ou de mot de passe sur un appareil extrait | IOS‑008 (`Cache.db`) | Module `sans-cache-http`, en‑tête `no-store` | Corrigée, build 13 et migration 190000 |
| ANO‑003 Planning non transactionnel | High | Perte du planning | WEB‑021 | Fonction atomique | Corrigée, migration 130000 |
| ANO‑010 Pas de double authentification pour l'équipe | High | Prise de contrôle d'un compte d'administration par mot de passe | SES‑013 | Activer la double authentification Supabase (TOTP) pour l'équipe | **Ouverte** |
| ANO‑006 Liste du compartiment public | Medium | Énumération des photos | API‑016 | Retrait de la règle de lecture publique | Corrigée, migration 150000 |
| ANO‑013 Force brute et CAPTCHA non vérifiables en local | Medium | Essais de mots de passe | SES‑099 | Limites vérifiées le 5 octobre. CAPTCHA développé le 5 octobre (SCRUM‑89) ; activation après la clé Cloudflare, le déploiement et la build 13 | **Ouverte** (activation à faire) |
| ANO‑014 Pas de supervision | Medium | Incident non détecté | SEC‑013 | Alertes sur erreurs et événements de sécurité | **Ouverte** |
| ANO‑020 Pas de plafond de dépôt | Medium | Saturation du stockage | UPL‑010 | 300 fichiers et 750 Mo par compte et par 24 h | Corrigée, migration 180000 |
| ANO‑017, 018 Limite contournée, auto‑réservation | Medium | Fraude aux avis, inondation | FRAUD‑002, 006 | Verrou, refus | Corrigées, migration 170000 |

**Vérifié et sain** :

- **En‑têtes** : CSP à nonce, HSTS, cadre interdit, `nosniff` (SEC‑001).
- **Injections** : XSS stockée sans effet sur 9 pages, ni redirection ouverte, ni
  injection SQL (SEC‑002, 003, 006).
- **Journal de l'équipe** : inaltérable, même avec la clé de service (SEC‑007).
- **Production** : TLS et en‑têtes conformes (SEC‑010, observation passive).
- **Fichiers** : tailles, types et noms contrôlés par le serveur (UPL‑001 à 010).

## 7. API

- **Endpoints testés** :
  - 22 tables privées ;
  - les fonctions publiques et les 53 fonctions d'administration (RPC) ;
  - la description OpenAPI et l'introspection GraphQL ;
  - les quatre compartiments de stockage ;
  - les deux fonctions serveur (`supprimer-compte`, `admin-actions`) ;
  - les routes `/api/session` et `/api/activite` ;
  - les actions serveur du site.
- **Jetons** : illisible, mal signé, algorithme `none`, expiré, rôle falsifié — tous
  refusés (API‑002 à 004).
- **Autorisation** :
  - aucun accès croisé possible entre clients, prestataires et équipe (AUTHZ‑001 à 021) ;
  - les anciennes failles, droits des visiteurs (ANO‑008) et liste publique (ANO‑006),
    sont corrigées.
- **Validation** :
  - 404 au lieu de 500 pour un objet introuvable (ANO‑005) ;
  - signalements en double sous concurrence (ANO‑007) ;
  - noms de fichiers trop longs (ANO‑022) ;
  - montants de devis hors bornes refusés (FRAUD‑007).
- **Partiels** :
  - API‑010 : la description de l'API reste publique (Supabase), sans donnée ;
  - API‑017 : aucune limite de débit sur les messages (ANO‑009, recommandation).
- **Performance** : P95 ≤ 5 ms en local (section 9).

## 8. Mobile

### iOS (build 12 analysée, code actuel testé au simulateur)

- **Configuration** :
  - ATS imposé, sans liens universels, permissions justifiées, aucun mode d'arrière‑plan ;
  - signature App Store, appli non débogable, aucun secret embarqué ;
  - mises à jour à distance désactivées.
- **Stockage** :
  - session dans le trousseau, classe « cet appareil seulement » ;
  - **ANO‑023** : le cache HTTP contenait le mot de passe en clair et les jetons, puis
    les réponses de l'API ;
  - **ANO‑024** : la session survivait à la désinstallation.

  Après correctifs, aucun jeton, mot de passe, e‑mail ni message dans le conteneur ;
  journaux système propres.
- **Liens profonds** : un lien de réinitialisation forgé n'a aucun effet (PKCE), et
  aucune autre route n'existe.
- **Informatif** :
  - ANO‑025 : manifeste de confidentialité sans données collectées ;
  - ANO‑026 : capture du sélecteur d'applis.
- **Non testé** :
  - notifications (pas de jeton sur simulateur) ;
  - appareil photo (absent du simulateur) ;
  - temps de démarrage (Instruments sur appareil) ;
  - batterie ;
  - VoiceOver réel.

### Android (build Release du code actuel, émulateur dédié)

- **Manifeste** :
  - seule l'activité principale est exportée ; non débogable ;
  - HTTPS seul ; autorités de certification du système seules.
- **Stockage** :
  - session chiffrée par le Keystore ; aucun cache HTTP ;
  - **ANO‑027** : photos privées et pièces d'identité restaient dans le cache d'images
    après déconnexion. Désormais vidé.
- **Corrigé** :
  - **ANO‑028** : permissions superflues (superposition, micro, biométrie) ;
  - **ANO‑029** : sauvegarde automatique ;
  - **ANO‑030** : croix sous la barre d'état ;
  - **ANO‑032** : extrait des messages sur l'écran verrouillé.
- **Fonctionne** :
  - refus définitif de l'appareil photo bien expliqué, avec accès aux réglages ;
  - liens forgés sans effet ;
  - logcat propre ;
  - 55 commandes toutes nommées ;
  - texte agrandi sans casse.
- **Non testé** : notifications, batterie, TalkBack réel, Android ≤ 12 (accès au
  stockage).

## 9. Performance

| Mesure | Résultat |
|---|---|
| Pages publiques, réseau local | LCP 28 à 108 ms, CLS 0, 262 à 366 Ko, dont 243 à 338 Ko de JS |
| Pages publiques, 4G lente | LCP ≈ 0,5 s ; `/recherche` 2,51 s (photos d'origine, ANO‑035) |
| Pages connectées et administration | LCP 72 à 320 ms ; CLS 0 après ANO‑034 et ANO‑046 |
| API (200 appels) | P50 1 à 3 ms, P95 2 à 5 ms, P99 ≤ 7 ms (base locale) |
| 50 recherches simultanées | 49 ms, 0 erreur |
| Android | Démarrage à froid 2,7 s (médiane, émulateur), 178 Mo, processeur 0 % au repos |
| iOS | Empreinte mémoire 60 Mo (pic 91 Mo) |
| Taille | IPA 14,3 Mo ; APK arm64 36,8 Mo |
| Stabilité | Aucun plantage, aucun ANR |

À prévoir : des vignettes pour les photos des listes (ANO‑035). Les nouvelles photos
partent déjà avec un an de cache. Mesures à refaire sur un téléphone d'entrée de gamme
et en conditions réelles au Sénégal.

## 10. RGPD et confidentialité

**Vérifié techniquement** :

- aucun traceur ni ressource tierce sur les pages publiques ;
- aucun cookie pour un visiteur ;
- cookies de la personne connectée annoncés et protégés (ANO‑039 corrigée) ;
- effacement complet sans historique, anonymisation avec historique (RGPD‑003, 004) ;
- export des données complet pour une demande d'accès (ANO‑040 corrigée) ;
- aucune géolocalisation, aucune donnée bancaire.

**Écarts** :

- **ANO‑041** : les durées de conservation annoncées ne sont appliquées par aucune purge.
  Les pièces d'identité, notamment, sont gardées sans limite.
- **ANO‑042** : l'adresse e‑mail n'est pas modifiable par la personne.
- **ANO‑032** : extraits de messages relayés par Expo, Apple et Google. C'est déclaré
  dans la politique.

**Points nécessitant une validation juridique** (aucune conformité n'est affirmée ici) :

1. Formalités auprès de la CDP (déclaration ou autorisation, loi n° 2008‑12) : les
   références sont encore entre crochets dans la politique.
2. Transferts hors du Sénégal (Allemagne pour Supabase et Vercel, États‑Unis pour Expo,
   Apple et Google) : base légale et garanties.
3. Durées de conservation entre crochets (6 mois, 12 mois, 3 ans, 10 ans).
4. Délégué à la protection des données (« non désigné à ce jour »).
5. Collecte de la photo tenant la pièce d'identité.
6. Périmètre de l'export : motifs de modération, textes d'autrui.
7. Mentions légales incomplètes (adresse, NINEA, RCCM, téléphone).
8. Âge minimum et mineurs.

## 11. Accessibilité

- **Site** : 0 violation axe‑core (WCAG 2.1 AA) sur 32 pages publiques, client,
  prestataire et administration, après correctifs.
  - Contrastes (ANO‑036, ANO‑046).
  - ARIA invalide (ANO‑037).
  - Erreurs de formulaire non annoncées (ANO‑038).
- **Clavier** : tout s'atteint, focus toujours visible, affichage à 320 px sans
  défilement horizontal, structure correcte.
- **Applis** : commandes toutes nommées, texte agrandi pris en charge, contrastes
  relevés.
- **Reste** : un essai humain avec VoiceOver, TalkBack et NVDA (A11Y‑012).

## 12. Qualité du code

- **Types stricts** : 0 erreur ; 2 imports inutiles retirés.
- **Revue ciblée** : ni HTML injecté ni `eval`, toutes les fonctions `SECURITY DEFINER`
  avec `search_path`, pas de SQL dynamique, aucun TODO.
- **Dépendances** : `uuid` et `node-forge` signalées, mais uniquement dans les outils de
  build Expo, absents des produits livrés (ANO‑015).
- **Erreurs** : elles ne révèlent ni SQL, ni trace, ni chemin, ni secret (ERR‑001).
- **Tests** : 134 pgTAP, 30 de bout en bout historiques, environ 120 tests d'audit
  automatisés.
- **Manques** (ANO‑044) : pas de lint (ESLint), pas de tests unitaires JS.

## 13. CI/CD et non‑régression

- **ANO‑043** : rien n'empêchait de déployer sans contrôle.
  `scripts/controles.sh` est maintenant appelé par le déploiement du site et par les
  builds iOS et Android. Il exige :
  - les migrations en production ;
  - les traductions complètes ;
  - les types sans erreur ;
  - les tests de la base au vert.

  Il a bloqué, à juste titre, tant que 9 migrations n'étaient pas poussées. Il passe
  depuis le 5 octobre.
- **ANO‑047** (5 octobre) : lancée depuis un terminal, la barrière s'arrêtait sur une
  erreur de lecture. La CLI Supabase ne répond en JSON que lorsqu'elle se croit pilotée
  par un agent, et le script n'avait été essayé que dans ce cas. Corrigée
  (`--output-format json`), puis rejouée hors agent : elle passe, et bloque bien sur
  une migration factice.
- **Intégration continue** : proposée dans `ci-propose.yml`, non activée car elle
  consomme des minutes GitHub.
- **ANO‑045** : ni préproduction, ni sauvegarde systématique avant migration.
- **Non‑régression (phase 17)** :
  - pgTAP 134/134 ;
  - bout en bout 30/30 ;
  - campagne d'audit 116 réussis, 2 ignorés à dessein ;
  - applis rejouées après correctifs.

## 14. Actions, dans l'ordre

1. **Pousser les migrations** : fait le 5 octobre (74 migrations sur 74 en production).
   `./scripts/controles.sh` passe, après correction d'ANO‑047.
2. **Déployer le site** : fait le 5 octobre (`./scripts/deployer-site.sh`, contrôles au
   vert).
3. **Build 13 iOS et Android** (version 1.0.0). Elle embarque les correctifs ANO‑001,
   023, 024, 027 à 030, 032, 035 et 036.
4. **Tableau de bord Supabase** : limites d'authentification vérifiées le 5 octobre
   (valeurs par défaut, à garder). Reste à décider de la double authentification de
   l'équipe (ANO‑010). CAPTCHA (SCRUM‑89) : développé le 5 octobre ; l'activer dans
   Supabase **seulement après** la clé Cloudflare, le déploiement du site et la
   build 13, sinon toutes les inscriptions, connexions et réinitialisations seraient
   refusées.
5. **Expo** : créer le jeton d'accès, le ranger dans Vault (`expo_access_token`), puis
   activer « Enhanced Security for Push Notifications » (ANO‑031).
6. **Supervision et alertes** (ANO‑014).
7. **Juridique** : valider les points de la section 10, puis développer les purges
   (ANO‑041).
8. **Activer l'intégration continue**, après relecture de `ci-propose.yml`.
9. **Essais humains** sur appareils réels :
   - notifications (autorisation, refus, toucher) ;
   - appareil photo ;
   - batterie ;
   - VoiceOver et TalkBack ;
   - Android 12 ou antérieur ;
   - connexion WebKit en HTTPS.

## 15. Ce qui n'a pas pu être testé, et pourquoi

| Test | Raison |
|---|---|
| WEB‑020 Connexion WebKit | Cookies `Secure` refusés en HTTP local. À faire sur une préproduction en HTTPS. |
| SES‑099 Force brute (partiel) | Aucune limite de débit dans GoTrue en local. En production, le réglage a été vu dans le tableau de bord le 5 octobre (30 par 5 min et par IP), mais pas éprouvé : on n'attaque pas la production. |
| PERM‑003 Notifications | Aucun jeton sur simulateur ni émulateur. |
| PERF‑009 Batterie | Mesure impossible hors appareil réel. |
| A11Y‑012 Lecteurs d'écran | Demande un essai humain. |
| RGPD‑012 Juridique | Demande un juriste. |
