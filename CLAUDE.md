# Presta Konnect — contexte projet pour Claude Code

Nom du projet : **Presta Konnect**. Fondatrice : Khady Drame.
(Le dossier de présentation du projet, côté métier, fait référence pour le
périmètre fonctionnel ; ce fichier fait référence pour les choix techniques.)

## En une phrase
Place de marché qui connecte les Sénégalais aux prestataires vérifiés de leur
région — événementiel, beauté, mode, maison et dépannage, services à domicile,
auto, cours et services pros : catalogue, disponibilité réelle, réservation,
acompte sécurisé, avis.

## Priorité absolue en ce moment
**L'application mobile.** Objectif : une application mobile fonctionnelle
**fin octobre 2026** (bêta interne — TestFlight / piste interne Android). La
soumission publique sur les stores peut suivre de quelques jours à cause des
délais de revue (hors de notre contrôle, surtout côté Apple).

**La plateforme web existe** (`apps/web`, Next.js) et suit l'application :
toute fonctionnalité ajoutée d'un côté a sa contrepartie de l'autre. Le
partagé vit dans `packages/` : types, schémas, jetons de design, traductions.

Le dossier métier évoque un MVP en no-code (Bubble) : **cette option est
abandonnée**, on construit directement le sur-mesure.

## Architecture
Monorepo pnpm + Turborepo.

```
presta/
  apps/
    mobile/        ← PRIORITÉ — Expo (React Native + TypeScript)
    web/            ← après la bêta mobile, pas avant
  packages/
    api-client/     ← client API partagé (fetch + types, utilisé par mobile puis web)
    schemas/        ← schémas de validation Zod, partagés front/back
    design-tokens/  ← couleurs, typographie, espacements
    types/          ← types TypeScript partagés (Prestataire, Reservation, etc.)
  supabase/
    migrations/     ← schéma SQL + policies Row Level Security
    functions/      ← Edge Functions (webhooks Wave/Orange Money, logique serveur sensible)
```

## Environnement de dev
- **Node 24 LTS** via nvm (`.nvmrc`), pnpm 10 via corepack (`packageManager`).
  `nodeLinker: hoisted` est dans `pnpm-workspace.yaml` (Metro exige un
  `node_modules` à plat).
- **Expo SDK 57** : les versions des modules natifs suivent le SDK, on les met à
  jour avec `npx expo install --check`, jamais à la main au-delà.
- **Supabase CLI** (brew) + Docker pour la base locale. `pnpm --filter @presta/types gen`
  régénère les types après une migration (et les passe à `prettier --no-semi` :
  la CLI 2.119 ne les met plus en forme, et le diff réécrirait les 4 000 lignes).
  Ne jamais lancer `supabase config push`.
- **Lint et tests unitaires** (08/10/2026, ANO-044) : `pnpm lint` (oxlint, `.oxlintrc.json` :
  TypeScript, hooks React, accessibilité, Next ; aucune erreur tolérée) et `pnpm test` (Vitest,
  `*.test.ts` des paquets et de `apps/web/src`, fonctions pures). Tous deux dans
  `scripts/controles.sh`. Pas d'ESLint : le dépôt compile avec TypeScript 7, sans l'API JavaScript
  que demande typescript-eslint ; oxlint n'en a pas besoin.
- **Campagne d'audit** : `pnpm --filter web test:audit` construit le site en mode
  production **sur la base locale** (port 3400) — `.env.local` visant la
  production, les variables sont imposées et la build est refusée si un fichier
  servi nomme le projet distant —, crée des comptes jetables pour chaque rôle et
  croise leurs données. Registre des tests et anomalies :
  `docs/audit/2026-10-01/outils/registre.py`. Pour l'appli mobile à la main
  (simulateur, émulateur) : `node e2e/audit/mobile.mjs preparer|nettoyer`
  (comptes jetables locaux, identifiants dans `e2e/audit/.mobile.json`).
- Lancer l'app : `cd apps/mobile && npx expo start --clear --port 8081`, puis
  `exp://127.0.0.1:8081` dans le simulateur. `apps/mobile/.env` pointe vers le
  projet distant ; les comptes `@demo.sn` n'existent qu'en local.

## Stack technique (déjà tranchée — ne pas rouvrir le débat sans raison forte)
- **Mobile** : Expo (React Native) + TypeScript, React Navigation, `expo-secure-store` pour tout token sensible.
- **Backend** : Supabase (Postgres managé + Auth + Storage + Edge Functions). Row Level Security activée sur **chaque** table dès sa création, pas ajoutée après coup.
- **Validation** : Zod partout où une donnée entre dans le système (formulaires mobile, Edge Functions) — jamais de confiance aveugle dans une entrée client.
- **Paiement** : Wave / Orange Money via webhook. Vérification de signature obligatoire, clé d'idempotence sur chaque transaction, montant toujours recalculé côté serveur (jamais lu depuis le client).
- **Secrets** : `apps/mobile/.env` (non versionné, modèle dans `.env.example`) lu par `app.config.ts` + secrets Supabase. Rien de sensible dans le dépôt.

## Design — charte « Orange » (12/10/2026)
Référence : handoff « 2a Orange » (Claude Design, `docs/design/` et le zip fourni) : nouvelle
identité (logo « P » orange) et écrans Accueil, Résultats, Fiche. Les valeurs exactes sont dans
`packages/design-tokens` (palette `orange`, échelle Inter) ; un écran ne référence jamais une
teinte en dur, il passe par `useTheme()` et ses rôles sémantiques. Palettes sombre et « Émeraude »
gardées dans les tokens, branchées sur aucun écran de l'appli (le site reste en Émeraude pour
l'instant).

- **Clair uniquement** (`userInterfaceStyle: "light"`), fond crème `#FFFAF5` (jamais de blanc pur
  en fond d'écran), cartes blanches, texte brun `#35150F`.
- **Inter partout** (`@expo-google-fonts/inter`, 400 à 800, chargée dans `App.tsx`) : la graisse
  est dans la famille (`polices`, `theme/index.ts`), Typo la choisit, et `typeScale` du thème la
  porte pour les champs de saisie.
- **Dégradé orange** (`#FF9F43 → #FF6B3D`, rôle `degrade`) réservé au logo et à l'action
  principale (bouton primaire, `FondDegrade`) ; **libellé brun** `#35150F` 19/700 sur le dégradé
  (en blanc : 2,1:1). Orange accentué `#E5532A` pour l'onglet actif et le mot accentué d'un titre ;
  liens `#C4431F`. **Jaune soleil** `#FFCA57` (rôle `laiton`) : ce qui atteste (badge vérifié).
  **Vert** seulement pour « libre ».
- **SVG** (`react-native-svg`) : logo (`Logo`, géométrie de `assets/brand/logo-symbole.svg`),
  dégradés et halo (`Degrade.tsx`). Icônes d'appli tirées de `assets/brand/` par
  `generer-icones.py` (iOS clair et sombre sans canal alpha, Android adaptatif sur `#FFFAF5`).
- **Illustrations** (hero, familles, états vides, introduction) : prévues par
  `ILLUSTRATIONS.md` du handoff, non livrées ; une icône en tient lieu (`lib/illustrations.ts`,
  par `categories.slug`, repli générique).
- **Deux couches** : tab bar flottante en verre blanc (70, rayon 28, à 14 des bords), sur la seule
  couche racine ; le contenu passe dessous. Fiche : photo bord à bord, panneau qui remonte de 22,
  barre basse flottante (tarif + Réserver).
- **Accessibilité** : cible tactile de 44 × 44 minimum, aucun état signalé par la seule couleur
  (forme + mot + couleur : rond « Libre », carré « Complet »), chiffres tabulaires pour montants et
  dates, rien sous Caption 2 (11 pt). Texte tertiaire assombri à `#7D6A61` (4,6:1 ; le handoff
  donnait `#8A7A72`, 4,2:1).

## Règles métier
- **Délai de réponse de 48 h** : passé ce délai, une demande sans réponse est
  signalée au client et aux admins (notification). Elle n'est ni annulée ni
  relancée automatiquement ; l'équipe décide de la suite.
  **Statut `expiree`** (28/10/2026, D2) prêt mais **inactif** : la tâche `expirer-demandes` ne fait
  rien tant que `reservation.expiration_active` vaut 0 — ne le passer à 1 que lorsqu'aucune build
  ≤ 27 n'est plus utilisée (statut inconnu pour elles). Série : la tête est la première date encore
  en attente (`tete_de_serie()`, `teteDeSerie()`). Les écrans lisent la colonne calculée
  `tete_de_serie` (toute la série, pas la page chargée) ; le serveur refuse de confirmer ou refuser
  une autre date (hint `pas_tete_de_serie`), sauf la propagation (`presta.propagation`). Une seule règle
  « dépassée », `demande_depassee(r)` (hors calendrier : dernier jour, `date_fin` comprise), pour la
  confirmation, l'expiration, « Mon activité » et les relances. L'échéance de 48 h est celle de la
  demande : elle ne repart pas quand une date expire ; le prestataire est prévenu que la série continue
  (revue du 28/10/2026, PK-18 à PK-20).
  Le prestataire est relancé (27/10/2026, tâche `relancer-prestataires`) : à 12 h de
  l'échéance, puis à l'échéance, en notification `nouvelle_demande`. Une demande dont
  le créneau a commencé ne se confirme plus (`demandeDepassee()`) : les écrans
  retirent « Confirmer », et le refus du serveur dit pourquoi (`detail` :
  `date_passee`, `ferme`, `pris`, sous le `hint` `creneau_indisponible`).
- **Messagerie** : au plus `messagerie.messages_par_minute` (30) messages écrits par une
  personne en une minute (déclencheur `messages_debit`, hint `trop_vite`, ANO-009 ; verrou par
  auteur depuis le 27/10/2026 : 40 envois simultanés, 30 passent). Une pièce jointe ne se dépose
  plus dans le dossier d'une conversation bloquée (`depot_message_permis`).
  **Coordonnées masquées** (09/10/2026, contre le contournement) : tant qu'aucune
  réservation n'est confirmée dans la conversation, le serveur remplace numéros
  (sénégalais ou avec indicatif), e-mails, liens WhatsApp / Telegram / réseaux sociaux
  et `@pseudos` par « [coordonnées masquées] » — messages, message de la demande, message
  d'un devis (`sans_coordonnees`, déclencheurs `*_coordonnees`). Le texte d'origine
  n'est pas gardé ; chaque masquage est noté sans texte (`coordonnees_masquees`) et la
  Modération liste les personnes qui tentent le plus (`admin_coordonnees_masquees`).
  La règle tient dans `coordonnees_autorisees()` : au lot B, la passer à « acompte
  payé ». Le fil l'annonce au-dessus de la saisie (site et appli). Tests :
  `supabase/tests/24_coordonnees.test.sql`.
  Un fil par réservation (le fil *est* la réservation). Aucune
  conversation sans créneau : c'est la demande qui ouvre le fil, et son premier
  message (type `demande`, écrit par le trigger) récapitule créneau, lieu,
  nombre de personnes et message du client. Le fil passe en lecture seule quand
  la réservation est refusée, annulée ou terminée.
- **Créneaux** : journée entière, horaire (date + heure de début + durée, sans
  passer minuit) ou période sur plusieurs jours. Vérifiés côté serveur
  (`reservations_verifier_creneau`) à la demande et à la confirmation.
- **Réponse du prestataire** : il confirme ou refuse depuis l'onglet
  Réservations (demandes reçues en tête) ou depuis la conversation. Confirmer
  revérifie le créneau côté serveur : un créneau ne peut être confirmé qu'une
  fois, et le refus ferme le fil.
- **Réservation directe** (prestation à mécanique `instantanee`, hors urgence) :
  confirmée d'office à l'envoi si le créneau est libre
  (`reservations_confirmer_directe`) ; les conditions d'utilisation le disent.
- **Annulation par le client** : il retire une demande **en attente** (« Annuler
  ma demande », liste des réservations et carte de demande du fil) ; le
  prestataire est prévenu, une série s'annule avec sa première date. Une
  réservation confirmée ne s'annule pas depuis les applications : elle se
  discute dans la conversation, ou passe en litige.
- **Prochaines dates** : la fiche montre les quatorze jours à venir (libre,
  complet, fermé — en mot autant qu'en couleur) ; un jour libre ouvre la demande
  sur cette date (paramètre `date`, application et site).
- **Disponibilités** : planning hebdomadaire (`disponibilites_hebdo`) plus
  exceptions datées (`disponibilites`), qui priment. Sans aucun horaire
  hebdomadaire, le prestataire est réputé ouvert tous les jours, mais **dans la plage par
  défaut** (07/11/2026, `plage_par_defaut()`, paramètres `disponibilites.ouverture_defaut` et
  `disponibilites.fermeture_defaut`, 480 et 1 200 minutes : 08:00–20:00, réglables par le Super
  Admin) — de même pour une exception « ouvert » sans heures. Avant, la journée allait de 00:00 à
  24:00 (un rendez-vous de couture à 22 h). Seules les réservations confirmées occupent un créneau.
  **Livraison** (`forme = 'delai'`, hors urgence) : la date tombe un jour d'ouverture
  (`jour_ouvert()`, contrôlé à l'envoi par `reservations_verifier_creneau`, detail `ferme`) ; un
  jour complet reste choisissable, une livraison n'occupant pas de créneau. Les horaires sont une
  étape « À faire » de la préparation de l'activité (appli et site), plus seulement conseillée.
  Un jour « libre » sans horaires publiés (ni semaine type, ni exception ce jour-là)
  s'affiche **« À confirmer »**, jamais « Libre » ni « Disponible » (27/10/2026,
  `horaires_publies` rendu par `calendrier_prestataire` et `rechercher_prestataires`,
  `etatAffiche()` de `@presta/schemas`) ; la recherche classe les horaires publiés
  devant. Le jour reste choisissable.
- **Fin de prestation et clôture** (depuis le 06/10/2026, section « Clôture d'une
  réservation » plus bas) : le prestataire déclare la prestation terminée, dès le
  jour de la prestation ; le client la confirme, ou signale un problème (litige),
  sous 72 h (`cloture.delai_validation_heures`) ; sans réponse, elle est confirmée
  tacitement. Sans déclaration, le serveur la constate trois jours après le
  créneau. La confirmation passe le statut à `terminee` (l'avis s'ouvre) et
  clôture la réservation s'il n'y a pas de litige en cours.
- **Avis** : un seul par réservation, uniquement par le client, uniquement
  après une prestation terminée (contrôlé en base). Publics, avec le prénom et
  les initiales de l'auteur (vue `avis_publics`) — jamais le nom complet ni
  l'e-mail. Ils alimentent la note moyenne, le tri et les filtres.
- **Remboursement après annulation** : le délai dépend de l'agrégateur de
  paiement (Wave ou Orange Money). Ne jamais afficher un délai codé en dur.
- **Taux d'acompte** : 40 % (décision de l'éditrice, 05/11/2026) ; le paiement ira à l'agrégateur,
  jamais à la plateforme. Fonctionnalité future : `docs/legal/projets/paiement-acompte.md` (conditions
  d'activation) ; aucun texte publié ne le présente comme disponible.

## Notifications push
Les notifications partent de la base : un trigger sur `notifications` appelle
l'API push d'Expo (pg_net) pour tous les appareils du destinataire, table
`appareils` (RLS propriétaire). Une tâche horaire purge les jetons qu'Expo
signale comme morts (`DeviceNotRegistered`). Chaque appareil est lié à la session qui
l'a enregistré (`appareils.session_id`, posé par le serveur, 07/10/2026, ANO-033) : une
session fermée ou expirée ne reçoit plus rien (`appareil_actif`), et l'appli finit au
retour du réseau une déconnexion faite hors ligne (`finirDeconnexionEnAttente`).

**Limite connue** : le jeton exige le `projectId` EAS (dans `app.json` depuis le
30/09/2026), et Expo Go ne reçoit plus de push distant depuis le SDK 53 : la
vérification demande une vraie build (la 10, première avec le `projectId`). Sans
jeton (simulateur, autorisation refusée, build Android sans Firebase),
l'enregistrement est ignoré silencieusement — l'application fonctionne, les
notifications restent consultables dans l'écran Notifications. Le chemin serveur,
lui, est vérifié.

**Préférences** (`preferences_notifications`, une ligne par personne, sans ligne :
tout est reçu) : quatre catégories — messages, demandes (prestataires),
réservations (confirmation, refus, annulation, sans réponse, fin), litiges. Le
serveur s'y tient à l'envoi (`push_souhaite()` dans `envoyer_push` et
`pousser_message`) ; la notification reste écrite dans `notifications` et
visible dans l'écran. Réglage : Réglages → Notifications dans l'application
(`ReglagesNotificationsScreen`, avec l'état de l'autorisation du téléphone), et
« Ce que je reçois sur mon téléphone » en tête de /notifications sur le site.

**Lecture** (depuis le 06/10/2026) : une notification est lue quand on la touche
(application) ou qu'on la clique (site) — `lue_le` de celle-là seule ; les autres
gardent leur pastille, et la cloche de l'accueil compte celles qui restent.
« Tout marquer comme lu » solde le reste. Ouvrir l'écran ne lit plus rien : tout
y passait en lu, et la pastille des autres disparaissait au retour d'une
notification touchée (`e2e/redirections.spec.ts`). Les types `reservation_annulee`
et `litige` existent côté serveur : l'écran de l'application a une couleur de
repli pour tout type inconnu (un type nouveau ne doit jamais le faire tomber).

**Le client nommé** : partout son nom, sinon « Client #XXXX » (début de son
identifiant) — `nom_client()` côté serveur (notification de demande,
d'annulation, titre du push d'un message), `nomClient()` dans les applications
(conversations, réservations, devis). Avant, un client sans nom apparaissait
comme « Un client ».

**Rappel la veille et e-mails** (`20261007110000_rappels_et_emails.sql`) :
- tâche `rappels-veille`, toutes les heures de 8 h à 20 h (Dakar = UTC) :
  chaque réservation confirmée du lendemain (hors urgence) donne une
  notification `rappel` au client et au prestataire (push selon « Réservations »)
  et un e-mail ; `reservations.rappel_envoye_le` empêche le doublon ;
- e-mails (`emails_reservation`, déclencheur) : nouvelle demande ou réservation
  au prestataire, réservation confirmée au client (la réservation directe passe
  par la même confirmation). La première date d'une série parle pour la série ;
- envoi par la base (`envoyer_email`) : pg_net → API Resend, clé dans **Vault**
  sous le nom `resend_api_key`, posée par l'entreprise dans l'éditeur SQL
  (`select vault.create_secret('<clé>', 'resend_api_key');`), jamais dans le
  dépôt ni dans une migration. Sans clé, rien ne part (base locale comprise) ;
- jamais d'e-mail vers les adresses de démonstration ou de test
  (`email_envoyable`) ; tout texte est échappé (`html_echappe`) ; chaque e-mail
  est dans la langue de son destinataire ; journal `envois_email` sans adresse
  ni contenu ;
- tests : `supabase/tests/07_rappels_emails.test.sql` (lit la file de pg_net
  dans une transaction annulée : rien ne part).
**Attention** : une build de l'application antérieure à la 11 tombe sur un type
de notification qu'elle ne connaît pas (`reservation_annulee`, `litige`,
`rappel`) — distribuer la 11 avant de pousser cette migration en ligne.

**Projet Expo** (30/09/2026) : organisation `presta-konnect` (au nom de
l'entreprise), projet `presta-konnect`, relié dans `app.json` (`owner`, `slug`,
`extra.eas.projectId`). EAS refuse le lien si `owner` ou `slug` diffèrent du
projet en ligne.

**Clés push chez Expo** : les assistants du site expo.dev (« New bundle
identifier », « New application identifier ») exigent le certificat de
distribution, le profil et la clé de signature Android, faits pour compiler
chez Expo. On ne les confie pas : on signe nous-mêmes. Les clés push passent
donc par `npx eas credentials`, lancé par l'entreprise :
- iOS : profil `production` → *Push Notifications* → *Set up your project to
  use Push Notifications*, clé `.p8` créée dans Apple Developer (Team
  `8752P326JS`), sans connexion Apple ;
- Android : profil `production` → *Google Service Account* → *Manage your
  Google Service Account Key for Push Notifications (FCM V1)* → *Upload a new
  service account key* (compte de service généré dans Firebase, projet
  `presta-konnect`). Firebase ne sert qu'à ça.
Clé FCM V1 (compte de service `firebase-adminsdk`) déposée le 30/09/2026.
**Clé APNs `2VY6KD44AV`**, créée par Khady le 01/10/2026 (le compte Apple
Developer, Team `8752P326JS`, est tenu par elle), rangée dans
`~/Developer/presta-cles/apple/`. Validée auprès d'Apple le jour même : un
jeton signé avec elle, adressé à un appareil fictif, reçoit `BadDeviceToken`
(clé acceptée) et non `InvalidProviderToken`. Déposée chez Expo le 01/10/2026
(`eas credentials`, Developer Portal ID `2VY6KD44AV`, assignée à
`sn.presta.app`) ; l'ancienne clé déposée par erreur a été retirée. Le bon
fonctionnement complet se vérifie au premier envoi réel (build 10) : simulateur
et émulateur n'ont pas de jeton (`Device.isDevice`).
**Écueil** : la clé App Store Connect (envoi TestFlight, `APPLE_KEY_ID` dans
`presta-cles/apple.env`, fichier dans `~/.appstoreconnect/private_keys/`) et la
clé APNs se téléchargent toutes deux sous le nom `AuthKey_<ID>.p8`. L'e-mail
du 25/09/2026 qui transmettait la clé App Store Connect portait aussi un autre
identifiant (`XS3W5CY9M2`), pris le 30/09 pour une clé APNs : la clé App Store
Connect a ainsi été déposée trois fois chez Expo comme clé push. Le Key ID est
celui du nom de fichier, rien d'autre. `XS3W5CY9M2` est en fait une première
clé App Store Connect (Gestionnaire d'apps) créée le 25/09, dont on n'a pas le
fichier et que nos scripts n'utilisent pas. Les clés APNs ne se créent pas dans
App Store Connect (Intégrations) mais sur developer.apple.com → Certificates,
Identifiers & Profiles → Keys.
`google-services.json` (appli Android `sn.presta.app` dans Firebase) reste hors
du dépôt, `~/Developer/presta-cles/android/google-services.json`, que
`build-android.sh` passe à Expo (`GOOGLE_SERVICES_JSON`, lu par
`app.config.ts`) ; absent, la build part sans push Android. Sans `projectId`,
l'écran de réglage affiche « Pas encore actives dans cette version ».

## Site web
`apps/web/` : Next.js, publié sur Vercel à l'adresse `prestakonnect.com` (domaine
réservé chez IONOS ; `www` redirige vers la racine). L'ancienne adresse
`presta-konnect.vercel.app` renvoie en 308 vers le domaine, chemin et paramètres
compris (`proxy.ts`, `ANCIENNE_ADRESSE`) ; les fichiers statiques (`confirme.html`)
restent servis sur les deux. Les fonctions serveur tournent à **Francfort**
(`vercel.json`, `regions: ["fra1"]`), à côté de la base (Supabase, AWS
`eu-central-1`) : moins de latence, et les données restent dans l'Union
européenne, comme l'annonce la politique de confidentialité. La zone DNS est chez IONOS : deux A vers Vercel et un CNAME `www` ;
les enregistrements « Mail » d'IONOS (MX, SPF, DKIM, DMARC) font vivre
`contact@prestakonnect.com` et ne se touchent pas.
**Tailwind CSS v4** (08/10/2026), pour les composants de 21st.dev / shadcn : entrée
`app/tailwind.css` (importée par le layout), sans « preflight » (la remise à zéro casserait les
listes, boutons et titres du site) ; `globals.css` y est chargé dans la couche `presta`, sous les
utilitaires, pour qu'une classe Tailwind l'emporte. Les couleurs shadcn (`primary`, `muted`,
`border`, `ring`…) pointent vers nos jetons ; `cn()` dans `lib/utils.ts` ; `components.json`
pour `npx shadcn add <lien 21st.dev>`. Un composant importé : textes par `t()`, accessibilité et
politique de sécurité à vérifier, dépendances (Motion, Radix) seulement si l'effet le vaut.

**Thème du site : charte « Orange »** (13/10/2026, comme l'application ; « Émeraude » du 07/10
au 12/10) — fond crème `#FFFAF5` avec un halo orange diffus, cartes blanches, texte brun
`#35150F`, police Inter (`next/font/google`, servie par le site, variable `--font-inter`).
L'action principale (`.bouton.plein`) porte le dégradé orange (`--degrade`) avec un libellé
**brun** (`--sur-rose`) ; `--rose` (`#FF6B3D`) ne sert jamais de couleur de texte. Titres
accentués et contours de focus en `--accent` (`#E5532A`), liens en `--lien` (`#C4431F`), jaune
soleil `--laiton` pour ce qui atteste (badge vérifié, texte brun dessus), tarifs en
`--laiton-clair` (`#8A5410`). Les jetons de `globals.css` gardent leurs noms du thème sombre
(`--nuit` = fond, `--creme` = texte, `--rose` = action). Logo : `components/Signe.tsx` (SVG,
géométrie de `apps/mobile/assets/brand/logo-symbole.svg`) ; favicons, icônes et
`app/manifest.ts` tirés du même handoff. Aucun libellé tronqué (pas de `.coupe` sur un nom ou
un métier). En-tête en verre clair (flou, repli opaque) ; barre de recherche en segments
Quoi / Où / Quand (`.barre-recherche`, accueil et /recherche).
Tout le site est la plateforme, accueil compris (`app/(site)/page.tsx`) : un seul
en-tête (recherche et connexion d'abord), un seul pied de page (plan du site,
choix de langue, mentions). Plan : accueil, `/recherche`, `/categories`
(métiers), fiches, `/devenir-prestataire`, `/aide`, connexion, espaces client,
prestataire et équipe. L'accueil lit dans la base ce qu'il affiche (familles,
métiers actifs, délai de réponse réglé) : pas de chiffre écrit en dur.
Aucune clé privilégiée côté serveur : les règles d'accès (RLS) s'appliquent
comme dans l'application.

Langues : le français sert de clé, `packages/i18n/src/en.ts` répond en anglais,
partagé avec l'application. **Côté navigateur, importer `@presta/i18n/src/noyau`**, jamais
`@presta/i18n` (17/10/2026, PERF-01) : l'entrée complète embarque le dictionnaire anglais (170 Ko).
Le layout racine le transmet à `FournisseurLangue` (prop `dictionnaire`) pour une page en anglais
seulement. Le client Supabase complet (`lib/supabase/client.ts`, temps réel compris) ne se charge
pas dans les mises en page communes : elles passent par `lib/supabase/session.ts` et un import
dynamique. Accueil : 197 Ko de JavaScript compressé (307 avant). `pnpm --filter @presta/i18n verifier` liste les
textes sans traduction ; il doit rester à zéro. Il signale aussi un paramètre de
l'admin sans libellé dans `admin/parametres/page.tsx` (la base n'en garde qu'un,
en français). Sur le web, la langue suit le
navigateur (`Accept-Language`) ; le choix manuel, en bas de page, vit dans un
cookie `langue`. Pas de bouton de langue dans l'en-tête. **Pages publiques en
deux adresses** (08/10/2026, référencement) : accueil, `/services…`, régions,
fiches et `/aide` ont leur version anglaise sous `/en/…`, et leur langue suit
l'adresse, jamais le cookie (`lib/seo.ts`, en-tête `x-langue-url` posé par le
proxy). Un visiteur qui a choisi l'anglais, ou dont le navigateur le demande sans
choix fait, passe de la version française à `/en` (307) — jamais un moteur de
recherche ; arriver sur une page `/en` sans choix retient l'anglais. Changer de
langue sur ces pages recharge l'autre adresse (une navigation interne garderait
l'en-tête dans l'ancienne langue). Dans l'application : le trousseau, et changer
de langue relance l'app.

Textes venus des données, pas du code :
- **Modèles de métier** (questions, aides, choix, options, unités, réponses
  oui / non) : `packages/i18n/src/modeles-en.ts`, affichés par `tm()` (app) ou
  `o.modele()` (web). La valeur envoyée garde le texte français d'origine. Le
  vérificateur contrôle que chaque texte de la migration des modèles est traduit.
- **Catalogue** et titre d'une prestation resté celui de son métier : `tc()` /
  `o.catalogue()`. Un texte écrit par une personne ne se traduit pas.
- **Heures et durées** : `heureLue()` / `o.heure()` (« 14h00 », « 14:00 ») et
  `dureeLue()` / `o.duree()` ; jamais de `${h}h${m}` écrit à la main.
- **Textes écrits par le serveur** (notifications, push) : dans la langue du
  destinataire, `langue_de(personne)` + `selon_langue(langue, fr, en)` ; les
  apps envoient la langue par `definir_langue`. Les messages d'un fil, partagés
  par deux personnes, restent en français et sont redits par `texteMessage()`.
- **Notifications bilingues** (04/11/2026, `20261104100000_notifications_bilingues.sql`) : toute
  insertion dans `notifications` porte aussi `textes` = `textes_notification(titre_fr, corps_fr,
  titre_en, corps_en)` ; `titre` / `corps` restent dans la langue du destinataire (push, builds
  ≤ iOS 29 / Android 22). Les écrans affichent `texteNotification(langue, n)` (`@presta/i18n`) :
  la langue de l'écran, sinon (notification d'avant) le titre traduit dans les deux sens et le corps
  d'origine — rien n'est réécrit en base. Une fonction qui notifie sans `textes` fait échouer
  `supabase/tests/39_notifications_bilingues.test.sql` ; un titre nouveau va aussi dans `TITRES`
  (`packages/i18n/src/notifications.ts`).

En développement, `apps/web/.env.development.local` pointe la base locale
(`supabase start`) ; la production lit `.env.local` et les variables du projet
Vercel (adresse et clé anon uniquement).

Déploiement : `./scripts/deployer-site.sh`, qui enchaîne les étapes ci-dessous et
remet le fichier de développement en place même en cas d'échec. À la main, depuis
la racine du dépôt (le projet Vercel a `apps/web` pour dossier racine ; déployer
depuis `apps/web` casse la résolution des paquets du monorepo) :

    set -a; . ~/Developer/presta-cles/vercel.env; set +a
    mv apps/web/.env.development.local /tmp/presta-env-dev
    npx vercel pull --yes --environment=production --token "$VERCEL_TOKEN"
    npx vercel build --prod --yes --token "$VERCEL_TOKEN"
    npx vercel deploy --prebuilt --prod --yes --token "$VERCEL_TOKEN"
    mv /tmp/presta-env-dev apps/web/.env.development.local

Retirer le fichier de développement le temps de la compilation n'est pas une
précaution : Next le lirait sinon, et la production pointerait la base locale.

**Garde-fous du déploiement** (26/10/2026) : `deployer-site.sh` refuse un site ou des paquets
modifiés sans commit, et un commit dont la CI a échoué ; `controles.sh` refuse aussi une faille
critique dans les dépendances livrées (`pnpm audit --prod --audit-level critical`, comme la CI).
Le 25/10, la CI était rouge (Next.js, exécution de code à distance) et le déploiement était passé.

**Migrations en production : `./scripts/pousser-migrations.sh`** plutôt que `supabase db push`
(07/10/2026, ANO-045) : sauvegarde de la production (schéma, puis données de `public` et `auth`)
dans `~/Developer/presta-cles/sauvegardes/<date>/`, puis `db push`. Retour arrière (site, base,
fonctions, applis) : `docs/exploitation/retour-arriere.md`.

**Un push ne déploie pas** (07/10/2026 pour `main`, toutes les branches depuis le 27/10/2026) :
`apps/web/vercel.json`, `git.deploymentEnabled = false` — une branche poussée faisait sinon un
déploiement de prévisualisation, construit avec les variables du projet. Le projet Vercel est relié au dépôt GitHub,
et jusque-là chaque push partait en production dans la minute, sans les contrôles
du script (`scripts/controles.sh` : migrations en production, traductions, types,
tests de la base) et parfois avant la migration dont le code dépendait. Le site ne
passe en ligne que par `./scripts/deployer-site.sh`.

Les liens envoyés par e-mail (mot de passe oublié, confirmation) reviennent
sur `/auth/callback`. Supabase n'y renvoie que si
`https://prestakonnect.com/**` (et `https://presta-konnect.vercel.app/**`, tant
que l'ancienne adresse sert) figure dans les adresses de redirection
autorisées du projet (Authentication → URL Configuration).

La politique de sécurité est posée dans `next.config.ts` : scripts du site
seulement (plus le code d'amorçage de Next), connexions vers Supabase
uniquement, aucun cadre. `eval` n'est autorisé qu'en développement, pour les
outils de React.

**Sonde de disponibilité** (08/10/2026) : `GET /api/sante` répond 200 `{site, base, ms}` si le site
et la base répondent (lecture d'une région avec la clé anon), 503 sinon ; aucune donnée, `no-store`.
Seule adresse exemptée du filtre des lectures automatiques du proxy. Un service de surveillance
externe l'appelle toutes les quelques minutes et prévient par e-mail.

`confirme.html` reste la page d'arrivée des confirmations d'adresse de
l'application : seule page statique du site.

**Référencement ouvert le 12/10/2026** : `robots.txt` (`app/robots.ts`) et `noindex` suivent la
variable `INDEXATION` (`ouverte`, voir `lib/indexation.ts`). Les 8 fiches de démonstration ont été
suspendues avant (Administration → Prestataires, réversible) : n'en republier aucune. Une variable du
projet Vercel lue à la compilation doit être **ordinaire** (`vercel env add … --no-sensitive`) : une
variable « sensible » arrive en `[SENSITIVE]` dans la build locale, et le site restait fermé sans
erreur. `deployer-site.sh` refuse désormais de compiler dans ce cas.

**Référencement (08/10/2026)** — rapport : `docs/seo/rapport-2026-10-08.md`.
- **Une page n'est pas indexée par défaut** (layout racine) : seules celles qui
  passent par `metadonnees()` (`lib/seo.ts`) le déclarent — titre, description,
  canonique, `hreflang` fr / en / x-default, Open Graph, Twitter. Recherche
  interne, connexion, inscription, demande de réservation : `noindex, follow`.
- **Architecture** : `/services` (catalogue), `/services/<slug>` (famille ou
  métier), `/<region>` (les 14 codes de `regions`), `/<region>/<métier>`, et
  `/prestataires/<slug>`. Pages communes dans `app/(site)/_seo/pages.tsx`, les
  adresses `/en/…` les réexportent. `/categories` redirige vers `/services`.
- **Seuils** (`SEUILS`) : une page de service ou de région n'est indexable et dans
  le plan du site qu'avec assez de fiches publiques (famille 1, métier 2, région 2,
  métier × région 3) ; en dessous elle existe, en `noindex`. Ils se lèvent
  d'eux-mêmes quand des fiches arrivent.
- **Slugs** (migration `20261009160000_seo.sql`) : `categories.slug` (stable,
  choisi à la main pour le catalogue actuel) ; le slug anglais se tire du libellé
  traduit. `prestataires.slug` posé par le serveur (nom + région), recalculé si
  l'un change ; les anciens restent dans `slugs_prestataires` et redirigent (308),
  aucune adresse ne passe à une autre fiche. Un identifiant (UUID) redirige aussi :
  liens déjà partagés, applications et e-mails continuent de marcher.
  `rechercher_prestataires` rend le slug et filtre par `categorie` ; `seo_fiches()`
  liste les fiches publiques pour le plan du site.
- **Données structurées** (`components/JsonLd.tsx`, texte échappé) : Organization
  et WebSite (accueil), CollectionPage + ItemList + BreadcrumbList (services,
  régions), LocalBusiness (fiche : note et avis seulement s'il y en a, jamais de
  téléphone ni d'adresse précise), FAQPage (`/aide`). Rien qui ne soit affiché.
- **Images de partage** : `app/opengraph-image.tsx` (site), une par fiche
  (`prestataires/[id]/opengraph-image.tsx` : photo, nom, métier, ville, tarif).
- **Search Console** : propriété « Domaine » `prestakonnect.com` validée le 12/10/2026 par un TXT
  `google-site-verification=…` à la racine chez IONOS (à côté du SPF ; ne pas le retirer, la
  validation tomberait). Propriétaire provisoire : le compte Google du développeur — ajouter le compte
  de l'entreprise comme propriétaire dès qu'il existe, puis retirer l'autre. Plan du site
  (`/sitemap.xml`) à soumettre seulement à l'ouverture de l'indexation. Repli : jeton dans la variable
  `GOOGLE_SITE_VERIFICATION`. Pas de Google Analytics (cookies, transfert,
  consentement) : les événements de parcours (`lib/evenements.ts`) passent par la
  mesure Vercel, inactive tant que l'avocat n'a pas tranché ; ni texte saisi ni
  identifiant, et Vercel ne garde ces événements que sur l'offre Pro.
- Tests : `e2e/seo.spec.ts`, `supabase/tests/23_seo.test.sql`, `lib/seo.test.ts`.

**Site en construction** (25/10/2026, `lib/construction.ts`, branché dans `proxy.ts`) : `CONSTRUCTION=active`
dans les variables du projet Vercel (ordinaire : `vercel env add CONSTRUCTION production --no-sensitive`),
puis `deployer-site.sh` ; le retirer et redéployer pour rouvrir. Toute page publique répond 503
(`Retry-After`, `noindex` : Google garde les pages connues) avec une page autonome sans script, en
français ou en anglais. Restent ouverts : `/api` (sonde), `/auth`, textes juridiques (l'appli les
ouvre), `/admin` et ce qui y mène (connexion, mot de passe, `/compte/telephone`). Aperçu complet :
`CONSTRUCTION_APERCU=<clé>`, puis `/?apercu=<clé>` (cookie 30 jours, `/?apercu=fin` le retire).

**Bandeau de consentement** (22/10/2026, `components/BandeauCookies.tsx`, `lib/consentement.ts`) : à la
première visite, « Refuser » et « Accepter » de même forme, sans bloquer la page ; choix gardé six
mois dans le cookie `consentement` (`mesure` | `refus`), lu par le layout racine ; « Gérer les
cookies » (pied de page) le rouvre. GPC ou Do Not Track valent refus, sans bandeau. La mesure ne se
charge qu'avec `consentement=mesure`. Les tests partent d'un choix fait (`e2e/consentement.ts`) ;
le bandeau a son test (`e2e/cookies.spec.ts`).

Mesure d'audience et de performance (Vercel Web Analytics et Speed Insights,
06/10/2026) : **prête, inactive** tant que l'avocat n'a pas tranché son
fondement (politique de confidentialité, 2.5 ; consentement peut-être requis).
L'activer : `MESURE_AUDIENCE=active` dans les variables du projet Vercel, puis
redéployer (`lib/mesure.ts`). Sur le site en ligne seulement, pas dans les
applications ; ni cookie ni stockage ; adresses réduites à leur modèle
(`/prestataires/[id]` ou `[fiche]`, sans paramètre ni slug) par `beforeSend` ; `/admin` exclu ; rien
n'est chargé si le navigateur envoie Global Privacy Control ou « Ne pas me
pister ». Scripts et envois passent par `/_vercel/…` (même origine, hors du
proxy). Plan Hobby : Speed Insights n'affiche que le score global ; la carte
« First Input Delay — Deprecated » est celle de Vercel (FID remplacé par INP).

Zod tourne en `jitless` (réglé en tête de `@presta/schemas`) : sans cela, il teste
`new Function` au premier formulaire, la politique de sécurité le refuse, et le
navigateur l'écrit dans la console à chaque page.

## E-mails d'authentification
Envoi par **Resend** (compte au nom de l'entreprise, ouvert avec
`contact@prestakonnect.com`), domaine `prestakonnect.com`, région Irlande
(`eu-west-1`). Chez IONOS : TXT `resend._domainkey` (DKIM), MX et TXT sur
`send` (retours et SPF d'Amazon SES). Ils ne touchent pas à la messagerie
IONOS ; « Enable Receiving » reste coupé dans Resend, sinon le courrier de
contact@ partirait chez Resend.

Côté Supabase en ligne (tableau de bord, pas `config push`) : SMTP personnalisé
`smtp.resend.com`, port 465, utilisateur `resend`, mot de passe = une clé d'API
Resend limitée à l'envoi ; expéditeur « Presta Konnect
<contact@prestakonnect.com> », pour que les réponses arrivent dans la boîte.

Modèles bilingues (français puis anglais) dans `supabase/templates/` :
confirmation d'inscription, mot de passe oublié et code de confirmation
(`reauthentication.html`, modèle « Reauthentication »). En local, `config.toml` les
branche et les messages arrivent dans Mailpit (http://127.0.0.1:54324) ;
Supabase ne relit les modèles qu'au démarrage (`supabase stop && supabase
start`). En ligne, on les colle dans Authentication → Emails → Templates, avec
les sujets indiqués en tête de chaque fichier.

## CAPTCHA (Cloudflare Turnstile) — depuis le 05/10/2026
Sur l'inscription, la connexion et le mot de passe oublié, site et appli
(SCRUM-89, ANO-013). Widget invisible tant que Cloudflare ne demande rien ; une
case à cocher n'apparaît qu'en cas de doute. Un jeton ne sert qu'une fois et
vit 5 minutes : il est redemandé après chaque envoi.
- Site : `apps/web/src/lib/captcha.ts` (clé), `components/Captcha.tsx`
  (`useCaptcha`, `ZoneCaptcha`). La politique de sécurité admet le script et le
  cadre de `challenges.cloudflare.com` sur toutes les pages (on arrive sur la
  connexion sans recharger la page). La réinitialisation passe par l'action
  serveur `demanderReinitialisation`, qui reçoit le jeton.
- Appli : `apps/mobile/src/lib/captcha.ts`, `components/Captcha.tsx` — le widget
  tourne dans une WebView (`react-native-webview`, module natif : nouvelle
  build) ouverte sous `https://prestakonnect.com`, seul domaine admis par la clé
  de production.
- Clés : la clé de **site** est publique, en dur dans les deux `captcha.ts`
  (`CLE_PRODUCTION`, vide tant que le widget n'est pas créé : pas de CAPTCHA).
  Sur la base locale, la clé d'essai de Cloudflare (`1x00000000000000000000AA`,
  toujours valide). La clé **secrète** ne va que dans Supabase.
- Supabase n'exige le jeton que pour inscription, connexion par mot de passe,
  réinitialisation et renvoi d'e-mail ; ni le renouvellement de session, ni la
  mise à jour du compte, ni la réauthentification (vérifié en local).
- **Ordre de mise en route** : (1) créer le widget Turnstile chez Cloudflare
  (mode « Managed », domaine `prestakonnect.com`) ; (2) mettre la clé de site
  dans les deux `captcha.ts`, déployer le site, livrer l'appli ; (3) seulement
  ensuite, Authentication → Attack Protection : activer le CAPTCHA (Turnstile)
  avec la clé secrète. Activé avant, il refuse toutes les inscriptions,
  connexions et réinitialisations ; une fois activé, les anciennes builds ne
  peuvent plus se connecter.
- Essais en local : décommenter `[auth.captcha]` dans `config.toml` (clé
  secrète d'essai « toujours accepté » `1x…AA` ou « toujours refusé »
  `2x0000000000000000000000000000000AA`), puis `supabase stop && supabase
  start` ; recommenter ensuite. Appli : `TURNSTILE_SITE_KEY=3x00000000000000000000FF`
  à la build impose la case à cocher. Tests : `e2e/audit/16-captcha.spec.ts`
  (le jeton accompagne chaque formulaire), RGPD-002 (Cloudflare seul tiers,
  sur les seuls formulaires d'identification).

## Textes juridiques
Source unique : `docs/legal/` (Markdown, relu par l'avocat) — mentions légales,
conditions d'utilisation, politique de confidentialité, dossier CDP et note au
client. Les encadrés (lignes `>`) sont des notes de travail : ils ne sont pas
publiés. `node scripts/juridique.mjs` recopie les trois textes publics dans
`apps/web/src/contenu/juridique.ts` (rien n'est lu sur le disque à l'exécution) ;
**`docs/legal/` = textes applicables** (version de `VERSION_CONDITIONS`, 0.5 du 05/11/2026,
procédure et reste à faire : `publication-0.5.md`) ; une version proposée vivrait dans
`docs/legal/proposition-<x.y>/`, une fonctionnalité future vit dans `docs/legal/projets/`. Le
**détail des cookies** (`06-detail-des-cookies.md`, page `/cookies`) : tout cookie ou clé de stockage nouveau y prend sa
ligne (`src/lib/inventaire-cookies.test.ts` lit le code, `e2e/inventaire-stockage.spec.ts` les parcours) ;
le relancer à chaque modification. Pages : `/mentions-legales`, `/conditions`,
`/confidentialite`, avec un bandeau « projet » tant que la version n'est pas
validée ; les champs entre crochets y sont surlignés. L'application les ouvre dans
le navigateur intégré (Profil → Aide, et à l'inscription).

À l'inscription, créer un compte vaut acceptation : la version
(`VERSION_CONDITIONS`, `@presta/schemas`) part dans les métadonnées du compte, et le
serveur écrit `profils.conditions_version` et `conditions_acceptees_le` — personne
ne les réécrit depuis l'API. Changer de version : mettre à jour la ligne « Version »
des trois textes **et** `VERSION_CONDITIONS` (le script refuse un écart).

Ne jamais présenter ces textes comme « conformes » : ils sont établis *au regard*
du droit sénégalais, la validation revient à l'avocat et à la CDP.

Depuis la v0.3 (01/10/2026), l'éditrice est une **entreprise individuelle** —
Khady Drame, nom commercial « Presta Konnect » —, pas une société : pas de
capital, de gérant ni de siège social dans les textes, et c'est elle, en
personne, la responsable du traitement. Sur l'App Store (compte Individual), le
vendeur affiché est son nom.

## Le projet ne vit pas dans un dossier synchronisé
Il a d'abord été posé dans `~/Desktop`, avec la synchronisation iCloud « Bureau
et Documents » active. Deux pannes en ont découlé, sans rapport apparent entre
elles :

- des fichiers de `node_modules` avec une taille annoncée mais un contenu vide.
  iCloud les avait évacués vers le nuage pour faire de la place, ne laissant
  qu'une coquille. Réinstaller n'y changeait rien ;
- `codesign` refusant de signer, sur « resource fork, Finder information, or
  similar detritus ». iCloud appose `com.apple.FinderInfo` et un attribut de
  fournisseur de fichiers, que la signature rejette.

Le projet vit donc dans `~/Developer/presta`, et les clés dans
`~/Developer/presta-cles`. À ne pas remettre sur le Bureau : cinq gigaoctets de
dépendances et d'artefacts n'ont rien à faire dans iCloud, et la panne
reviendrait.

Au passage, `com.apple.provenance` est présent sur tous les fichiers de cette
machine, y compris hors synchronisation. Il est inoffensif : ce n'est pas lui
qu'il faut soupçonner.

## Conformité à l'exportation
`ITSAppUsesNonExemptEncryption = false` dans `app.json`. L'application ne
chiffre rien elle-même : HTTPS et le trousseau viennent d'iOS, et les URL
signées des pièces jointes sont signées par le serveur. C'est le cas exempté.

Sans cette clé, App Store Connect repose la question à chaque envoi. Avec elle,
plus jamais — mais elle devient fausse le jour où l'on chiffrerait quelque
chose nous-mêmes, un fil de messages de bout en bout par exemple.

## Signer pour TestFlight
Le compte Apple est de type **Individuel** : Apple n'y permet pas de donner à
un membre l'accès au portail des certificats. La clé d'API le remplace, dans
`~/Developer/presta-cles/apple.env` et `~/.appstoreconnect/private_keys/`.

La signature est **manuelle**. La signature automatique de Xcode réclame un
profil de *développement*, donc un appareil déclaré dans l'équipe — que nous
n'avons pas, et qui n'a aucun rapport avec un envoi sur TestFlight.

Préparation, une seule fois :

    node scripts/apple-api.mjs enregistrer        # identifiant de lot et push
    node scripts/apple-signature.mjs creer        # certificat et profil

puis l'identité dans un trousseau dédié, pour ne pas toucher au trousseau
personnel ni demander son mot de passe :

    security create-keychain -p presta presta.keychain-db
    security set-keychain-settings -lut 21600 presta.keychain-db
    security unlock-keychain -p presta presta.keychain-db
    security import ~/Developer/presta-cles/apple/distribution.p12 \
      -k presta.keychain-db -P presta -T /usr/bin/codesign -A
    security find-certificate -a -c "Apple Worldwide Developer Relations" -p > /tmp/wwdr.pem
    security import /tmp/wwdr.pem -k presta.keychain-db -T /usr/bin/codesign -A
    security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k presta presta.keychain-db
    security list-keychains -d user -s presta.keychain-db ~/Library/Keychains/login.keychain-db

Les deux dernières lignes comptent. Sans l'intermédiaire d'Apple, `codesign`
échoue sur « unable to build chain to self-signed root ». Et la liste des
trousseaux doit être écrite proprement : une entrée mal formée rend l'identité
introuvable, sans message clair.

Ensuite, `./scripts/build-ios.sh` produit l'archive et l'`.ipa`.

Connexion instable (Maven coupe le téléchargement des archives React Native pendant
`pod install`) : relancer avec les copies de `~/Library/Caches/ReactNative/`, **versions
release uniquement** —
`RCT_TESTONLY_RNCORE_TARBALL_PATH`, `RCT_USE_LOCAL_RN_DEP` et `HERMES_ENGINE_TARBALL_PATH`
vers les `…-release.tar.gz`. Une archive debug dans une build Release plante dès le lancement
(builds 19 et 20, 12/10/2026) ; le script la refuse.

La clé privée du certificat est dans `~/Developer/presta-cles/apple/`. C'est
l'identité de signature de l'entreprise, au même titre que la clé Android, et
Apple limite le nombre de certificats de distribution.

## Cycle de vie des scènes, sur iOS
Depuis iOS 26, une application compilée avec le SDK récent qui ne déclare pas
`UIApplicationSceneManifest` est arrêtée par le système dès le lancement —
écran noir, puis retour à l'accueil. Expo SDK 57 embarque le délégué de scène
mais ne génère ni la déclaration ni l'AppDelegate qui va avec.

`apps/mobile/plugins/cycle-de-vie-scene.js` comble les deux manques : le
dossier `ios/` étant régénéré à chaque prebuild, la correction ne peut pas y
vivre. Le greffon se désactive tout seul le jour où Expo s'en chargera, et
échoue bruyamment si le gabarit change — mieux vaut une erreur de compilation
qu'une application qui ne démarre plus.

Sur simulateur, compiler **avec signature ad hoc** :

    xcodebuild ... CODE_SIGNING_ALLOWED=YES CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="-"

Sans signature, iOS refuse l'accès au trousseau : `expo-secure-store` échoue
sur « A required entitlement is not present », la session ne se restaure jamais
et l'application reste sur son écran de chargement.

## Icônes
`python3 apps/mobile/scripts/generer-icones.py` les redessine toutes depuis le
logo de l'identité visuelle — trois formes sur une grille de 32. Les exporter à
la main les ferait dériver les unes des autres.

## EAS et TestFlight
`apps/mobile/eas.json` définit trois profils. **development** produit une build
de développement, seule façon de vérifier les notifications push sur un
téléphone réel. **preview** produit un APK et une build iOS en distribution
interne, sans passer par les stores. **production** vise TestFlight et Google
Play.

`appVersionSource: remote` laisse EAS gérer les numéros de build : TestFlight
refuse deux envois portant le même, et les incrémenter à la main est une source
d'erreurs sûre.

Le `.env` n'étant pas versionné, une build dans le nuage ne le voit pas. Les
variables se poussent chez EAS par profil :
`eas env:push production --path apps/mobile/.env`.

**Format tablette** (11/10/2026, `supportsTablet: true`) : sur iPad, toutes les
orientations (`UISupportedInterfaceOrientations~ipad`), l'iPhone reste en portrait.
La mise en page suit la **largeur de la fenêtre**, pas l'appareil
(`lib/miseEnPage.ts`, `useMiseEnPage()`) : à partir de 600 points, `Screen` centre le
contenu à une largeur de lecture (720) ou large (1 180, prop `largeur="large"` :
accueil, résultats, favoris), les cartes de prestataires passent en 2 ou 3 colonnes,
la tab bar se resserre au centre ; feuilles, connexion et introduction ont une
largeur maximale fixe (sans effet sur iPhone). Un iPad partagé en tiers retombe en
mise en page de téléphone. Un écran nouveau passe par `Screen` ; une taille calculée
sur la fenêtre prend `largeurContenu()`, jamais `useWindowDimensions().width`.
Seuils et largeurs dans les jetons `mise` (`@presta/design-tokens`) ; à partir de 900 points
(iPad 13", paysage), fiche en deux colonnes et Messages en deux panneaux (liste | fil,
`FilScreen integre`). Rapport : `docs/ipad/rapport-2026-10-12.md`.
Il faut des captures d'écran iPad dans App Store Connect, et Apple revoit l'appli sur
iPad à chaque version.

Apple teste quand même l'appli sur iPad. Depuis iPadOS 26, elle y tient dans
une fenêtre dont les commandes (●●● en haut à gauche) recouvraient le bouton
Retour : le toucher ouvrait les commandes, l'appli restait coincée. La marge de
sécurité ne les compte pas ; le module local `modules/coin-fenetre` mesure la
place qu'elles prennent (`UIView.LayoutRegion.safeArea(cornerAdaptation:)`,
iOS 26) et `useCoinFenetre()` la rend : `EnTete`, l'accueil et la visionneuse
s'en écartent. Toute nouvelle barre en haut à gauche doit faire de même.
Absent d'Expo Go : les marges y restent nulles. Après l'ajout d'un module
local, relancer `pod install` (le script de build le fait).

Le module local `modules/sans-cache-http` coupe, au lancement, le cache HTTP que
React Native donne à iOS (`URLCache`) et à Android (OkHttp), et efface celui des
versions précédentes : il gardait sur le disque la connexion (mot de passe et
jetons en clair) et les réponses de l'API (audit du 01/10/2026, ANO-023). Ne
pas le retirer ; pas de cache disque pour les réponses de l'API. Côté serveur,
`verifier_session()` ajoute `Cache-Control: no-store` à toute réponse REST.
Le même module expose `viderCacheImages()` (Android : cache disque de Fresco,
où finissent photos privées et pièces d'identité), appelée à la déconnexion et
à la suppression du compte (ANO-027). Android : `allowBackup` à false et
permissions inutiles bloquées dans `app.json` (`blockedPermissions`).
`pod install` exige `LANG=en_US.UTF-8` (podspecs accentués).

Le module local `modules/mot-de-passe` (iOS seulement) corrige un comportement
d'iOS : un champ masqué se vide à la première frappe qui suit son masquage.
Quand un champ de React Native repasse en masqué pendant la saisie (bouton
Afficher / Masquer de `Champ`), il réinsère son texte comme s'il venait d'être
tapé ; la frappe suivante s'ajoute (audit UX du 05/10/2026, vérifié au
simulateur). Ne pas le retirer tant que `Champ` bascule `secureTextEntry`.

Le compte Expo, comme les comptes Apple et Google, doit appartenir à
l'entreprise et non au développeur — sinon l'identifiant du projet, dont
dépendent les notifications push, reste attaché à une personne.

## Diffuser une build Android
`./scripts/build-android.sh` produit un APK signé, installable directement par
un testeur — sans EAS, sans compte de store, sans délai de revue. C'est la voie
retenue pour la bêta tant que les comptes Apple et Google ne sont pas au nom de
l'entreprise.

Le dossier `android/` n'est pas versionné : il est régénéré à chaque build. La
signature ne peut donc pas y vivre, elle est injectée à l'appel de Gradle. **La
clé reste hors du dépôt**, dans `~/Developer/presta-cles/android/`.

Cette clé est l'identité de l'application sur Android. La perdre signifie qu'on
ne peut plus publier de mise à jour par-dessus une version installée : les
testeurs devraient désinstaller et tout perdre. Elle doit être sauvegardée et
remise à l'entreprise.

Ce qui manque à une build ainsi diffusée : les notifications push, qui
demandent un identifiant de projet EAS et, côté Android, des identifiants FCM.
L'application fonctionne sans, les notifications restent consultables dans
l'écran Notifications.

## Tester sur Android
Émulateur en ligne de commande, sans Android Studio :
`ANDROID_HOME=/opt/homebrew/share/android-commandlinetools`, appareil virtuel
`presta` (Pixel 7, API 36, 1080×2400). `emulator -avd presta`, puis
`adb shell am start -a android.intent.action.VIEW -d "exp://10.0.2.2:8081" host.exp.exponent`.

Trois pièges coûteux :
- `.env` doit pointer vers **10.0.2.2**, pas 127.0.0.1 : c'est l'adresse de la
  machine hôte vue depuis l'émulateur.
- Expo Go se télécharge **par SDK**, pas en « dernière version » : la build
  générique refuse le projet. Prendre `sdkVersions['57.0.0'].androidClientUrl`
  dans `https://api.expo.dev/v2/versions/latest`.
- `expo start` reste bloqué indéfiniment sur un appel réseau sortant ;
  `--offline` le débloque sans rien retirer d'utile en local.

Expo Go sur Android n'a plus les notifications distantes depuis le SDK 53, et
le module tombe dès son import — d'où le chargement paresseux dans
`src/lib/push.ts`. La vérification du push demande donc une vraie build, et
côté Android des identifiants FCM déposés chez Expo.

## Pièces jointes des conversations
Bucket `messages`, **privé** : une conversation n'est pas publique. Le chemin
`messages/<reservation_id>/<fichier>` porte l'autorisation — seuls les deux
participants déposent et lisent, et la lecture passe par une URL signée d'une
heure, jamais par un lien permanent. 25 Mo, photos et vidéos MP4, MOV, M4V,
3GP et 3G2 — la liste couvre les appareils photo d'iPhone comme d'Android.
Elle s'arrête au format lisible des deux côtés : WebM et MKV, courants sur
Android, ne s'ouvrent pas nativement sur iOS, et un refus clair à l'envoi vaut
mieux qu'une vidéo muette à l'arrivée.
Les photos sont converties en JPEG et redimensionnées avant envoi : l'iPhone
produit du HEIC, illisible ailleurs et inutilement lourd sur une connexion
mobile. Les **documents PDF** sont admis (`media_type = 'document'`) ; le nom du
fichier voyage dans `contenu`, et le push les annonce « Document ». Plusieurs
photos ou vidéos choisies ensemble partent en autant de messages.

## Clôture d'une réservation — depuis le 06/10/2026
Lot A de `docs/cloture/analyse.md` (migration `20261009100000_cloture_bilaterale.sql`,
tests `supabase/tests/17_cloture.test.sql` et `e2e/cloture.spec.ts`). Le paiement (lot B)
n'existe pas encore : la clôture ne porte que sur la prestation.
- **Deux états posés par le serveur seul**, à côté de `statut` (inchangé pour les builds
  distribuées) : `etat_prestation` (`a_venir` → `declaree_terminee` → `validee`, ou
  `contestee`, `annulee`) et `etat_cloture` (`ouverte`, `en_attente`, `contestee`,
  `cloturee`, `cloturee_avec_litige`, `cloturee_par_equipe`, `annulee`). Le déclencheur
  `reservations_cloture_etats` refuse toute écriture de ces colonnes par l'API et pose les
  horodatages ; un passage à `terminee` vaut confirmation (méthode lue dans
  `presta.validation` : `explicite`, `tacite`, sinon `equipe`).
- **Actions** : `declarer_prestation_terminee` (prestataire), `valider_prestation` (client),
  litige par `ouvrir_litige` ; toutes rejouables sans effet. `peut_cloturer` dit ce qui
  manque (`VALIDATION_CLIENT_REQUISE`, `LITIGE_ACTIF`…). Une build ≤ 15 qui « marque
  terminée » déclare désormais, sans erreur ; son client, sans bouton de confirmation, est
  couvert par l'acceptation tacite.
- **Litige** : ouvert par le client avant la confirmation, la prestation devient
  `contestee` et l'équipe tranche (`admin_cloturer_reservation`, réalisée ou non, raison au
  journal, litige clos d'abord) ; ouvert par le prestataire, il suspend seulement.
- **Historique** `evenements_reservation` : insertion seule par `consigner_evenement`
  (auteur, rôle, session, IP et navigateur tirés de la requête), chaque événement portant le
  SHA-256 du précédent ; `verifier_chaine_reservation` repère la première rupture. Ni mise à
  jour, ni suppression, ni vidage : seule la suppression de la réservation (clé de service)
  l'emporte. Aucune lecture directe par l'API : `historique_reservation` (parties, sans IP
  ni navigateur), `admin_reservation_cloture` (équipe, `bookings.read`).
- **Dossier de clôture** `clotures` : figé une fois (réservation, prix, devis accepté,
  étapes, litiges, nombre et empreinte des messages sans leur contenu, pièces jointes par
  leurs métadonnées), empreinte `hash_paquet`, lié à l'événement `cloturee` ;
  `verifier_cloture`. Identifiant `CL-AAAAMMJJ-` + 12 caractères de l'empreinte de l'UUID.
- **Tâche `cloturer-prestations`** (horaire) : constat de fin trois jours après le
  créneau, rappel au client 24 h avant l'échéance (`validation_rappel`), confirmation
  tacite à l'échéance sans litige.
- **Écrans** : barre d'action du fil (appli et site : déclarer, confirmer avec
  récapitulatif et engagement, signaler un problème), ligne d'état et « Confirmer la
  prestation » dans les listes, section « Clôture » de la réservation dans l'admin
  (états, dossier, vérification, historique certifié, décision de l'équipe).
- **Mise en ligne** : pousser la migration **avant** de déployer le site et de livrer la
  build 16 (le site et la 16 appellent les nouvelles fonctions). Textes juridiques (CGU art.
  7 et 10, politique 2.3, 3, 4, 7, dossier CDP T4) mis à jour, à valider par l'avocat.

## Bloquer un utilisateur — exigence d'Apple (règle 1.2)
Une appli où les gens s'écrivent doit permettre de **signaler** un contenu et de
**bloquer** quelqu'un. Table `blocages`, pour tous et dans les deux sens : plus de
message, de pièce jointe, de devis ni de nouvelle demande entre les deux ;
l'historique reste lisible, et refuser ou annuler une réservation en cours reste
possible. Les contrôles sont des déclencheurs du serveur (messages,
réservations, conversations) qui lèvent `P0001` avec `hint = 'bloque'` : tout
écran qui écrit (message, pièce jointe, devis, réponse à un devis, demande)
traduit ce hint. Seul l'auteur voit ses blocages (`mes_blocages()`) ; la personne
bloquée n'est pas prévenue, et `bloque_entre()` reste interne au serveur.
Entrée : l'en-tête de la conversation (« ⋯ » sur mobile, « Bloquer » sur le
site) ; levée : Réglages → Personnes bloquées (mobile), Mon compte (site).

Écueil : les déclencheurs `before` d'une table passent par **ordre
alphabétique**. `messages_rattacher`, qui déduit la conversation d'une
réservation, passe après `messages_blocage` : un contrôle sur `messages` déduit
donc la conversation lui-même (la réservation fait foi), sinon un message qui
vise la réservation — un devis, par exemple — passe à côté.
`supabase/tests/08_blocages.test.sql` le vérifie.

## Vérification d'identité : vérifier, puis effacer — depuis le 13/10/2026
Réduction du dossier CDP (migration `20261013100000_verification_minimale.sql`, tests
`supabase/tests/25_verification_minimale.test.sql`).
- **Pièces demandées** : identité recto et verso, **selfie avec la pièce** et **nature de la
  pièce** (CNI, passeport, carte CEDEAO, permis, autre : `soumettre_verification(piece)`) —
  obligatoires ; justificatif NINEA / RCCM et réalisations, facultatifs. L'équipe confirme la
  nature en validant (vide : celle déclarée).
- **Effacement** : pièces d'identité, selfie et scan du registre effacés **à la validation**
  (déclencheur `verifications_effacer_pieces`) — **une demande de correction n'efface rien**,
  le prestataire complète seulement ce qui manque (migration `20261013120000`) —, au plus tard
  **30 jours** après leur dépôt (tâche `expiration-pieces-identite`, un dossier soumis repasse
  alors en brouillon et le prestataire est prévenu). Les réalisations restent.
- **Fichiers** : la base retire la ligne (l'équipe ne peut plus lire le fichier : règle
  `verifications_lecture`) et met le chemin dans `fichiers_a_effacer` ; la base n'a pas le droit
  d'effacer un objet du stockage. La file est vidée par `admin-actions` (action `purger_fichiers`,
  après chaque décision, site et appli) et, sans attendre personne, par la tâche horaire
  `purge-fichiers` (27/10/2026, revue PK-03) : `lancer_purge_fichiers()` appelle la fonction
  `purger-fichiers` (pg_net, jeton `purge_fichiers_jeton` tiré par la migration dans Vault, vérifié
  par la base) ; elle lit l'adresse du projet dans Vault (`url_projet`, posé à la main, comme la clé
  Resend : sans lui, rien ne part). Chaque purge va au journal (`fichiers.purger`) ; un fichier en
  attente depuis 48 h déclenche une alerte de supervision (type `stockage`). La même tâche met à
  effacer les pièces de messages et de litiges jamais publiées après 24 h (déposées depuis le
  27/10). Code partagé : `supabase/functions/_shared/purge.ts`.
  Sauvegardes Supabase : environ 7 jours de plus, dit dans la politique de confidentialité.
- **Attestation** : `examiner_verification(…, mode, piece)` — mode `document`, `telephone` ou
  `visio` (sans enregistrement), type de pièce ; gardée dans `verifications` et au journal.
- **NINEA / RCCM** (`prestataires_entreprise`) : **lisibles par l'équipe seule** (aucune lecture
  par l'API, pas même par le prestataire : `mon_entreprise()` dit seulement « déclaré / vérifié ») ;
  écrits par `declarer_entreprise` (une modification annule la vérification), lus par
  `admin_entreprise` (journalisé), vérifiés par `admin_verifier_entreprise`. Un NINEA ou RCCM
  vérifié ouvre l'**acompte en ligne** (`acompte_possible`, interne au serveur, pour le lot B) ;
  sans, le paiement se règle hors plateforme. Au lot B, le démasquage des coordonnées « à
  l'acompte payé » ne vaudra que pour ces prestataires ; pour les autres, il reste à la
  confirmation.
- **Métier libre** : un « Autre métier » par famille (slug `autre-<famille>`) ; le
  prestataire le nomme (`prestataires.metier_libre`, 2 à 60 caractères, exigé par le
  déclencheur `prestataires_a_metier_libre`). Cherchable, affiché à la place du libellé
  (fiche, recherche, image de partage) ; le changer retire le badge. Formulaires : rien ne
  correspond dans le catalogue → « Autre métier » proposé dans chaque famille.
- **Téléphone portable à l'inscription** (site et appli, obligatoire côté formulaire) :
  `telephonePortable` dans `@presta/schemas` (format international, sénégalais 70/71/75/76/77/78
  ou étranger), envoyé dans les métadonnées et gardé dans `profils_contact` par
  `handle_new_user` (un numéro mal formé est ignoré, une build ancienne s'inscrit sans).
- **E-mails** : modèles d'authentification (`supabase/templates`, à recoller dans le tableau de
  bord) et e-mails de la base (`email_html`) en charte « Orange », logo
  `https://prestakonnect.com/icon-192.png`.

## Photos et documents : règles d'import
- **Jamais de recadrage imposé**, sauf photo de profil et bannière (ci-dessous) : aucun
  `allowsEditing` au choix d'une photo. Seul le plus grand côté est borné (2000 px, sans agrandir une petite image),
  JPEG à 0,8 : `normaliserImage` dans `apps/mobile/src/lib/image.ts` et
  `apps/web/src/lib/client/medias.ts`.
- **Affichage entier** : `PhotoEntiere` (le cadre prend les proportions de la
  photo) et la visionneuse plein écran (`Visionneuse`, application et site). Les
  cartes de résultat montrent la couverture entière sur un fond flouté tiré de la
  même photo.
- **PDF** : dossier de vérification (pièce d'identité, NINEA / registre), litiges,
  messages. Contrôle avant envoi : taille, puis en-tête `%PDF-` (un fichier renommé
  ne passe pas). Ouverture : navigateur intégré dans l'application
  (`expo-web-browser`), nouvel onglet sur le site — la politique de sécurité
  interdit les cadres.
- **Choix** : feuille « Prendre une photo / Choisir dans la galerie » (et
  « Document PDF » là où il est admis) ; plusieurs photos d'un coup pour la fiche,
  les réalisations et la messagerie. Sur le site, pas d'attribut `capture` : il
  imposerait l'appareil photo sur téléphone.

## Profil utilisateur — depuis le 13/10/2026
Migration `20261013150000_profil_complet.sql`, tests `supabase/tests/26_profil.test.sql`,
`packages/schemas/src/profil.test.ts` et `apps/web/e2e/profil.spec.ts`.
- **Identité** : `profils.prenom`, `nom`, `nom_affichage` (facultatif), `bio` (500), `ville`, `region`.
  `nom_complet` reste la référence partout (conversations, avis, `nom_client()`) : le déclencheur
  `profils_a_identite` le recompose depuis prénom et nom, et redécoupe un `nom_complet` écrit seul
  (builds ≤ 23). Schéma `profilPersonnel` ; seuls les champs modifiés partent.
- **Photo et bannière** : bucket public `profils`, `profils/<uid>/<32 hex>.jpg` — dossier = autorisation,
  nom aléatoire imposé par la règle de dépôt (jamais réécrit, pas de cache périmé). La base refuse toute
  URL hors de son dossier (`photo_de_son_profil`). Remplacer = déposer, enregistrer, puis retirer
  l'ancienne ; un échec garde l'ancienne. JPEG, plus grand côté 800 (photo) ou 2000 (bannière).
  **Recadrées** (demande du 15/10/2026, seule exception à la règle des photos entières) : écran
  `Recadrage` (appli, `components/Recadrage.tsx` ; site, `compte/profil/Recadrage.tsx`), carré à
  guide rond pour la photo, **3:1** pour la bannière (`RATIO_BANNIERE`, aussi le rapport d'affichage :
  ce qu'on cadre est ce qu'on voit). L'image arrive recadrée au centre à la plus petite taille qui
  remplit le cadre ; déplacer, pincer ou zoomer (boutons − / +, curseur, flèches du clavier). Pas de
  recadreur du système : sur iOS, il n'offre que le carré. `lib/photoProfil.ts` (appli, `expo-crypto` : module natif, build 24) et
  `lib/client/photoProfil.ts` (site).
- **Téléphone** : changement par Supabase Auth (`updateUser({ phone })` puis `verifyOtp` type
  `phone_change`) ; le déclencheur `auth_telephone_confirme` recopie le numéro confirmé dans
  `profils_contact` (`telephone_verifie_le`) et prévient la personne (notification `securite`). Écrit par
  l'API, un numéro n'est jamais « vérifié ». Site : actions serveur `envoyerCodeTelephone` /
  `verifierCodeTelephone` (le client du navigateur n'a pas de session Auth).
  **En ligne, deux prérequis** (tableau de bord, Authentication → Providers → Phone) : un fournisseur
  SMS (Twilio, MessageBird, Vonage, Textlocal) — sans lui, « L'envoi de SMS n'est pas encore
  disponible » —, et **« Confirm phone » activé** : sans confirmation, Supabase Auth enregistre le
  nouveau numéro sans code et le marque confirmé (constaté en local). En local : `[auth.sms]
  enable_confirmations = true`, numéros de test `+221770000001` et `+221770000002`, code `123456`
  (`[auth.sms.test_otp]`), aucun SMS ne part.
  **Vérification par SMS en attente d'un fournisseur** : paramètre `compte.sms_actif` (0 au départ ;
  Administration → Paramètres → Sécurité, Super Admin) — à 0, le numéro se déclare sans code (voir
  « Numéro obligatoire » ci-dessous) et la complétion ne compte pas « Téléphone vérifié ». Le passer à 1 une fois Twilio (ou autre) configuré : aucun déploiement nécessaire.
  État au 15/10/2026 : compte Twilio d'essai, en attente du passage en payant (l'essai n'envoie
  ni par Verify ni vers le +221 sans upgrade).
- **Numéro obligatoire et connexion par numéro** (17/10/2026, migration
  `20261017100000_telephone_connexion.sql`, tests `supabase/tests/27_telephone.test.sql`) :
  - tout compte a un numéro. Sans lui, l'appli affiche `NumeroRequisScreen` à la place de tout le
    reste (RootNavigator), et le site mène à `/compte/telephone?retour=…` (`TelephoneRequis` dans le
    layout, `Moi.telephone`) ; on n'en sort qu'en l'enregistrant ou en se déconnectant ;
  - tant que `compte.sms_actif` vaut 0, le numéro se **déclare sans code** (`declarerTelephone`,
    « non vérifié ») ; à 1, il se change par code SMS comme avant ;
  - en base : format international (`profils_contact_telephone_format`) et **un compte par numéro**
    (index unique). Un numéro déjà pris à l'inscription est ignoré, et le numéro est redemandé à la
    connexion. Un numéro **vérifié par SMS** reprend sa place : la déclaration non vérifiée d'un
    autre compte est retirée (`auth_telephone_confirme`) ;
  - **connexion** : un seul champ « E-mail ou téléphone » (`connexionIdentifiant`). Un numéro passe
    par la fonction `connexion-telephone` (sans JWT, `config.toml`). Elle retrouve l'adresse par
    `email_par_telephone`, réservée à la clé de service, puis appelle Supabase Auth (mot de passe,
    CAPTCHA, limites). L'adresse n'est jamais renvoyée, et un numéro inconnu reçoit la même réponse.
    Côté site, c'est l'action serveur `connexionParTelephone` qui l'appelle ;
  - **traçabilité** (20/10/2026, migration `20261020100000`) : chaque changement de numéro est
    consigné dans `historique_telephone` (numéros masqués `+2217••••••67`, source : inscription,
    déclaration, SMS, retrait), lisible par la seule personne, purgé après 12 mois
    (`conservation.historique_telephone_mois`) ; une déclaration ou un retrait donne une
    notification `securite`. Dans un déclencheur `security definer`, `current_user` est le
    propriétaire de la fonction : l'origine d'une écriture se lit dans `auth.role()` ;
  - limite connue : la fonction appelle Supabase Auth depuis ses propres adresses IP. La limite de
    connexions par IP de Supabase est donc partagée entre toutes les connexions par numéro (le
    CAPTCHA protège chaque essai) ;
  - mise en ligne : pousser la migration, puis `supabase functions deploy connexion-telephone
    --no-verify-jwt`, avant le site et la build qui l'appellent. En local, les tests e2e exigent
    `supabase functions serve`, et les comptes de test reçoivent un numéro (`e2e/numero-test.ts`).
- **Préférences** : `preferences_notifications.emails_reservations` coupe les e-mails de demande, de
  confirmation et de rappel (`email_souhaite()` dans `envoyer_email`) ; les e-mails d'alerte et
  d'authentification partent toujours.
- **Mes données** : `demander_mes_donnees(type)` (accès, copie, rectification, opposition ; une demande
  ouverte par type) alimente la file « Données personnelles » de l'administration ;
  `mes_demandes_donnees()` montre statut, échéance et réponse. La suppression reste immédiate
  (Supprimer mon compte).
- Écrans : appli `ModifierProfilScreen`, `TelephoneScreen`, `MesDonneesScreen`, en-tête du Profil
  (bannière, photo, complétion `completionProfil`) ; site `/compte`, `/compte/profil`,
  `/compte/telephone`, `/compte/donnees`.
- Pas de thème sombre ni « système » (choix de charte), pas de recadrage imposé, pas de préférence
  SMS (aucun fournisseur).

## Photos des fiches
Bucket Supabase Storage `fiches`, lecture publique. Chaque prestataire écrit dans
`fiches/<profil_id>/` : c'est le nom du dossier qui porte l'autorisation, personne
n'écrit chez un autre. 5 Mo et JPEG/PNG/WebP au plus, 10 photos par fiche. La base
refuse toute URL de photo qui ne désigne pas le bucket `fiches` de ce projet, dans
le dossier du propriétaire de la fiche (`photos_de_sa_fiche`). La première photo est
la couverture ; l'étoile en fait passer une autre en tête. Une photo retirée n'est
effacée du stockage qu'à l'enregistrement de la fiche (retirée avant d'avoir été
enregistrée : effacée aussitôt) ; rien ne s'efface en quittant l'écran — un
rechargement de code en développement l'a montré, il ne doit jamais coûter une
photo.

**Vignettes** (07/10/2026, ANO-035) : à l'envoi, une vignette de 640 px (JPEG 0,75)
part dans `fiches/<profil_id>/vignettes/<même nom>`, cache d'un an comme l'original ;
elle s'efface avec lui. Les cartes (`Couverture` sur le site, `CartePrestataire` dans
l'appli) l'affichent et retombent sur l'original si elle manque (photo d'avant, ou
envoyée par une build ≤ 16). Photos déjà en ligne : `scripts/vignettes-existantes.mjs`
(compte sans `--ecrire` ; `--cache` remet aussi le cache d'un an des originaux).

## Couverture géographique
Les 14 régions du Sénégal (table `regions`), pas seulement Dakar. Chaque fiche
est rattachée à une région ; le quartier et la ville la précisent. La pastille
de l'accueil change de région ou couvre tout le pays, et le choix est retenu
d'une session à l'autre.

## Accueil
La recherche est la page : quoi (métier, famille ou nom), où (quartier, ville
ou zone d'intervention), quand (état du prestataire ce jour-là), dans la
région choisie ou dans tout le pays.

Les filtres (budget maximum, note minimale, disponibles seulement) s'appliquent
par-dessus, depuis l'écran Résultats. Pas de filtre « profils vérifiés » : la
recherche ne renvoie jamais qu'eux. Le tri met les
disponibles en tête, puis les mieux notés (`rechercher_prestataires`, sans
accents). Suivent les catégories et les prestataires populaires, tous lus en
base — aucun compteur écrit en dur.

## Catalogue
Huit macro-catégories, chacune avec ses métiers en sous-catégories :
événementiel & mariage · photo, vidéo & contenu · beauté & bien-être ·
mode & couture · maison & dépannage · services à domicile · auto & transport ·
cours, digital & services pros.

La liste des métiers n'est pas figée : elle s'enrichit selon la demande et les
retours des premiers prestataires. C'est de la donnée, pas du code — aucune
catégorie ne doit être codée en dur dans l'app.

## Entrée dans l'application
Introduction en trois écrans, vue une seule fois (`presta.onboarding.vu`), puis
l'accueil. Le catalogue se parcourt sans compte ; celui-ci n'est demandé qu'au
moment de réserver.

Mot de passe oublié : le lien envoyé par Supabase ouvre l'application sur
« Nouveau mot de passe » (schéma `presta://`, `exp://` en développement). Seuls
les liens de type `recovery` ouvrent une session — jamais un lien quelconque.
**Avant la bêta** : déclarer `presta://nouveau-mot-de-passe` dans les URL de
redirection du projet Supabase distant (tableau de bord), sinon le lien
retombera sur `site_url`.

## Écrans MVP mobile, dans cet ordre de priorité
1. Authentification (e-mail/téléphone via Supabase Auth), avec nom et choix du rôle client ou prestataire
2. Catalogue par catégorie et sous-catégorie — **consultable sans compte**
3. Recherche et filtres : catégorie, quartier, budget, note, disponibilité à une date
4. Fiche prestataire (photos, tarifs, zone d'intervention, avis, badge vérifié)
5. Vérification de disponibilité à une date
6. Réservation (demande → confirmation)
7. Paiement de l'acompte (Wave / Orange Money)
8. Messagerie client ↔ prestataire et notifications
9. Avis après la prestation (note + commentaire)
10. Espace prestataire (profil, disponibilité, réservations reçues)
11. Splash, onboarding, mot de passe oublié, réglages

L'espace administrateur (validation des profils, gestion du catalogue,
modération des avis) est **reporté après la bêta** : d'ici là, la validation
des profils se fait directement en base par l'équipe.

Le compte n'est exigé qu'au moment de réserver : la découverte du catalogue et
la consultation des fiches restent ouvertes aux visiteurs.

## Ce qui est explicitement hors scope pour la version fin octobre
- ~~Acompte en ligne~~ : écarté le 16/10/2026, **réintégré au premier déploiement le 17/10/2026** à la
  demande de l'éditrice (contrat, article 3.4 et annexe A, partie 2 bis), avec l'agrégateur qu'elle
  choisira. Rien n'est développé : on attend l'agrégateur, le compte marchand, le taux et les règles
  de remboursement. D'ici là, le client règle le prestataire directement, et les textes disent qu'aucun
  paiement ne transite par la plateforme ; les clauses de l'acompte attendent dans
  `docs/legal/projets/paiement-acompte.md`.
- Statistiques de performance prestataire
- Abonnement / commission avancée
- Espace administrateur (reporté juste après la bêta)
- Règlement du solde en ligne (seul l'acompte passe par la plateforme)

## Tests de sécurité de la base
`supabase test db` (base locale, pgTAP) rejoue les règles d'accès dans des
transactions annulées : droits des rôles d'API, profils et fiches (rôle, statut,
badge, photos, coordonnées), réservations (délai de réponse, prestataire non
publié, limite de demandes, transitions, annulation), conversations, avis,
préférences de notifications. Fichiers : `supabase/tests/`. À lancer après chaque
migration ; un scénario d'attaque découvert s'y ajoute avant sa correction.

## Sécurité — acquis de l'audit du 23/09/2026
Rapport : `docs/audit-securite-2026-09-23.md`. Trois règles en sont sorties, à tenir pour
tout nouveau développement :
- **Ce que le serveur décide, le client ne l'envoie pas.** Délai de réponse, statut de
  paiement, badge vérifié, horodatages : imposés par trigger, jamais acceptés à l'insertion.
  Une politique d'insertion doit être aussi stricte que le trigger de mise à jour.
- **Toute colonne texte ou tableau a une borne en base.** Les limites Zod ne protègent que le
  formulaire ; l'API est joignable directement avec la clé publique.
- **Une donnée personnelle ne s'ouvre pas « par relation ».** La contrepartie d'une
  réservation voit un nom, pas une fiche de contact (`profils_contact` est privée).
Le badge vérifié retombe si le nom d'entreprise, le métier ou la région changent.

## Montée en charge — règles tenues depuis le 26/09/2026
- **Écouter ses conversations, pas la table des messages.** Une écoute temps réel sans
  filtre réveille chaque personne connectée à chaque message de la plateforme. La liste
  et les compteurs écoutent `conversations` filtrée sur `client_id` ou
  `prestataire_profil_id` ; seul un fil ouvert écoute `messages`, filtré sur sa
  conversation. L'activité d'une conversation est tenue par déclencheur.
- **Ce qui se résume se résume en base** : `mes_conversations()`, `nombre_non_lus()`,
  notes dans `prestataires_stats`. Pas de lecture de tous les messages pour en garder un.
- **Toute liste qui grandit avec le temps est paginée** : conversations (30), messages
  d'un fil (50), réservations (50, `mes_reservations()`), notifications (100).
- La recherche lit `recherche_texte` / `recherche_zone`, indexées en trigrammes.
- **Une table nouvelle reçoit ses droits explicitement**, dans la migration qui la crée : `grant`
  à `anon`, `authenticated` **et `service_role`** (fonctions serveur), selon ce qu'il faut. Depuis le
  30/10/2026, Supabase n'accorde plus rien d'office sur une table nouvelle de `public` (nouveaux
  projets, `supabase db reset`, CI). La migration `20261020120000_droits_explicites.sql` a fixé
  les droits de toutes les tables existantes tels qu'en production (local = production depuis le
  20/10/2026). Une vue `security_invoker` sur une table sans droit échoue.
- Test : `node scripts/test-temps-reel.mjs` (base locale, variables de `supabase status -o env`).

## Session web et comptes — depuis le 26/09/2026
- **La session web est en cookies HttpOnly.** Aucun `createBrowserClient` : le client du navigateur
  (`lib/supabase/client.ts`) reçoit un jeton d'accès d'une heure par `/api/session`. Tout ce qui écrit la
  session passe par une action serveur (`app/actions/compte.ts`) ; la connexion part du navigateur puis
  remet la session au serveur (`ouvrirSession`). Après un changement de session : `sessionChangee()`.
- **Limites de session du site** (Paramètres → Sécurité, `limites_session()`) : déconnexion après
  60 min d'inactivité (30 min dans /admin), durée maximale de 30 jours. Appliquées deux fois : par
  `proxy.ts` à chaque requête (cookies HttpOnly `presta-activite` et `presta-ouverture` ; la session est
  fermée côté serveur puis renvoi vers `/connexion?raison=inactivite|duree`), et dans la page.
  **L'ouverture se lit dans le jeton** (claim `amr`, signé par Supabase Auth,
  gardé au renouvellement, `lib/supabase/jeton.ts`), pas dans un cookie que l'on peut effacer ou
  réécrire (27/10/2026, revue PK-02) ; l'activité ne remonte jamais avant l'ouverture, et un cookie
  absent ou daté du futur ne vaut pas « à l'instant ». Limite : le cookie d'activité, lui, n'est pas
  signé ; contre un jeton volé, seul compte le réglage côté Supabase (Auth → Sessions, offre Pro).
  Tests : `e2e/audit/05-sessions.spec.ts` (SES-010, SES-011 vieillissent la connexion en base). Dans la page,
  `SurveillanceSession` (avertissement une minute avant, activité partagée entre onglets, signal
  `/api/activite` au plus une fois par minute). Ne comptent pas comme activité : le préchargement des
  liens et le renouvellement du jeton (`/api/session`) — sinon un onglet oublié resterait connecté.
- **Appareils connectés** (`mes_sessions()`, `fermer_une_session()`) : Mon compte sur le site,
  Réglages → Appareils connectés dans l'application ; l'appareil fermé perd l'accès dans l'heure.
  L'application garde sa session dans le trousseau (pas de limite d'inactivité, comme toute app).
- **Formulaires à mot de passe en `method="post"`** (connexion, inscription, mot de passe oublié,
  nouveau mot de passe) : envoyé avant que la page soit prête (connexion lente), un formulaire en GET
  mettait l'e-mail et le mot de passe dans l'adresse et l'historique. En POST, Next rend simplement la
  page de nouveau, rien ne fuit.
- **Changer son mot de passe** (réglage Supabase « Secure password change », actif en local) : si la
  session a plus de 24 h, le serveur refuse (`reauthentication_needed`) ; la page demande alors un code
  envoyé par e-mail (`reauthenticate()`), renvoyé avec le mot de passe (`nonce`). Une session récente —
  celle d'un lien « mot de passe oublié » — s'en passe. Site : `/nouveau-mot-de-passe`
  (`changerMotDePasse`, `envoyerCodeMotDePasse`) ; application : `NouveauMotDePasseScreen`. Test :
  `e2e/motdepasse.spec.ts` (session vieillie en base locale, code lu dans Mailpit).
- **Redirections du site** (`e2e/redirections.spec.ts`) :
  - sans adresse de retour, on arrive sur **l'accueil** (`destinationSure`, repli `/`) ; avec, sur la page
    voulue, paramètres compris. Les pages réservées renvoient vers `/connexion?retour=…` : côté serveur
    par `versConnexion()` (le proxy transmet l'adresse dans `x-chemin`), côté navigateur par `Connecte` ;
  - déjà connecté, `/connexion` et `/inscription` mènent directement à la destination ;
  - `/espace/*` : sans session, la connexion ; compte client, « Devenir prestataire » (layout serveur) ;
  - mot de passe oublié : le retour suit tout le parcours (lien de connexion ou « Mot de passe » de Mon
    compte → e-mail → `/nouveau-mot-de-passe?retour=…`) ; une fois changé, une confirmation, puis la
    page d'origine (« Aller à l'accueil », « Retour à mon compte » ou « Continuer ») ;
  - lien d'e-mail qui n'ouvre pas de session (`/auth/callback`) : mot de passe oublié →
    `/mot-de-passe-oublie?erreur=lien` ; confirmation d'adresse → `/connexion?raison=confirmee` (code
    reçu : l'adresse est confirmée, mais l'inscription faite dans le navigateur n'a pas gardé son
    vérificateur PKCE) ou `raison=lien` (déjà servi, expiré).
  En local, `config.toml` autorise les retours vers les sites de développement (3100) et de test (3300).
- **Mobile en PKCE** (`flowType: 'pkce'`) : un lien e-mail ne s'échange que sur l'appareil demandeur.
- **Changer d'adresse e-mail** (07/10/2026, ANO-042) : Mon compte (site, action `changerAdresse`) et
  Réglages → Adresse e-mail (appli), **mot de passe actuel exigé** (vérifié sur une session à part,
  CAPTCHA compris, aussitôt refermée), puis liens vers l'ancienne et la nouvelle adresse, qui
  reviennent sur `/compte?adresse=confirmee`. Constat local : Supabase Auth v2.197 valide le
  changement dès le premier lien, même avec « Secure email change » (`double_confirm_changes`) —
  d'où le mot de passe. Modèle `supabase/templates/email_change.html` (« Change Email Address ») à
  coller dans le tableau de bord. Test : `e2e/adresse.spec.ts`.
- **Suppression de compte** : fonction Supabase `supprimer-compte` (clé de service côté serveur). Sans
  réservation : suppression ; avec historique : anonymisation ; réservation en cours : refus (409).
  Déploiement : `supabase functions deploy supprimer-compte`. Test local : `supabase functions serve`
  puis `node scripts/test-compte.mjs`.

## Espace administrateur — depuis le 01/10/2026
Documentation : `docs/admin/` (architecture, RBAC, modules, sécurité, journal, plan de tests).
- **Toute donnée ou action d'admin passe par une fonction `admin_*`** qui commence par
  `exiger('permission')`. Jamais de lecture directe de table depuis l'interface admin, jamais de clé
  de service dans le navigateur (actions d'authentification : fonction `admin-actions`).
- **Toute action qui change quelque chose appelle `journaliser()`** ; le journal est inaltérable.
- L'équipe = `admin_membres` (pas `profils.role`). Rôles et permissions en base, refus par défaut.
- Ne rien inventer : un module ou un indicateur sans données réelles n'est pas affiché, ou dit
  « Pas encore disponible ».
- Saisies (admin comme utilisateurs) : schéma de `@presta/schemas` avant l'envoi (`raisonAdmin`
  dans `Confirmation`, `signalement`, `nouveauLitige`…) ; la base refait les contrôles.
- Paramètres : une règle métier lit sa valeur par `parametre_entier(clé, défaut)`. Cette fonction
  reste exécutable par `anon` et `authenticated` : des déclencheurs aux droits de l'utilisateur
  l'appellent (sans ce droit, plus aucune demande de réservation ne passe).
  **Seul le Super Admin les modifie** (07/10/2026) : `settings.write` n'appartient qu'à son rôle,
  contrainte `parametres_super_admin_seul` comprise ; l'Admin les lit (« Lecture seule »).
- Litiges : fil propre (`litige_messages`), jamais la conversation privée des parties ; les notes
  internes ne sortent pas vers les parties ; un « remboursement proposé » est consigné, pas payé.
- Une nouvelle fonction appelée par une règle d'accès ou un déclencheur *invoker* doit être
  exécutable par le rôle qui déclenche : le vérifier par un test (`scripts/test-admin.mjs`).
- Performance : liste paginée côté serveur, triée sur une colonne indexée ; jamais de sous-requête
  corrélée par jour, catégorie ou région (agrégats groupés en un passage). Mesurer avec
  `scripts/perf-admin.sql` (base locale, volume réaliste, transaction annulée).
- Droits : `anon` n'écrit dans aucune table et aucun rôle d'API n'a `TRUNCATE` ; les invariants de
  la base sont vérifiés par `python3 scripts/audit-securite.py`.
- Tests : `node scripts/test-admin.mjs` et `pnpm --filter web test:e2e` (base locale ; arrêter le
  serveur de développement avant, Next refuse deux `next dev` sur le même projet).
- **Second facteur de l'équipe** (07/10/2026, ANO-010) : `a_la_permission()` et `is_admin()` exigent
  une session `aal2` (code TOTP d'une application d'authentification) ; sans elle, aucune
  permission, et `admin_moi()` dit `second_facteur` : `a_configurer`, `a_verifier` ou `valide`.
  Site : l'écran « Second facteur » remplace l'administration (QR code à la première fois, code
  ensuite ; actions serveur `app/actions/second-facteur.ts`). Appli : Profil → Équipe → Second
  facteur (le code ; la configuration se fait sur le site). `admin-actions` refuse un jeton qui
  n'est pas `aal2`. Téléphone perdu : un Super Admin retire le facteur (Administrateurs →
  « Retirer », raison au journal). Il faut le TOTP activé dans Supabase (Authentication →
  Multi-Factor) **avant** de pousser la migration, sinon l'équipe ne peut plus entrer. Tests :
  comptes d'équipe avec facteur (`scripts/totp.mjs`, `e2e/totp.ts`), `supabase/tests/19`.
- **Conservation** (17/10/2026, ANO-041, migration `20261017120000`) : tâche quotidienne
  `conservation` (`purger_donnees_conservees()`) — notifications, signalements traités, litiges
  clos (pièces mises dans `fichiers_a_effacer`), demandes sur les données traitées. Durées dans
  Paramètres → Confidentialité (`conservation.*`), à caler sur la politique validée. Pas encore de
  purge des réservations (un avis y est lié en cascade) ni du journal (inaltérable) : à décider
  avant 2029. La supervision signale aussi une **tâche planifiée en échec** (MON-02, type `tache`).
  Incident : `docs/exploitation/incident.md`. **CI** : `.github/workflows/ci.yml` (contrôles rapides
  à chaque push ; base, E2E et audit sur pull request, le lundi ou à la demande).
- **Supervision** (07/10/2026, ANO-014) : erreurs du site (navigateur : `instrumentation-client.ts`,
  serveur : `instrumentation.ts`) et de l'appli (`lib/remontee.ts`) vers `signaler_erreur()`, qui
  masque e-mails, numéros, identifiants et jetons et borne les rafales ; table
  `erreurs_applicatives` (30 jours, ni IP ni contenu saisi). Tâche `supervision` (15 min) : e-mail
  aux Super Admins sur pic d'erreurs (paramètre `supervision.seuil_erreurs_heure`), erreur
  nouvelle, refus de permission en série, changement dans l'équipe, réinitialisations ou comptes
  multiples suspects ; une même alerte au plus toutes les 6 h. Page Administration → Supervision
  (`security.read`). Aucun nouveau sous-traitant.
  La page dit aussi si la clé Resend est posée dans Vault (jamais sa valeur), combien d'e-mails
  sont partis et ce que Resend en a dit (`etat_emails`, 08/10/2026) : sans clé, rien ne part,
  alertes comprises, et rien d'autre ne le signale.
- **Erreurs imprévues** (25/10/2026) : jamais de message technique à l'écran, toujours une phrase
  traduite et de quoi réessayer ; le détail part à la Supervision. Appli : `FiletErreur` autour de
  la navigation (un écran qui plante ne ferme plus l'appli). Site : `(site)/error.tsx` (aussi pour
  l'admin) et `global-error.tsx` (mise en page racine), bouton `retry()` — pas `reset()`, qui
  réaffiche sans recharger les données. Fonctions serveur : toute panne répond `{ erreur }` en JSON et
  s'écrit dans leurs journaux (`console.error`, tableau de bord → Edge Functions → Logs) ;
  `connexion-telephone` répond 503 `serveur` si Supabase Auth est en panne (pas « identifiants »).

## Non négociables sécurité
- RLS activée sur toute nouvelle table, sans exception, dès la migration qui la crée.
- Toute entrée utilisateur validée par un schéma Zod avant d'atteindre la base.
- Le badge « vérifié » n'est modifiable que par l'équipe (service_role ou rôle admin), jamais par le prestataire lui-même.
- Un utilisateur ne peut pas changer son propre rôle ; seul un admin le peut.
- Aucune donnée bancaire stockée côté application — uniquement des références de transaction Wave/Orange Money.
- Aucun secret, clé API ou token dans le code versionné.

## Adresse du client (D4, 28/10/2026)
L'adresse précise n'est lisible du prestataire qu'**après confirmation**, ou plus tôt si le client la
partage (`partage_adresse`). Elle vit dans `reservations_adresses` (RLS, aucune écriture par l'API) ;
`reservations.lieu` porte la **zone** avant confirmation et reprend l'adresse à la confirmation (builds
anciennes comprises). Les réponses « lieu » des modèles en sont retirées. Lecture :
`adresse_reservation(id)`. Détail et reprise des données : `docs/product/08-d4-adresse.md`.
Série : une seule adresse, sur la première date ; le droit du prestataire se juge sur la date consultée
(revue du 28/10/2026, PK-10, PK-14).

## Report, verrous et fuseau (revue du 28/10/2026, hotfix PK-10 à PK-16)
Détail : `docs/product/09-hotfix-revue-2026-10-28.md`.
- **Ordre des verrous** pour toute fonction qui touche une réservation ou une série : proposition de
  report → lignes de la série par rang croissant (la première d'abord ; une réservation seule : sa
  ligne) → verrou du prestataire `presta-reservations:<id>`. C'est l'ordre de la confirmation (mise à
  jour du statut par l'API) ; un autre ordre peut interbloquer. Interblocage résiduel rendu en hint
  `reessayer`. Test : `node scripts/test-concurrence-reports.mjs` (base locale).
- **Déplacer plusieurs dates** : tout déplacer, puis vérifier chaque créneau (jamais l'un après
  l'autre contre l'état courant) ; une acceptation refait tous les contrôles de la proposition.
- **Jour métier = Dakar** : jamais `current_date` nu dans une fonction sans `set timezone = 'Africa/Dakar'`
  (ou `(now() at time zone 'Africa/Dakar')::date`). Un `create or replace` doit reprendre le
  `set timezone` de la fonction qu'il remplace (`supabase/tests/38` le vérifie).

## Audit fonctionnel (27/10/2026)
`docs/product/` : inventaire vérifié dans le code (01), parcours (02), roadmap P0 / P1 / P2 et décisions
en attente D1 à D5 (03), plan (04), validation (05).

## État d'avancement
Voir le projet Jira **SCRUM** (omzosonko.atlassian.net) : épiques par phase,
sprints hebdomadaires alignés sur le planning client.
