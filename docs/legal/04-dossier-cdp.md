# Dossier de formalités auprès de la CDP

> **Document de préparation.** Il rassemble ce que la Commission de protection des données
> personnelles (CDP) demande pour déclarer les traitements de Presta Konnect. Les formulaires
> officiels sont ceux de la CDP (cdp.sn) : les reprendre à la date du dépôt, ils priment sur
> ce document. Le régime applicable à chaque traitement est à **confirmer avec la CDP et
> l'avocat**. Mis à jour le 5 novembre 2026, avec la version 0.5 des textes
> (`docs/legal/01` à `03` et `06`, date retenue : 5 novembre 2026 ; `publication-0.5.md`).

## 1. Pourquoi, et quand

La loi n° 2008-12 du 25 janvier 2008 impose une **formalité préalable** à tout traitement de
données personnelles : une **déclaration** dans le cas général, une **demande
d'autorisation** pour certains traitements plus sensibles. Elle doit être accomplie **avant**
la mise en service. Tant que la bêta reste limitée à l'équipe et à des testeurs informés,
l'exposition est faible ; l'ouverture au public doit attendre le récépissé.

Le délai d'instruction n'étant pas maîtrisé, **déposer dès que les informations de
l'entreprise sont réunies** (section 6).

**État factuel au 5 novembre 2026** :

| Point | État | Source |
|---|---|---|
| Déclaration des traitements à la CDP | **En cours** | Éditrice, 05/11/2026 |
| Demande d'autorisation (T3, transferts) | **En cours** | Éditrice, 05/11/2026 |
| Site prestakonnect.com | Ouvert au public, référencement ouvert depuis le 12/10/2026 ; hébergé chez Netlify depuis le 03/11/2026 | `CLAUDE.md`, `docs/exploitation/netlify-production.md` |
| Applications | iOS : build 29 en **TestFlight interne**, sans groupe externe ni lien public ; installation par chaque testeur et diffusion Android Play non établies | Lecture App Store Connect du 05/11/2026 à 20 h 41 (revue Codex, `verification-bilan-mvp/`) |
| Inscriptions réelles | Possibles sur le site et dans les applications | Fonctionnement actuel |
| NINEA, RCCM, adresse de l'éditrice | Fournis par l'éditrice le 05/11/2026 (proposition 0.5) | Sa version Word |

> **À arbitrer par l'avocat** : les traitements fonctionnent déjà (site public, inscriptions
> ouvertes) alors que la formalité devait les précéder. Conséquences sur l'exploitation (continuer,
> limiter les inscriptions, repasser le site en construction jusqu'au récépissé), calendrier de
> dépôt, et rédaction de la politique sur ce point (la proposition 0.5 dit que les formalités sont
> en cours).

## 2. Régime proposé, traitement par traitement

| Traitement | Régime proposé | Pourquoi |
|---|---|---|
| T1 à T11 (section 3), sauf T3 | **Déclaration** | Gestion de clientèle et de service, sans donnée sensible |
| **T3 — Vérification des prestataires** | **Demande d'autorisation**, à confirmer | Copie de pièces d'identité portant un **numéro d'identification national**, et photo de la personne tenant sa pièce, conservées le seul temps du contrôle (effacées à la validation, 30 jours au plus) ; la photo est examinée à l'œil, sans traitement biométrique. La loi soumet à autorisation les traitements portant sur un identifiant national : **demander à la CDP si un examen sans conservation relève encore de l'autorisation** |
| **Transferts hors du Sénégal** (section 4) | **Autorisation de transfert**, à confirmer | Base et e-mails dans l'Union européenne ; site servi par Netlify (fonctions aux États-Unis) ; notifications et anti-robot par des services américains |
| **T13 — Mesure d'audience du site** | **Déclaration**, au moment de l'activation (décidée, au consentement ; inactive) | À déclarer avant l'activation, avec l'outil réellement livré (voir T13) |

> **Question à poser à la CDP** : un dépôt unique couvrant l'ensemble (déclaration avec volet
> autorisation pour T3 et les transferts), ou des dossiers séparés.

## 3. Registre des traitements

Responsable pour tous : Khady Drame, entreprise individuelle « Presta Konnect », NINEA [NUMÉRO]. Service chargé de l'exercice des
droits : [donnees@prestakonnect.com]. Aucune donnée sensible au sens de la loi (santé,
opinions, origine, vie sexuelle, infractions) n'est demandée ; un champ libre (message,
présentation) peut en contenir si une personne l'y écrit d'elle-même.

### T1 — Comptes et authentification

- **Finalité** : créer et gérer les comptes, authentifier, sécuriser l'accès.
- **Personnes** : utilisateurs (clients, prestataires), membres de l'équipe.
- **Données** : nom complet, adresse électronique, empreinte du mot de passe, rôle, langue,
  téléphone portable (obligatoire depuis le 17/10/2026 ; identifiant de connexion avec le mot de
  passe, un compte par numéro), prénom, nom, nom d'affichage, présentation, ville, région, photo
  de profil et bannière (facultatifs), statut du compte et motif, dates de création et de dernière
  connexion ; historique des changements de numéro (date, origine, numéros masqués), lisible par
  la seule personne, [12] mois.
- **Destinataires** : la personne ; l'équipe (assistance, modération) ; Supabase
  (hébergement), Resend (e-mails de compte) ; Cloudflare (vérification anti-robot à
  l'inscription, à la connexion et à la réinitialisation : adresse IP et caractéristiques
  techniques du navigateur ou du téléphone, États-Unis).
- **Durée** : durée du compte ; effacement ou anonymisation à la suppression.
- **Fondement** : exécution du contrat.

### T2 — Fiches prestataires et catalogue

- **Finalité** : publier les fiches, les prestations et les disponibilités ; recherche.
- **Personnes** : prestataires.
- **Données** : nom d'entreprise, métier, présentation, région, ville, quartier, zones,
  tarifs, prestations, photos, horaires et jours de fermeture, note moyenne.
- **Destinataires** : public (fiches vérifiées) ; Supabase, Netlify et Vercel (hébergement du site).
- **Durée** : tant que la fiche est publiée ou que le compte existe.
- **Fondement** : exécution du contrat.

### T3 — Vérification des prestataires

- **Finalité** : contrôler l'identité et l'activité d'un prestataire avant de publier sa
  fiche (mention « vérifié »).
- **Personnes** : prestataires.
- **Données** : pièce d'identité recto et verso (dont numéro, photo, date de naissance),
  justificatif NINEA ou RCCM, photos de réalisations, décision et motif ; NINEA et numéro
  RCCM saisis (lisibles par l'équipe seule ; un NINEA ou RCCM vérifié ouvrira l'acompte en
  ligne, voir T12) ; photo du prestataire tenant sa pièce (examinée à l'œil, sans traitement
  biométrique) ; nature de la pièce, indiquée par le prestataire ; attestation du contrôle
  (mode : document, téléphone ou appel vidéo sans enregistrement ; type de pièce ; date ;
  membre de l'équipe).
- **Destinataires** : l'équipe habilitée (permission dédiée) ; chaque consultation d'une pièce
  est journalisée. Stockage privé chez Supabase, accès par lien signé de courte durée (une
  minute pour l'équipe).
- **Durée** : les pièces d'identité, la photo avec la pièce et le justificatif NINEA / RCCM
  sont **effacés dès la validation** du dossier (une demande de correction ne les efface pas),
  et au plus tard **30 jours** après leur dépôt (tâche quotidienne) ;
  la décision et l'attestation sont conservées. Sauvegardes techniques : environ 7 jours
  supplémentaires. NINEA et RCCM saisis : tant que le compte existe.
- **Fondement** : exécution du contrat (condition de publication prévue par les CGU).
- **Mesures propres** : stockage privé, permission spécifique, journal des consultations,
  aucune reconnaissance faciale, aucun partage, effacement des pièces après le contrôle
  (minimisation : aucun stock de pièces d'identité).

### T4 — Demandes, devis et réservations

- **Finalité** : transmettre les demandes, établir les devis, confirmer les réservations,
  clôturer les prestations.
- **Personnes** : clients, prestataires.
- **Données** : créneau, lieu de la prestation, nombre de personnes, réponses aux questions du
  métier, options, message, devis (postes, total, validité), statuts et échéances.
- **Destinataires** : les deux parties ; l'équipe (suivi, litiges) ; Supabase.
- **Historique et clôture** (06/10/2026) : chaque étape horodatée, avec son auteur et, pour une
  action faite depuis les Services, l'adresse IP, le navigateur et l'identifiant de session ;
  chaînage par empreintes SHA-256 ; dossier de clôture figé (sans contenu des messages). Les
  parties voient les étapes sans adresse IP ; l'équipe habilitée (permission de lecture des
  réservations) voit l'ensemble. Durée proposée : [3] ans après la clôture.
- **Durée proposée** : [3] ans après la prestation (preuve) ; anonymisation à la suppression
  du compte.
- **Fondement** : exécution du contrat.

### T5 — Conversations et pièces jointes

- **Finalité** : permettre aux parties d'échanger avant et pendant une prestation.
- **Personnes** : clients, prestataires.
- **Données** : messages, photos, vidéos, documents PDF, accusés de lecture ; personnes
  bloquées (auteur, personne bloquée, date). **Coordonnées masquées** (09/10/2026) : tant
  qu'aucune réservation n'est confirmée, les coordonnées écrites sont remplacées par
  « [coordonnées masquées] » sans que le texte d'origine soit gardé ; chaque masquage est noté
  sans texte (auteur, conversation, source, date), et l'équipe n'en voit que le nombre par
  personne (lutte contre le contournement de la plateforme).
- **Destinataires** : les deux participants seulement. L'équipe voit le seul message qui lui
  est signalé ; l'export d'une personne pour sa propre demande d'accès comprend les messages
  qu'elle a écrits. Stockage privé, liens signés d'une heure. Un blocage n'est visible que de
  son auteur : la personne bloquée n'en est pas avertie.
- **Durée proposée** : [3] ans après la dernière prestation entre les parties.
- **Fondement** : exécution du contrat.

### T6 — Avis

- **Finalité** : publier les avis sur les prestations réalisées, les modérer.
- **Données** : note, commentaire, prénom et initiales de l'auteur, date ; masquage et motif.
- **Destinataires** : public (prénom et initiales seulement) ; l'équipe (modération).
- **Durée** : tant que la fiche existe.
- **Fondement** : exécution du contrat.

### T7 — Notifications

- **Finalité** : prévenir les utilisateurs de ce qui concerne leurs réservations et messages,
  dans l'application, par notification et par e-mail (nouvelle demande, réservation
  confirmée, rappel la veille).
- **Données** : notifications (titre, texte), identifiants de notification des appareils et
  plateforme, journal des envois sans le texte ; e-mails de réservation (nom de
  l'interlocuteur, prestation, date, lieu, prix), journal des e-mails sans l'adresse ni le
  texte.
- **Destinataires** : la personne ; Expo, Apple, Google pour l'acheminement des
  notifications (États-Unis) ; Resend pour les e-mails (Irlande).
- **Durée proposée** : notifications [12] mois ; identifiants jusqu'à la déconnexion ou
  l'invalidité de l'appareil.
- **Fondement** : exécution du contrat.

### T8 — Signalements et modération

- **Finalité** : traiter les signalements de fiches, d'avis, de messages et de profils.
- **Données** : auteur, cible, motif, précisions, extrait du contenu signalé, décision.
- **Destinataires** : l'équipe habilitée.
- **Durée proposée** : [3] ans après la clôture.
- **Fondement** : exécution du contrat ; sécurité des Services.

### T9 — Litiges

- **Finalité** : examiner les différends entre clients et prestataires.
- **Données** : réservation concernée, motif, description, échanges, preuves (photos, PDF),
  notes internes de l'équipe, décision, remboursement proposé.
- **Destinataires** : les deux parties (hors notes internes) ; l'équipe habilitée.
- **Durée proposée** : [3] ans après la clôture.
- **Fondement** : exécution du contrat.

### T10 — Exercice des droits

- **Finalité** : recevoir, suivre et traiter les demandes d'accès, de rectification,
  d'effacement et d'opposition, dans un délai de 30 jours.
- **Données** : identité et adresse du demandeur, type de demande, échéance, réponse, copie
  des données exportées.
- **Destinataires** : l'équipe habilitée.
- **Durée proposée** : [3] ans après la réponse.
- **Fondement** : obligation légale.

### T11 — Sécurité et journal de l'équipe

- **Finalité** : tracer les actions de l'équipe, détecter les abus, assurer la sécurité.
- **Personnes** : membres de l'équipe ; personnes concernées par leurs actions.
- **Données** : auteur, rôle, action, ressource, avant/après, motif, résultat, adresse IP,
  navigateur.
- **Destinataires** : l'équipe dirigeante (Super Admin).
- **Durée proposée** : [3] ans.
- **Fondement** : obligation de sécurité du responsable du traitement.
- **Second facteur de l'équipe** (07/10/2026) : la clé du code d'authentification de chaque
  membre est conservée par Supabase, liée à son compte, jusqu'à son retrait.
- **Erreurs techniques** (07/10/2026) : message d'erreur, page ou écran, version, type
  d'appareil, compte connecté le cas échéant ; ni IP ni contenu saisi, e-mails, numéros,
  identifiants et jetons masqués. 30 jours. Alertes par e-mail aux Super Admins (pics
  d'erreurs, refus de permission en série, changements dans l'équipe, réinitialisations ou
  connexions suspectes), sans adresse e-mail ni IP dans le message.

### T12 — Paiement de l'acompte *(à venir, non déclaré)*

Projet : `projets/paiement-acompte.md` (acompte de 40 %, payé par l'agrégateur de Presta Konnect,
PayDunya ou PayTech ; commission de 10 % du prix convenu — décisions de l'éditrice du 05/11/2026). À déclarer (ou à ajouter par modification) à
l'ouverture du paiement : références de transaction, montants, statuts ; aucune donnée bancaire
conservée ; destinataire : [AGRÉGATEUR, PAYS] ; durée comptable de 10 ans.

### T13 — Mesure d'audience et de performance du site *(activation décidée, pas encore active)*

Décision de l'éditrice (05/11/2026) : activée au choix du visiteur (bandeau, cookie
`consentement` ; GPC et « Ne pas me pister » valent refus). Outils : Vercel Web Analytics et Speed
Insights (adresse réduite à son modèle, provenance, pays / région / ville déduits de l'IP, type
d'appareil et de connexion, temps de chargement ; empreinte de visite de 24 heures, sans cookie).
Ils ne fonctionnent que si Vercel sert le site (pas chez Netlify). Fondement : consentement.
Destinataire : Vercel Inc. (États-Unis). Durée : [À CONFIRMER, DPA Vercel]. Conditions :
`projets/mesure-audience.md`.

## 4. Sous-traitants et transferts

| Sous-traitant (entité contractante) | Siège | Rôle | Pays des données | Garantie à joindre |
|---|---|---|---|---|
| **Supabase Pte. Ltd.** (pas « Supabase Inc. », sauf achat par AWS Marketplace) | 65 Chulia Street #38-02/03, OCBC Centre, Singapour 049513 | Base, authentification, fichiers | Allemagne (AWS Francfort, région `eu-central-1` du projet) | DPA Supabase |
| **Netlify, Inc.** | 101 2nd Street, San Francisco, CA 94105, États-Unis | Hébergement du site (toutes les requêtes : adresse IP, pages, cookies du site, formulaires) | Fonctions aux États-Unis : région `us-east-2` (Ohio) dans la configuration du site, lue le 05/11/2026 ; réseau de diffusion mondial. Changer de région demande l'offre Pro | DPA Netlify |
| **Vercel Inc.** | 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis | Second hébergeur du site (projet conservé, peut servir le site à la place de Netlify : mêmes données) | Société aux États-Unis ; fonctions réglées à Francfort (`apps/web/vercel.json`, `fra1`) quand il sert le site ; réseau de diffusion mondial | DPA Vercel |
| **Plus Five Five, Inc.** (Resend) | [ADRESSE : non publiée dans ses conditions] , États-Unis | E-mails de compte et de réservation | Irlande (région d'envoi `eu-west-1` choisie) ; société américaine | DPA Resend |
| IONOS SE | Elgendorfer Str. 57, 56410 Montabaur, Allemagne | Nom de domaine, messagerie contact@ | Union européenne | Contrat de sous-traitance IONOS |
| Cloudflare, Inc. | 101 Townsend St., San Francisco, CA 94107, États-Unis | Vérification anti-robot (Turnstile) ; protection du stockage Supabase (`__cf_bm`) | États-Unis (réseau mondial) | DPA Cloudflare |
| 650 Industries, Inc. (Expo) | 624 University Ave FL1, Palo Alto, CA 94301, États-Unis (adresse des avis de droit d'auteur ; litiges : PO Box 205, Burlingame, CA 94011) | Acheminement des notifications | États-Unis | DPA Expo |
| Apple Inc., Google LLC | — | Notifications, distribution des applications | États-Unis | Conditions des développeurs |

Vérification des entités et sièges le 5 novembre 2026, sur les pages officielles : conditions de
Supabase (supabase.com/terms, art. 1(j)) et sa politique (supabase.com/privacy : « Supabase Pte.
Ltd. is the data controller ») ; politique de Netlify (netlify.com/privacy : « Netlify, Inc. », sans pays de traitement nommé)
et sa documentation des fonctions (région par défaut des nouveaux sites : Ohio ; choix de la
région réservé aux offres Pro et Enterprise) ; configuration du site `presta-konnect` lue par
l'API de Netlify (`functions_region: us-east-2`), en lecture seule ;
conditions de Resend (resend.com/legal/terms-of-service, art. 1, sans adresse) ; conditions
d'Expo (expo.dev/terms) ; politique de Cloudflare (cloudflare.com/privacypolicy) ; mentions
d'IONOS (ionos.de/impressum). Les DPA eux-mêmes sont à télécharger depuis les comptes (section 6).

> **Conséquence** : la proposition 0.5 nomme Supabase Pte. Ltd. et Plus Five Five, Inc. (Resend) ;
> les textes applicables 0.4 disent « Supabase Inc. » et « Resend ». À faire confirmer par
> l'avocat avec les contrats réellement acceptés dans les tableaux de bord.

Données transférées vers les États-Unis : l'identifiant de notification de l'appareil, le nom
de l'expéditeur et le début du message (140 caractères au plus) ; pour la vérification
anti-robot, l'adresse IP et les caractéristiques techniques du navigateur ou du téléphone.
Site : chaque requête passe par Netlify (États-Unis), dont les cookies de session et l'adresse IP ;
aucun pays de traitement n'est garanti au-delà de la région configurée.

> **Écart avec les textes en ligne** : la politique 0.4 publiée annonce Vercel à Francfort et des
> données dans l'Union européenne. Depuis le 03/11/2026, le site est chez Netlify et ses fonctions
> s'exécutent aux États-Unis. **Corrigé le 05/11/2026** dans les textes 0.4 (mentions légales,
> politique, sections 5 et 6 ; correction factuelle, version inchangée, sans nouvelle acceptation)
> et dans la version 0.5 ; en ligne au prochain déploiement du site.
>
> Vercel Inc. reste cité comme second hébergeur (décision du 05/11/2026) : son projet est conservé
> pour le retour arrière (`docs/exploitation/netlify-production.md`) et peut servir le site.

## 5. Mesures de sécurité (à décrire dans le formulaire)

- Chiffrement des échanges (HTTPS) ; hébergement dans des centres de données certifiés.
- Contrôle d'accès dans la base (Row Level Security) sur chaque table : une personne n'obtient
  que ses données ; tests automatisés de ces règles.
- Équipe : rôles et permissions, refus par défaut, second facteur exigé (code d'une
  application d'authentification), journal inaltérable, clé de service jamais exposée aux
  navigateurs.
- Supervision : erreurs du site et de l'application regroupées, alertes de sécurité par e-mail
  à la direction.
- Fichiers privés (conversations, vérification, litiges) : accès par liens signés de courte
  durée.
- Mots de passe en empreinte ; sessions dans le trousseau sécurisé des téléphones et en
  cookies inaccessibles aux scripts sur le site.
- Audit de sécurité du 23 septembre 2026, constats corrigés et documentés.
- Procédure de notification des violations : information de la CDP et des personnes
  concernées sans délai.

## 6. Pièces et informations à réunir

- [x] NINEA (013461231) et RCCM (SN.DKR.2026.A.38775), donnés par l'éditrice le 05/11/2026 ;
      pièces justificatives à joindre.
- [ ] Pièce d'identité de Khady Drame, qui exploite l'entreprise et répond des traitements.
- [x] Contact pour les droits : contact@prestakonnect.com (choix de l'éditrice, 05/11/2026 ; plus
      d'adresse donnees@ à créer).
- [x] Correspondant à la protection des données : non désigné (éditrice, 05/11/2026).
- [ ] Politique de confidentialité validée (document 03).
- [ ] Accords de traitement des sous-traitants (section 4), téléchargés depuis leurs comptes.
- [ ] Schéma des flux de données (application, site, base, notifications, e-mails).
- [ ] Durées de conservation arrêtées (sections 3 et 7 de la politique).

## 7. Ce qui reste à faire côté technique

Ces engagements figurent dans la politique ; ils doivent être tenus par le code avant
l'ouverture au public :

Fait (état au 05/11/2026) :

- **Pièces de vérification** effacées à la validation, au plus tard 30 jours après le dépôt
  (tâche quotidienne, 13/10/2026).
- **Purge quotidienne** (17/10/2026) des notifications, signalements traités, litiges clos,
  demandes sur les données traitées et historique des numéros, selon les durées réglées dans
  l'administration (Paramètres → Confidentialité) : il suffit d'y reporter les durées arrêtées.
- **Version des CGU acceptée** enregistrée à l'inscription, avec sa date.
- Module « Données personnelles » de l'administration (file des demandes, échéance de 30 jours).
- **Adresse du client** (D4) : avant confirmation, le prestataire n'en lit que la zone. Vérifié sur
  la **base locale** par `supabase/tests/34_adresse_privee.test.sql` et
  `39_adresse_balayage.test.sql` (05/11/2026) : les 28 tables et vues de `public` lisibles par
  `authenticated`, lues sous les règles du prestataire (une lecture en erreur fait échouer le
  test), quatre fonctions de lecture (`mes_reservations`, `mes_conversations`, `mon_activite`,
  `historique_reservation`) et `adresse_reservation`. Les autres fonctions ne sont pas appelées ;
  la production n'est pas vérifiée par ces tests.

Reste à faire :

1. **Purge ou anonymisation** des réservations, conversations, historiques et du journal de
   l'équipe au-delà de 3 ans (un avis y est rattaché : à décider avant les premières échéances, en 2029).
2. Acceptation des conditions : la base enregistre la version qu'envoie le client à
   l'inscription, sans lien vérifié avec le texte présenté ; mécanisme proposé dans
   `publication-0.5.md` (sans migration à ce stade).
