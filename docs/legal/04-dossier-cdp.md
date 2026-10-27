# Dossier de formalités auprès de la CDP

> **Document de préparation.** Il rassemble ce que la Commission de protection des données
> personnelles (CDP) demande pour déclarer les traitements de Presta Konnect. Les formulaires
> officiels sont ceux de la CDP (cdp.sn) : les reprendre à la date du dépôt, ils priment sur
> ce document. Le régime applicable à chaque traitement est à **confirmer avec la CDP et
> l'avocat**. Version 0.4 — 27 octobre 2026.

## 1. Pourquoi, et quand

La loi n° 2008-12 du 25 janvier 2008 impose une **formalité préalable** à tout traitement de
données personnelles : une **déclaration** dans le cas général, une **demande
d'autorisation** pour certains traitements plus sensibles. Elle doit être accomplie **avant**
la mise en service. Tant que la bêta reste limitée à l'équipe et à des testeurs informés,
l'exposition est faible ; l'ouverture au public doit attendre le récépissé.

Le délai d'instruction n'étant pas maîtrisé, **déposer dès que les informations de
l'entreprise sont réunies** (section 6).

## 2. Régime proposé, traitement par traitement

| Traitement | Régime proposé | Pourquoi |
|---|---|---|
| T1 à T11 (section 3), sauf T3 | **Déclaration** | Gestion de clientèle et de service, sans donnée sensible |
| **T3 — Vérification des prestataires** | **Demande d'autorisation**, à confirmer | Copie de pièces d'identité portant un **numéro d'identification national**, et photo de la personne tenant sa pièce, conservées le seul temps du contrôle (effacées à la validation, 30 jours au plus) ; la photo est examinée à l'œil, sans traitement biométrique. La loi soumet à autorisation les traitements portant sur un identifiant national : **demander à la CDP si un examen sans conservation relève encore de l'autorisation** |
| **Transferts hors du Sénégal** (section 4) | **Autorisation de transfert**, à confirmer | Hébergement dans l'Union européenne ; notifications par des services américains |
| **T13 — Mesure d'audience du site** | **Déclaration**, à confirmer | Statistiques de fréquentation et de rapidité, sans cookie ; fondement à trancher avant activation (voir T13) |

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
- **Destinataires** : public (fiches vérifiées) ; Supabase, Vercel.
- **Durée** : tant que la fiche est publiée ou que le compte existe.
- **Fondement** : exécution du contrat.

### T3 — Vérification des prestataires

- **Finalité** : contrôler l'identité et l'activité d'un prestataire avant de publier sa
  fiche (mention « vérifié »).
- **Personnes** : prestataires.
- **Données** : pièce d'identité recto et verso (dont numéro, photo, date de naissance),
  justificatif NINEA ou RCCM, photos de réalisations, décision et motif ; NINEA et numéro
  RCCM saisis (lisibles par l'équipe seule ; un NINEA ou RCCM vérifié ouvre l'acompte en
  ligne) ; photo du prestataire tenant sa pièce (examinée à l'œil, sans traitement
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

### T12 — Paiement de l'acompte *(à venir)*

À ajouter à l'ouverture du paiement en ligne : références de transaction Wave / Orange Money,
montants, statuts ; aucune donnée bancaire conservée ; durée comptable de [10] ans.

### T13 — Mesure d'audience et de performance du site *(prête, inactive)*

- **Finalité** : connaître la fréquentation des pages du site et leur rapidité, pour
  l'améliorer.
- **Personnes** : visiteurs du site prestakonnect.com (pas des applications), sauf refus
  exprimé par le navigateur (Global Privacy Control, « Ne pas me pister ») ; l'espace de
  l'équipe n'est pas mesuré.
- **Données** : adresse de la page réduite à son modèle (sans identifiant ni paramètre), site
  de provenance extérieur, pays, région et ville déduits de l'adresse IP, type d'appareil,
  système, navigateur, qualité de la connexion, temps de chargement et de réaction. Selon
  Vercel, une visite est reconnue par une empreinte de la requête effacée après 24 heures.
  Aucun cookie, rien d'écrit sur l'appareil.
- **Destinataires** : Vercel (Web Analytics et Speed Insights) ; l'équipe, sous forme de
  statistiques.
- **Durée proposée** : [À CONFIRMER auprès de Vercel].
- **Fondement** : [À DÉTERMINER : consentement, ou fondement admis par la loi n° 2008-12 ; voir
  la politique, 2.5]. La mesure reste inactive tant que ce point n'est pas tranché.

## 4. Sous-traitants et transferts

| Sous-traitant | Rôle | Pays des données | Garantie à joindre |
|---|---|---|---|
| Supabase Inc. | Base, authentification, fichiers | Allemagne (AWS Francfort) | Accord de traitement (DPA) Supabase |
| Vercel Inc. | Hébergement du site ; mesure d'audience du site (T13) | Allemagne (Francfort) ; mesures : [LIEU À CONFIRMER] | DPA Vercel |
| Resend | E-mails de compte et de réservation | Irlande | DPA Resend |
| IONOS SE | Messagerie contact@ | Union européenne | Contrat de sous-traitance IONOS |
| Cloudflare, Inc. | Vérification anti-robot (Turnstile) des formulaires d'identification | États-Unis (réseau mondial) | Conditions et DPA Cloudflare |
| Expo (650 Industries, Inc.) | Acheminement des notifications | États-Unis | Conditions et DPA Expo |
| Apple Inc., Google LLC | Notifications, distribution des applications | États-Unis | Conditions des développeurs |

Données transférées vers les États-Unis : l'identifiant de notification de l'appareil, le nom
de l'expéditeur et le début du message (140 caractères au plus) ; pour la vérification
anti-robot, l'adresse IP et les caractéristiques techniques du navigateur ou du téléphone.
Mesure d'audience du site (T13) : lieu de traitement chez Vercel [À CONFIRMER].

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

- [ ] RCCM (ou déclaration d'entreprenant) et NINEA de l'entreprise individuelle.
- [ ] Pièce d'identité de Khady Drame, qui exploite l'entreprise et répond des traitements.
- [ ] Nom et coordonnées du service chargé des droits (adresse dédiée à créer :
      [donnees@prestakonnect.com]).
- [ ] Désignation éventuelle d'un correspondant à la protection des données.
- [ ] Politique de confidentialité validée (document 03).
- [ ] Accords de traitement des sous-traitants (section 4), téléchargés depuis leurs comptes.
- [ ] Schéma des flux de données (application, site, base, notifications, e-mails).
- [ ] Durées de conservation arrêtées (sections 3 et 7 de la politique).

## 7. Ce qui reste à faire côté technique

Ces engagements figurent dans la politique ; ils doivent être tenus par le code avant
l'ouverture au public :

Fait (état au 27/10/2026) :

- **Pièces de vérification** effacées à la validation, au plus tard 30 jours après le dépôt
  (tâche quotidienne, 13/10/2026).
- **Purge quotidienne** (17/10/2026) des notifications, signalements traités, litiges clos,
  demandes sur les données traitées et historique des numéros, selon les durées réglées dans
  l'administration (Paramètres → Confidentialité) : il suffit d'y reporter les durées arrêtées.
- **Version des CGU acceptée** enregistrée à l'inscription, avec sa date.
- Module « Données personnelles » de l'administration (file des demandes, échéance de 30 jours).

Reste à faire :

1. **Purge ou anonymisation** des réservations, conversations et historiques au-delà de [3]
   ans (un avis y est rattaché : à décider avant les premières échéances, en 2029).
2. Adresse **donnees@** à créer chez IONOS, puis à indiquer dans la politique.
