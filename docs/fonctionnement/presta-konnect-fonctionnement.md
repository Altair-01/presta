# Presta Konnect — fonctionnement de la plateforme

> Documentation fonctionnelle et technique, établie le 5 octobre 2026 à partir du code
> (dépôt `presta`, branche `main`) et vérifiée par les campagnes de tests du 1er au
> 5 octobre 2026. Elle s'adresse notamment au conseil juridique.
>
> Elle décrit **ce qui est réellement implémenté**. Ce qui ne l'est pas est marqué
> **À implémenter** ; ce qui demande une décision est marqué **À décider** ou
> **À valider juridiquement**. Elle ne vaut pas avis de conformité : la conformité à la
> loi n° 2008-12 et aux décisions de la CDP relève de la validation juridique.

## Sommaire

1. [Présentation générale](#1-présentation-générale)
2. [Architecture générale](#2-architecture-générale)
3. [Types d'utilisateurs](#3-types-dutilisateurs)
4. [Rôles et permissions](#4-rôles-et-permissions)
5. [Parcours visiteur](#5-parcours-visiteur)
6. [Parcours client](#6-parcours-client)
7. [Parcours prestataire](#7-parcours-prestataire)
8. [Parcours administrateur](#8-parcours-administrateur)
9. [Inscription](#9-inscription)
10. [Authentification](#10-authentification)
11. [KYC / vérification](#11-kyc--vérification)
12. [Recherche](#12-recherche)
13. [Réservation](#13-réservation)
14. [Paiement](#14-paiement)
15. [Messagerie](#15-messagerie)
16. [Notifications](#16-notifications)
17. [Gestion des comptes](#17-gestion-des-comptes)
18. [Gestion administrative](#18-gestion-administrative)
19. [Données collectées](#19-données-collectées)
20. [Données stockées](#20-données-stockées)
21. [Données transmises à des tiers](#21-données-transmises-à-des-tiers)
22. [Cookies](#22-cookies)
23. [Tokens et sessions](#23-tokens-et-sessions)
24. [Sécurité](#24-sécurité)
25. [Gestion des consentements](#25-gestion-des-consentements)
26. [Demandes de suppression ou de modification des données](#26-demandes-de-suppression-ou-de-modification-des-données)
27. [Conservation des données](#27-conservation-des-données)
28. [Gestion des incidents](#28-gestion-des-incidents)
29. [Gestion des droits administrateurs](#29-gestion-des-droits-administrateurs)
30. [Schéma général des flux de données](#30-schéma-général-des-flux-de-données)

---

## 1. Présentation générale

- **Objet** : place de marché qui met en relation des clients et des prestataires de
  services au Sénégal (événementiel, beauté, mode, maison et dépannage, services à
  domicile, auto, cours et services pros). Le catalogue compte 8 familles et environ
  70 métiers ; il couvre les 14 régions.
- **Éditrice et responsable du traitement** : Khady Drame, entrepreneure individuelle,
  nom commercial « Presta Konnect ».
- **Rôle de la plateforme** : elle publie des fiches de prestataires vérifiés, permet la
  recherche, la demande de réservation, l'échange de messages et les avis. **Elle
  n'exécute pas les prestations, n'emploie pas les prestataires et n'encaisse aucun
  paiement** à ce jour : le client règle le prestataire directement.
- **Canaux** : le site `prestakonnect.com` et les applications **iPhone** et **Android**,
  en **bêta** (TestFlight, fichier APK). Les fiches de démonstration du catalogue ne sont
  pas de vrais prestataires.
- **Langues** : français et anglais. Les textes saisis par les personnes ne sont pas
  traduits.
- **Textes juridiques** : mentions légales, conditions d'utilisation et politique de
  confidentialité en **version 0.3**, projet **À valider juridiquement** (`docs/legal/`).

## 2. Architecture générale

| Brique | Rôle | Hébergement |
|---|---|---|
| Site web (Next.js) | Pages publiques, espaces client, prestataire et administration | Vercel ; fonctions serveur à Francfort |
| Applications (Expo, React Native) | Mêmes parcours que le site, hors administration | Sur le téléphone ; distribution Apple et Google |
| Supabase | Base de données Postgres, comptes (Auth), fichiers (Storage), fonctions serveur, tâches planifiées | AWS `eu-central-1`, Francfort |
| Resend | Envoi des e-mails (comptes et réservations) | Irlande |
| Expo, Apple (APNs), Google (FCM) | Acheminement des notifications sur le téléphone | États-Unis |
| Cloudflare Turnstile | Vérification anti-robot des formulaires d'identification | États-Unis, réseau mondial |
| IONOS | Nom de domaine et messagerie `contact@prestakonnect.com` | Union européenne |

Principes :

- Le site et les applications s'adressent **directement à Supabase**, avec la seule clé
  publique. Ce que chacun peut lire ou écrire est décidé **côté serveur** : règles
  d'accès sur chaque table (Row Level Security) et fonctions de la base qui vérifient le
  rôle ou la permission de l'appelant.
- **Aucune clé privilégiée** dans le site ni dans les applications. Deux fonctions serveur
  utilisent la clé de service, pour des actions que le client ne peut pas faire seul :
  la suppression de compte (`supprimer-compte`) et les actions d'authentification de
  l'administration (`admin-actions`).
- Les e-mails et les notifications partent **de la base** (extension `pg_net`), déclenchés
  par des événements (nouvelle demande, confirmation, message…) ou par des tâches
  planifiées (`pg_cron`). Les clés d'API correspondantes sont rangées dans le coffre de
  Supabase (Vault), pas dans le code.

## 3. Types d'utilisateurs

| Type | Ce qui le définit | Ce qu'il peut faire |
|---|---|---|
| **Visiteur** | Pas de compte, ou pas connecté | Parcourir, chercher, consulter les fiches et les avis |
| **Client** | Compte au rôle `client` | Demander une réservation, échanger, noter, signaler, ouvrir un litige |
| **Prestataire** | Compte au rôle `prestataire` | Tenir sa fiche, ses prestations, ses disponibilités ; répondre aux demandes ; envoyer des devis |
| **Prestataire non vérifié** | Fiche sans dossier validé | Préparer sa fiche ; elle **n'est pas visible** du public |
| **Membre de l'équipe** | Ligne dans `admin_membres`, avec l'un des six rôles | Accéder à l'administration selon ses permissions (section 4) |
| **Compte suspendu** | `statut_compte` = `suspendu`, avec un motif | Fiche retirée du public, plus de demande ni de nouvelle conversation ; il peut encore se connecter et consulter son historique ; il en est prévenu |
| **Compte bloqué** | `statut_compte` = `bloque`, avec un motif | En plus de la suspension : connexion refusée et sessions déjà ouvertes coupées |
| **Compte supprimé** | Effacé, ou anonymisé s'il a un historique | Plus aucun accès ; « Compte supprimé » dans l'historique de l'autre partie |

Le rôle client ou prestataire se choisit à l'inscription. **La personne ne peut pas le
changer elle-même** ; seule l'équipe le peut (permission `users.write`).

## 4. Rôles et permissions

**Place de marché.** Les règles d'accès de la base réservent à chacun ses propres
données : une personne ne lit que ses réservations, ses conversations, ses
notifications, ses favoris, ses blocages ; un prestataire ne modifie que sa fiche. Une
donnée personnelle ne s'ouvre pas « par relation » : la contrepartie d'une réservation
voit un nom, pas les coordonnées (`profils_contact` reste privée).

**Équipe.** Six rôles, refus par défaut. Les permissions sont en base ; chaque fonction
d'administration commence par vérifier la sienne (`exiger(permission)`).

| Rôle | Permissions |
|---|---|
| Super Admin | Toutes |
| Admin | Toutes, sauf la gestion de l'équipe (`admins.manage`) |
| Modération | Tableau de bord, lecture des utilisateurs, prestataires et réservations, avis, signalements, lecture des litiges |
| Support | Tableau de bord, utilisateurs (lecture, suspension), prestataires (lecture), réservations (lecture, annulation), litiges, notifications, données personnelles, sécurité (lecture) |
| Finance | Tableau de bord, statistiques, réservations (lecture), paiements, exports |
| Opérations | Tableau de bord, statistiques, prestataires (lecture, validation), catalogue, zones, réservations (lecture), avis (lecture), notifications |

L'interface ne montre que les menus permis et affiche « Accès refusé » sur une page non
permise ; **le serveur refuse de son côté** toute action non permise, même appelée
directement. Les deux niveaux sont testés (tests AUTHZ et ROLE-UI des audits).

## 5. Parcours visiteur

Accueil → recherche (métier, lieu, date) → résultats filtrés → fiche (photos, tarifs,
prochaines dates, avis) → « Demander une réservation » ou « Écrire », qui demandent de
se connecter ou de s'inscrire, puis ramènent à la page d'origine. Aucun compte n'est
nécessaire pour consulter. Aucun cookie n'est déposé sur un visiteur (section 22).

## 6. Parcours client

1. Inscription ou connexion (sections 9 et 10).
2. Recherche et filtres (budget maximum, note minimale, disponibles seulement).
3. Fiche : choix d'une prestation, d'une date (et d'une heure ou d'une période selon la
   prestation), du lieu, du nombre de personnes, des options ; message libre.
4. Envoi : **réservation directe** (confirmée aussitôt si le créneau est libre),
   **demande** (le prestataire accepte ou refuse) ou **demande de devis**.
5. Conversation ouverte avec la demande ; devis éventuel à accepter ou refuser.
6. Suivi dans « Réservations » ; notifications et e-mails à chaque étape (section 16).
7. Annulation possible tant que la demande est **en attente**. Une réservation confirmée
   ne s'annule pas depuis les applications : elle se discute, ou passe en **litige**.
8. Après la prestation (clôture automatique), un **avis** (note et commentaire).
9. Paiement : directement au prestataire, hors plateforme (section 14).

## 7. Parcours prestataire

1. Inscription comme prestataire.
2. **Fiche** : nom d'activité, métier, région, ville, quartier, zones d'intervention,
   présentation, tarif indicatif, photos (10 au plus).
3. **Prestations** : titre, description, mécanique (directe, sur demande, sur devis),
   forme (rendez-vous, journée, à livrer), prix (fixe, à l'heure, à l'unité, fourchette,
   sur devis), durée,
   options, questions posées au client.
4. **Disponibilités** : planning hebdomadaire, exceptions datées, nombre de clients
   simultanés.
5. **Dossier de vérification** (section 11), envoyé à l'équipe. La fiche n'est publiée
   qu'une fois le dossier validé (badge « vérifié »).
6. Réception des demandes ; réponse **sous 48 heures** (délai réglable par l'équipe) :
   confirmer, refuser, proposer un devis.
7. Conversation avec le client ; « Prestation faite » ; avis reçu.
8. Historique dans « Réservations ».

## 8. Parcours administrateur

Connexion avec son compte personnel (même formulaire que les autres) → tableau de bord
(actions requises, indicateurs) → modules selon le rôle : réservations, paiements
(déclarés), statistiques, utilisateurs, prestataires et dossiers de vérification,
administrateurs, catalogue, zones, avis, modération (signalements), notifications,
litiges, données personnelles, sécurité, journal d'audit, paramètres → « Quitter ».
L'administration se ferme après **30 minutes d'inactivité** (réglable). Les actions
sensibles demandent une confirmation et souvent un motif, et sont **toutes inscrites au
journal** (section 18).

## 9. Inscription

- **Champs** : nom complet, adresse e-mail, mot de passe (8 caractères au moins, une
  majuscule, un chiffre), rôle (client ou prestataire). Contrôle du format côté
  application, puis côté serveur.
- **Mot de passe** : masqué par défaut, avec un bouton « Afficher / Masquer » (depuis le
  5 octobre 2026) ; compatible avec les gestionnaires de mots de passe.
- **Conditions** : créer un compte vaut acceptation des conditions d'utilisation ; la
  **version acceptée et la date** sont enregistrées par le serveur
  (`profils.conditions_version`, `conditions_acceptees_le`), sans que l'application
  puisse les écrire.
- **Confirmation de l'adresse** : par un lien envoyé par e-mail (réglage du projet
  Supabase).
- **Anti-robot** : vérification Cloudflare Turnstile, invisible le plus souvent ; le
  code est en ligne sur le site depuis le 5 octobre 2026, l'appli le reçoit avec la
  build 13. **À activer** dans Supabase après la build 13 : tant que ce n'est pas fait,
  le serveur ne l'exige pas.
- **Message d'erreur neutre** : il ne dit jamais si une adresse a déjà un compte.

## 10. Authentification

- **Méthode** : adresse e-mail et mot de passe (Supabase Auth). Pas de connexion par
  réseau social ni par téléphone.
- **Mot de passe oublié** : lien à usage unique envoyé par e-mail, valable 30 minutes,
  utilisable seulement dans le navigateur ou sur le téléphone qui l'a demandé (flux PKCE).
  Le message affiché ne dit pas si l'adresse existe.
- **Changer de mot de passe** : si la session a plus de 24 heures, un code envoyé par
  e-mail est exigé ; les autres appareils sont alors déconnectés.
- **Déconnexion** : de cet appareil, ou de tous les appareils.
- **Limites** : sur le site, fermeture après 60 minutes d'inactivité (30 dans
  l'administration) et au bout de 30 jours au plus ; dans l'application, la session reste
  ouverte jusqu'à la déconnexion (comme toute application).
- **Protection** : limites de débit de Supabase (30 inscriptions ou connexions par
  5 minutes et par adresse IP), CAPTCHA (section 9).
- **Double authentification pour l'équipe** : **À implémenter / À décider** (ANO-010).

## 11. KYC / vérification

- **Pièces demandées** au prestataire : pièce d'identité (recto et verso), photo de lui
  avec la pièce ; **facultatif** : NINEA ou registre du commerce, photos de réalisations.
  Formats : photo (convertie en JPEG) ou PDF, avec contrôle du contenu (un fichier
  renommé est refusé).
- **Stockage** : compartiment **privé** `verifications` ; seul le prestataire dépose dans
  son dossier ; seule l'équipe habilitée (`providers.read` : Super Admin, Admin,
  Modération, Support, Opérations) peut consulter.
- **Journal des consultations** : par l'administration du site, chaque pièce s'ouvre à
  la demande, la consultation est **inscrite au journal** et le lien ne vaut qu'une
  minute. Le stockage ne l'impose pas encore : un membre de l'équipe habilité peut lire
  une pièce par un appel direct à l'API sans laisser de trace, et l'écran d'examen de
  l'appli (jusqu'à la build 12) les affiche ainsi. Correction écrite et testée le
  5 octobre 2026 (stockage, appli) ; **À IMPLÉMENTER** en production après la build 13.
- **Qui voit les pièces** : la Modération et le Support ont aujourd'hui accès aux pièces
  d'identité ; les limiter aux rôles qui valident les dossiers est **À DÉCIDER**.
- **Examen** : dossier « soumis », puis **validé** ou **refusé avec un motif** que le
  prestataire voit dans son espace ; il corrige et renvoie.
- **Effet** : validation = publication de la fiche avec le badge « Profil vérifié par
  l'équipe ». Le badge **tombe** si le nom d'activité, le métier ou la région changent,
  le temps d'un nouveau contrôle.
- **Visibilité** : les pièces ne sont **jamais** montrées aux clients.
- **Durée de conservation des pièces** : annoncée dans la politique, **non appliquée** —
  **À implémenter** après validation juridique (section 27).

## 12. Recherche

Recherche par métier, famille ou nom, par lieu (quartier, ville, zone d'intervention) et
par date (état du prestataire ce jour-là), dans une région ou dans tout le pays. Filtres :
budget maximum, note minimale, disponibles seulement. Tri : disponibles d'abord, puis
mieux notés. **Seules les fiches vérifiées** apparaissent. La recherche est publique et
ne demande aucun compte.

## 13. Réservation

- **Créneaux** : journée entière, horaire (date, heure, durée) ou période de plusieurs
  jours ; **séries** (chaque semaine, toutes les deux semaines, chaque mois) si la
  prestation l'accepte. Le serveur vérifie le créneau à la demande et à la confirmation
  (planning, exceptions, capacité) ; deux clients ne peuvent pas être confirmés sur le
  même créneau.
- **Limites** : trois demandes en attente au plus chez un même prestataire ; pas de
  réservation de sa propre fiche ; pas de demande entre deux personnes qui se sont
  bloquées.
- **Statuts** : en attente, confirmée, refusée, annulée, terminée.
- **Délai de réponse** : 48 heures (réglable). Passé ce délai, la demande est **signalée**
  au client et à l'équipe ; elle n'est ni annulée ni relancée automatiquement.
- **Clôture** : une réservation confirmée passe en « terminée » après son créneau (tâche
  horaire), et le client est invité à laisser un avis.
- **Rappel** : la veille, notification et e-mail au client et au prestataire.

## 14. Paiement

- **Aucun paiement en ligne n'est implémenté.** Le client règle le prestataire
  directement, selon ce qu'ils ont convenu ; les textes le disent.
- **Aucune donnée bancaire** n'est collectée ni stockée : ni carte, ni numéro, ni
  cryptogramme, ni IBAN, ni compte de paiement mobile. Les montants enregistrés sont
  **déclaratifs** (estimation, prix convenu, devis) ; l'administration les présente comme
  tels (« Paiements », « montants déclarés »).
- Un champ `acompte_statut` existe sur les réservations, toujours « non payé » : il
  prépare l'acompte.
- **À implémenter** : paiement de l'acompte par Wave et Orange Money (SCRUM-11), avec un
  taux réglable dans l'administration (SCRUM-98, 30 % par défaut). Principe retenu : le
  montant est recalculé par le serveur, la confirmation vient de l'opérateur (webhook
  signé, clé d'idempotence), et seule une **référence de transaction** est conservée.
- Les **remboursements** proposés dans un litige sont consignés comme décision ; aucun
  argent ne transite par la plateforme.

## 15. Messagerie

- **Un fil par réservation**, ouvert par la demande (son premier message la récapitule).
  Pas de conversation sans demande.
- **Contenus** : texte, photos (converties en JPEG, 2000 px au plus), vidéos, documents
  PDF, devis. Pièces jointes dans le compartiment **privé** `messages`, lues par des
  liens signés valables une heure ; seuls les deux participants y ont accès.
- **Lecture seule** une fois la réservation refusée, annulée ou terminée.
- **Bloquer** : plus de message, de pièce, de devis ni de demande entre les deux ;
  l'historique reste lisible ; la personne bloquée n'est pas prévenue.
- **Signaler** : un message, une fiche ou un avis. L'équipe de modération ne voit **que
  l'élément signalé**, jamais le reste de la conversation.
- **Litige** : fil séparé avec l'équipe ; les notes internes de l'équipe ne sont pas
  visibles des parties.

## 16. Notifications

- **Dans l'application et sur le site** : liste des notifications (nouvelle demande,
  réponse, confirmation, refus, annulation, demande sans réponse, rappel, fin de
  prestation, litige, message). Ouvrir l'écran vaut lecture.
- **Sur le téléphone (push)** : par Expo, puis Apple ou Google. Le **jeton de l'appareil**
  est enregistré (table `appareils`) quand la personne l'autorise ; un message n'est
  annoncé que par le nom de l'expéditeur et son début (140 caractères au plus). Sur
  Android, le contenu reste masqué sur l'écran verrouillé.
- **Par e-mail** (Resend) : nouvelle demande au prestataire, confirmation au client,
  rappel la veille. Jamais d'e-mail aux adresses de démonstration ou de test. Aucune
  lettre d'information ni prospection.
- **Préférences** : quatre catégories (messages, demandes, réservations, litiges), qui
  coupent le push sans effacer la notification de la liste.
- **Langue** : chaque notification dans la langue de son destinataire.

## 17. Gestion des comptes

| Action | Par la personne | Comment |
|---|---|---|
| Changer son nom | Oui | Mon compte (site), Profil (appli) |
| Téléphone | Oui (facultatif) | Gardé à part, visible de la personne seule |
| Changer son adresse e-mail | **Non — À implémenter** (ANO-042) | Aujourd'hui, en écrivant à l'équipe |
| Changer son mot de passe | Oui | Section 10 |
| Langue, notifications | Oui | Réglages |
| Appareils connectés | Oui | Liste, et déconnexion d'un appareil |
| Personnes bloquées | Oui | Liste, et déblocage |
| Supprimer son compte | Oui | Section 26 |

## 18. Gestion administrative

- **Utilisateurs** : recherche, filtres (rôle, statut), tri, fiche détaillée,
  **suspension** (fiche retirée, plus de demande ni de conversation, connexion encore
  possible) et **blocage** (en plus, connexion refusée et sessions coupées), toujours avec
  un **motif obligatoire** ; réactivation. Chaque sanction est journalisée. Le motif
  n'est lisible que par l'équipe (correction du 5 octobre 2026, à appliquer en
  production : jusque-là, les contreparties de la personne pouvaient le lire par un
  appel direct à l'API).
- **Prestataires** : dossiers à examiner, consultation des pièces (journalisée),
  validation ou refus motivé, retrait du badge.
- **Réservations** : consultation, recherche, filtres, annulation par l'équipe (motif).
- **Paiements** : montants **déclarés** seulement (section 14).
- **Contenus** : catalogue (familles, métiers, modèles de questions), zones, avis
  (masquer avec motif), signalements (traiter, décider).
- **Litiges** : instruction, notes internes, décision, remboursement proposé (consigné).
- **Données personnelles** : demandes des personnes (section 26), export.
- **Sécurité** : événements d'authentification, comptes sanctionnés, alertes d'activité
  inhabituelle, révocation de sessions.
- **Journal d'audit** : **toute action qui modifie quelque chose** y est inscrite (auteur,
  rôle, date, adresse IP, motif, avant / après) ; il est **inaltérable**, même par un
  Super Admin.
- **Paramètres** : délais (réponse, inactivité, durée de session), limites.
- **Exports CSV** : permission `exports.run`, plus la permission de lecture des données
  exportées.

## 19. Données collectées

**Client**

| Donnée | Obligatoire | Finalité |
|---|---|---|
| Nom complet | Oui | Identification auprès du prestataire |
| Adresse e-mail | Oui | Connexion, e-mails de service |
| Mot de passe | Oui | Connexion (seule son empreinte est conservée, par Supabase Auth) |
| Téléphone | Non | Contact (privé) |
| Langue | Automatique | Affichage, e-mails, notifications |
| Demandes et réservations | Oui pour réserver | Date, heure, durée, **lieu**, nombre de personnes, options, réponses aux questions, message, estimation |
| Messages et pièces jointes | Selon usage | Échanges avec le prestataire |
| Avis, favoris, signalements, blocages, litiges | Selon usage | Fonctions correspondantes |
| Jeton de notification de l'appareil | Si autorisé | Notifications sur le téléphone |
| Sessions | Automatique | Appareil (type de navigateur ou d'appli) et dernière activité, pour « Appareils connectés » |
| Version des conditions acceptée, date | Automatique | Preuve d'acceptation |

Aucune donnée de localisation (GPS), aucune donnée bancaire, aucune pièce d'identité
n'est demandée au client.

**Prestataire** : tout ce qui précède, plus :

| Donnée | Obligatoire | Visible du public |
|---|---|---|
| Nom d'activité, métier, région, ville, quartier, zones d'intervention | Oui (nom, métier, région) | Oui |
| Présentation, tarif indicatif, photos, prestations, disponibilités | Pour être réservé | Oui |
| Pièce d'identité (recto, verso), photo avec la pièce | Oui pour être vérifié | **Non** (équipe habilitée seulement) |
| NINEA ou registre du commerce, photos de réalisations du dossier | Non | **Non** |
| Statut de vérification, motif de refus | Automatique | Badge seulement |

**Équipe** : appartenance et rôle (`admin_membres`), et, pour chaque action, l'adresse IP
et le navigateur, dans le journal.

## 20. Données stockées

| Où | Quoi | Accès |
|---|---|---|
| Base Supabase (Francfort) | Comptes, profils, fiches, prestations, réservations, messages, avis, notifications, signalements, litiges, demandes sur les données, journal | Règles d'accès par table ; équipe selon permissions |
| Supabase Auth | Adresse e-mail, empreinte du mot de passe, sessions | Serveur seulement |
| Stockage `fiches` (public) | Photos des fiches | Lecture publique par lien ; écriture par le propriétaire ; la liste du compartiment n'est pas publique |
| Stockage `messages` (privé) | Pièces jointes des conversations | Les deux participants, par lien signé d'une heure |
| Stockage `verifications` (privé) | Pièces du dossier | Le prestataire (dépôt) et l'équipe habilitée (consultation journalisée par l'administration ; voir section 11) |
| Stockage `litiges` (privé) | Pièces des litiges | Les parties et l'équipe habilitée |
| Téléphone (appli) | Session dans le trousseau sécurisé (iOS) ou Keystore (Android), propre à l'appareil ; région, langue, introduction vue | La personne ; rien n'est sauvegardé dans les sauvegardes du téléphone (Android), ni gardé dans un cache réseau |
| Navigateur (site) | Cookies de la section 22 | Illisibles par les scripts de la page |

Les quotas de dépôt (300 fichiers et 750 Mo par compte sur 24 heures) et la taille des
champs sont bornés par la base.

## 21. Données transmises à des tiers

| Destinataire | Données | Pourquoi | Où |
|---|---|---|---|
| Supabase Inc. | Toutes les données de la plateforme | Hébergement, comptes, fichiers | Allemagne |
| Vercel Inc. | Requêtes du site (adresse IP, pages) | Hébergement du site | Allemagne ; réseau mondial pour les pages publiques |
| Resend | Adresse e-mail, nom, contenu des e-mails (prestation, date, lieu, prix) | Envoi des e-mails | Irlande |
| Expo (650 Industries), Apple, Google | Jeton de l'appareil, nom de l'expéditeur, début du message | Notifications | États-Unis |
| Cloudflare, Inc. | Adresse IP, caractéristiques techniques du navigateur ou du téléphone | Vérification anti-robot (inscription, connexion, mot de passe oublié) | États-Unis, réseau mondial |
| IONOS SE | Messages écrits à `contact@prestakonnect.com` | Messagerie | Union européenne |
| Apple, Google | Selon leurs conditions | Distribution des applications | États-Unis |

Aucune donnée n'est vendue ni utilisée à des fins publicitaires ; aucun outil de mesure
d'audience. Les **transferts hors du Sénégal** et leurs garanties sont **À valider
juridiquement** (déclarations CDP, clauses contractuelles).

## 22. Cookies

| Cookie | Rôle | Durée | Pour qui |
|---|---|---|---|
| `sb-…-auth-token` | Session (HttpOnly) | Jusqu'à la déconnexion, un an au plus | Personne connectée |
| `sb-…-auth-token-code-verifier` | Sécuriser le lien « mot de passe oublié » | Le temps de la réinitialisation | Pendant la réinitialisation |
| `presta-activite`, `presta-ouverture` | Inactivité et durée maximale de session (HttpOnly) | 90 jours au plus | Personne connectée |
| `langue` | Langue choisie | Un an | Si la personne choisit |

**Aucun cookie** n'est déposé sur un visiteur qui ne se connecte pas et ne choisit pas de
langue ; aucun cookie tiers, publicitaire ou de mesure d'audience. Le widget anti-robot
de Cloudflare s'exécute dans un cadre servi par Cloudflare, sur les seuls formulaires
d'identification ; avec la clé d'essai, aucun cookie ni stockage n'a été constaté —
**À vérifier** avec la clé de production. Une **politique cookies** distincte n'existe
pas : la section 11 de la politique de confidentialité en tient lieu.

## 23. Tokens et sessions

- **Jeton d'accès** (JWT) d'une heure, renouvelé par un **jeton de rafraîchissement** à
  usage unique. Sur le site, les deux restent dans des **cookies HttpOnly**, hors de
  portée des scripts ; le navigateur reçoit seulement le jeton d'accès courant par
  `/api/session`. Dans l'application, ils sont dans le trousseau sécurisé de l'appareil.
- **Jamais dans une adresse** : aucun jeton dans les URL. Les liens d'e-mail portent un
  code à usage unique, échangé contre une session uniquement par l'appareil demandeur.
- **Révocation** : une session fermée (déconnexion, « tous les appareils », fermeture
  d'un appareil, blocage par l'équipe) est refusée **dès la requête suivante** par le
  serveur, y compris avec un jeton d'accès encore valide.
- **Pas de mise en cache** : les réponses de l'API portent `Cache-Control: no-store` ;
  les applications n'ont pas de cache réseau sur le disque.
- **Formulaires** de mot de passe envoyés en POST : rien dans l'historique ni l'adresse.

## 24. Sécurité

- **Contrôle d'accès** côté serveur sur chaque table et chaque fonction (section 4) ;
  ce que le serveur décide (statut, badge, horodatages, délais) n'est jamais accepté du
  client ; chaque champ texte est borné en base.
- **Validation** des saisies avant envoi (schémas partagés) **et** dans la base.
- **Site** : politique de sécurité du contenu à nonce, HSTS, interdiction d'être affiché
  dans un cadre, pas de fuite de référent ; aucun traceur.
- **Fichiers** : types et tailles contrôlés, contenu des PDF vérifié, compartiments
  privés pour tout ce qui n'est pas public, quotas.
- **Comptes** : limites de débit, CAPTCHA (à activer, section 9), messages d'erreur qui ne
  révèlent rien, sessions révocables.
- **Équipe** : permissions fines, motifs obligatoires, journal inaltérable, inactivité
  courte.
- **Tests** : tests automatisés des règles d'accès (pgTAP), tests de bout en bout et
  campagnes d'audit (1er au 5 octobre 2026). Rapport : `docs/audit/2026-10-01/rapport.md`.
- **À implémenter** : double authentification de l'équipe (ANO-010), supervision et
  alertes (ANO-014).

## 25. Gestion des consentements

- **Conditions d'utilisation** : acceptation à l'inscription, version et date
  enregistrées (section 9).
- **Cookies** : seuls des cookies nécessaires au service sont posés ; **aucun bandeau de
  consentement** n'est donc affiché. **À valider juridiquement**.
- **Notifications sur le téléphone** : autorisation demandée par le système (iOS,
  Android) ; refusable et réglable, sans empêcher l'usage de l'application.
- **Photos, appareil photo** : autorisations demandées par le système au moment de
  l'usage.
- **Prospection** : aucune, donc aucun consentement collecté à ce titre.
- **Mineurs** : âge minimum et traitement des mineurs **À valider juridiquement** ; aucun
  contrôle d'âge n'est implémenté.

## 26. Demandes de suppression ou de modification des données

- **Suppression par la personne** (Mon compte, Réglages) : sans historique de
  réservation, le compte et ses données sont **effacés** (fiche, photos, favoris,
  fichiers) ; avec un historique, le compte est **anonymisé** (« Compte supprimé ») pour
  que l'autre partie garde sa réservation ; refusée tant qu'une réservation est en cours.
- **Modification par la personne** : nom, téléphone, fiche, préférences ; l'adresse
  e-mail **n'est pas** modifiable par la personne (**À implémenter**).
- **Autres demandes** (accès, export, rectification, suppression, opposition) : par
  e-mail à l'équipe ; elles sont enregistrées dans l'administration (« Données
  personnelles ») avec une **échéance** et un statut (reçue, en cours, traitée,
  refusée). L'**export** réunit toutes les données de la personne (18 rubriques). Le
  périmètre de l'export est **À valider juridiquement**.

## 27. Conservation des données

La politique de confidentialité **annonce** des durées, entre crochets et
**À valider juridiquement** :
pièces de vérification, notifications, conversations, comptabilité. **Aucune purge
automatique n'est implémentée** : les données sont aujourd'hui conservées tant que le
compte existe, et les pièces de vérification sans limite. **À implémenter** après
validation des durées (ANO-041) : purge planifiée, pièces de vérification en premier.

## 28. Gestion des incidents

- **Implémenté** : journal d'audit inaltérable ; page « Sécurité » (événements
  d'authentification, comptes sanctionnés, alertes d'activité inhabituelle : nombreuses
  réinitialisations ou comptes connectés depuis une même adresse) ; révocation des
  sessions ; suspension et blocage de comptes.
- **À implémenter** : supervision des erreurs et alertes automatiques (ANO-014).
- **À définir et à valider juridiquement** : procédure écrite (qui est prévenu, en
  combien de temps), notification à la CDP et aux personnes concernées en cas de
  violation de données.

## 29. Gestion des droits administrateurs

- Un membre est ajouté par un détenteur de `admins.manage` (Super Admin), à partir d'un
  **compte existant** (adresse e-mail), avec un rôle ; il peut être changé de rôle ou
  retiré. Chaque opération est journalisée.
- **Garde-fous** en base : personne ne s'ajoute, ne change son propre rôle ni ne se
  retire lui-même ; l'équipe garde **au moins un Super Admin** ; un membre de l'équipe ne
  peut être sanctionné que par un détenteur de `admins.manage`.
- La qualité de membre de l'équipe ne change pas le rôle de la personne sur la place de
  marché (client ou prestataire).

## 30. Schéma général des flux de données

```mermaid
flowchart LR
  subgraph Utilisateurs
    V[Visiteur]
    C[Client]
    P[Prestataire]
    E[Équipe]
  end
  subgraph Canaux
    W[Site prestakonnect.com<br/>Vercel, Francfort]
    A[Applis iPhone et Android]
  end
  subgraph Supabase["Supabase, Francfort"]
    AU[Comptes et sessions]
    DB[(Base de données<br/>règles d'accès)]
    ST[(Fichiers<br/>publics et privés)]
    FN[Fonctions serveur<br/>et tâches planifiées]
  end
  CF[Cloudflare Turnstile<br/>États-Unis]
  RS[Resend<br/>Irlande]
  EX[Expo, Apple, Google<br/>États-Unis]

  V & C & P & E --> W
  C & P --> A
  W & A -- jeton anti-robot --> CF
  W & A -- connexion, données, fichiers --> AU & DB & ST
  AU -- vérifie le jeton anti-robot --> CF
  DB -- événements --> FN
  FN -- e-mails --> RS --> C & P
  FN -- notifications --> EX --> A
```

---

*Sources dans le dépôt : `CLAUDE.md`, `docs/admin/`, `docs/legal/`,
`docs/audit/2026-10-01/`, `supabase/migrations/`. À tenir à jour à chaque évolution qui
touche une donnée personnelle, un tiers ou un parcours.*
