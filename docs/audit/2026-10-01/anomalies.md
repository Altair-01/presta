# Anomalies — audit du 1er octobre 2026

Classées par gravité. Chaque anomalie a été reproduite avant toute correction.

## ANO-003 — Planning hebdomadaire : enregistrement en deux temps, perte possible

**Gravité** : High · **Plateforme** : Web + Mobile · **Statut** : Corrigée — fonction et site en production (05/10) ; appli : build 13

- **Constat** : Enregistrer le planning supprime toutes les plages puis réinsère celles affichées, en deux requêtes séparées ; et un chargement raté affiche tous les jours fermés.
- **Reproduction** : Couper le réseau entre la suppression et l'insertion, ou enregistrer après un chargement raté : le planning est vidé.
- **Cause** : Deux appels indépendants (delete puis insert) côté client, sans transaction ; erreur de chargement ignorée (ANO-002).
- **Impact** : Le prestataire perd ses disponibilités : plus aucune demande possible chez lui, sans qu'il le sache.
- **Correctif** : Une fonction serveur `enregistrer_semaine` qui remplace le planning dans une seule transaction ; chargement contrôlé avant tout enregistrement.
- **Retest** : WEB-021 et WEB-022 passent ; pgTAP 09_planning : une plage invalide fait échouer tout l’enregistrement, l’ancien planning reste. Mobile : même correction, contrôle de types ; à vérifier sur la build 13.
- **Références** : OWASP A10:2025 (transactions interrompues)
- **Tests** : WEB-021, WEB-022

## ANO-010 — Pas de double authentification pour l’équipe

**Gravité** : High · **Plateforme** : Web (administration) · **Statut** : Corrigée (07/10) — mise en ligne : TOTP actif dans Supabase, migration 20261009120000, fonction admin-actions, site ; appli : build 17

- **Constat** : Les comptes de l'équipe (dont le Super Admin) se connectent avec un mot de passe seul ; l'administration donne accès aux pièces d'identité, aux comptes et aux décisions.
- **Reproduction** : listFactors du Super Admin : 0 facteur, niveau aal1 ; admin_utilisateurs accepté (SES-013).
- **Cause** : Fonction non mise en place.
- **Impact** : Un mot de passe d'équipe volé ou deviné suffit pour consulter les pièces d'identité et agir sur les comptes.
- **Correctif** : Activer le second facteur TOTP de Supabase pour l'équipe et l'exiger (aal2) dans a_la_permission et sur /admin ; écran d'inscription du facteur.
- **Retest** : Retest local : sans session aal2, admin_* et admin-actions refusés, admin_moi « a_configurer » / « a_verifier » ; inscription par QR code et code vérifiés dans le navigateur ; retrait du facteur par un Super Admin, journalisé (supabase/tests/19, scripts/test-admin.mjs, e2e)
- **Références** : ASVS V6.3 (niveau 2), OWASP A07:2025
- **Tests** : SES-013

## ANO-011 — Jeton d’accès encore valable après déconnexion, révocation ou blocage

**Gravité** : High · **Plateforme** : API · **Statut** : Corrigée — en production (migration poussée le 05/10)

- **Constat** : Les jetons d'accès de Supabase valent une heure : après une déconnexion, une révocation par l'équipe, un changement de mot de passe ou le blocage du compte, un jeton volé gardait tout l'accès à l'API, administration comprise.
- **Reproduction** : Se déconnecter puis appeler l’API avec l’ancien jeton : 200 (SES-004, SES-007, SES-014).
- **Cause** : Jetons autoportés, sans vérification de la session côté base.
- **Impact** : Critère bloquant de la mission (« jeton réutilisable après révocation ») ; l'équipe ne pouvait pas couper une session compromise.
- **Correctif** : Migration 20261007160000 : `verifier_session` exécutée par PostgREST avant chaque requête (session existante, compte non bloqué), politiques restrictives sur le stockage et les tables du temps réel, `a_la_permission` exigeant la session.
- **Retest** : SES-004, SES-007, SES-014 : 401 ; pgTAP 11 ; 30 tests historiques et phases 3 à 6 sans régression.
- **Références** : ASVS V7.4, OWASP A07:2025
- **Tests** : SES-004, SES-007, SES-014

## ANO-016 — Double réservation par requêtes simultanées

**Gravité** : High · **Plateforme** : API · **Statut** : Corrigée — en production (migration poussée le 05/10)

- **Constat** : Le contrôle du créneau lisait les réservations confirmées puis confirmait, sans verrou : 5 confirmations simultanées sur une journée de capacité 1 en ont confirmé 4. Même chemin pour la réservation directe.
- **Reproduction** : FRAUD-001 : 5 PATCH confirmee en parallèle.
- **Cause** : Lecture puis écriture sans verrou (lecture validée, READ COMMITTED).
- **Impact** : Critère bloquant : plusieurs clients confirmés pour le même créneau ; plus probable avec la réservation directe sur un créneau prisé.
- **Correctif** : Verrou de transaction par prestataire (pg_advisory_xact_lock) avant le contrôle du créneau.
- **Retest** : FRAUD-001 : 1 confirmée sur 5 ; FRAUD-008 (réservation directe) : 1 sur 5 ; pgTAP 12.
- **Références** : Go/No-Go, OWASP A10:2025
- **Tests** : FRAUD-001, FRAUD-008

## ANO-023 — Mot de passe, jetons et données personnelles en clair dans le cache HTTP de l’appli

**Gravité** : High · **Plateforme** : iOS, Android · **Statut** : Corrigée — en-tête en production (05/10) ; appli : build 13

- **Constat** : React Native passe par le cache d'URL partagé d'iOS, qui gardait sur le disque (Library/Caches/sn.presta.app/Cache.db) la requête de connexion — e-mail et mot de passe en clair — et sa réponse (access et refresh tokens), puis les réponses de l'API : profil, réservations, conversations, notifications. Le trousseau ne protégeait donc plus rien.
- **Reproduction** : IOS-008 : connexion sur le simulateur, puis lecture de Cache.db (sqlite3) : entrée POST /auth/v1/token avec le corps de la requête.
- **Cause** : Cache d'URL par défaut de React Native (NSURLSession) ; ni l'authentification ni l'API REST n'envoient Cache-Control: no-store. Android : React Native donne aussi un cache de 10 Mo à OkHttp (lectures).
- **Impact** : Quiconque lit les fichiers de l'appli (appareil saisi ou débridé, outil d'extraction) obtient le mot de passe et une session valide ; les données restent après la déconnexion.
- **Correctif** : Module natif sans-cache-http : au lancement, cache d'URL de capacité nulle et purge de celui des versions précédentes (iOS) ; client OkHttp sans cache et purge de cache/http-cache (Android). En plus, toute réponse de l'API REST porte Cache-Control: no-store (aussi pour les navigateurs du site).
- **Retest** : IOS-008 : cache purgé à la mise à jour ; plus rien d'écrit ; en-tête vérifié (GET et RPC) ; pgTAP 11. AND-007 : pas de cache/http-cache sur Android.
- **Références** : MASVS-STORAGE-2, MASTG-TEST-0052, OWASP M9:2024
- **Tests** : IOS-008, AND-007

## ANO-001 — iPad : les commandes de fenêtre masquent le bouton Retour

**Gravité** : Medium · **Plateforme** : iOS (iPad) · **Statut** : Corrigée (commit a406bbe) — à livrer dans la build 13

- **Constat** : Sur iPadOS 26+, l'appli iPhone s'ouvre dans une fenêtre dont les commandes (●●●) recouvrent le bouton Retour de tous les écrans secondaires.
- **Reproduction** : Simulateur iPad, ouvrir une catégorie, toucher Retour : les commandes s'ouvrent ; le balayage déplace la fenêtre.
- **Cause** : La marge de sécurité (react-native-safe-area-context) ne compte pas les commandes de fenêtre ; les en-têtes sont dessinés par l'appli.
- **Impact** : Navigation bloquée sur iPad ; Apple teste les applis iPhone sur iPad pendant la revue (refus probable).
- **Correctif** : Module natif local coin-fenetre : UIView.LayoutRegion.safeArea(cornerAdaptation:) d'iOS 26 ; EnTete, accueil et visionneuse s'en écartent.
- **Retest** : Retest sur simulateur iPad : Retour fonctionne, logo et en-têtes dégagés
- **Références** : App Review Guidelines 2.1
- **Tests** : IOS-001

## ANO-002 — Erreurs de chargement affichées comme des listes vides

**Gravité** : Medium · **Plateforme** : Web + Mobile · **Statut** : Corrigée sur les écrans qui comptent — reste les listes secondaires

- **Constat** : Quand l'API échoue, les listes s'affichent vides (« Aucune réservation ») au lieu de signaler l'erreur. Schéma relevé à ~45 endroits (site et appli).
- **Reproduction** : Forcer une réponse 500 sur mes_reservations puis ouvrir /reservations (WEB-016).
- **Cause** : Les chargements font `data ?? []` sans lire `error`.
- **Impact** : Information trompeuse : réservations, messages ou planning « disparus » ; doublons de demandes ; sur les écrans du prestataire, mène à ANO-003.
- **Correctif** : Lire `error` et afficher un état d'erreur avec « Réessayer » ; interdire l'enregistrement d'un formulaire dont le chargement a échoué.
- **Retest** : Site : réservations, litiges, favoris, notifications, conversation, prestations, vérification, planning ; pages serveur (recherche, fiche, demande, métiers) : une panne mène à la page d'erreur, un identifiant mal formé reste une 404. Mobile : conversation, litiges, favoris, prestations, vérification, planning (réservations et messages le faisaient déjà). Restent : sessions, blocages, catalogue de l'admin, régions. WEB-016 retesté.
- **Références** : OWASP A10:2025
- **Tests** : WEB-016, WEB-022

## ANO-006 — Le compartiment public `fiches` se listait

**Gravité** : Medium · **Plateforme** : API (Storage) · **Statut** : Corrigée — en production (migration poussée le 05/10)

- **Constat** : Un visiteur listait les fichiers de chaque dossier : photos d'une fiche pas encore publiée, et identifiants des comptes (noms des dossiers).
- **Reproduction** : anon.storage.from("fiches").list(<identifiant>) (API-016).
- **Cause** : Politique de lecture `fiches_lecture_publique` ouverte à tous, alors que l'affichage passe par l'adresse publique.
- **Impact** : Fuite de photos non publiées et énumération des identifiants de compte.
- **Correctif** : Lecture des objets réservée au propriétaire du dossier ; les adresses publiques restent servies.
- **Retest** : API-016 : 0 fichier ; pgTAP 10 ; pages publiques retestées (phase 3).
- **Références** : OWASP A01:2025
- **Tests** : API-016

## ANO-013 — Force brute et bourrage d’identifiants : protections à vérifier en production

**Gravité** : Medium · **Plateforme** : API (GoTrue) · **Statut** : Corrigée — CAPTCHA en ligne (site, builds 14 et suivantes) et exigé par Supabase depuis le 06/10 ; limites de débit par défaut gardées

- **Constat** : En local, aucune limite sur 35 mauvais mots de passe ; en production, seule la limite par adresse IP de Supabase s'applique. Pas de captcha (SCRUM-89), pas de verrouillage du compte.
- **Reproduction** : SES-099.
- **Cause** : Pas de captcha ; limite par IP seulement.
- **Impact** : Attaque distribuée sur les mots de passe ; création de comptes en masse.
- **Correctif** : Limites vues le 05/10 : valeurs par défaut, à garder (sur les réseaux mobiles, de nombreux abonnés partagent souvent une même adresse IP). CAPTCHA (hCaptcha ou Turnstile) : d'abord l'envoyer depuis le site et l'appli à l'inscription, la connexion et la réinitialisation (SCRUM-89), puis l'activer. Activé avant, il refuserait toutes les connexions.
- **Retest** : SES-099 : réglage vu dans le tableau de bord (capture du 05/10). CAPTCHA : CAPTCHA-001 à 004 (le jeton accompagne chaque formulaire) ; avec le CAPTCHA exigé par la base locale, acceptation et refus vérifiés sur le site et dans l’appli Android, widget et jeton vérifiés sur iOS (clé imposant la case à cocher).
- **Références** : ASVS V6.3, OWASP A07:2025
- **Tests** : SES-099

## ANO-014 — Pas de supervision des erreurs ni d’alertes de sécurité

**Gravité** : Medium · **Plateforme** : Exploitation · **Statut** : Corrigée (07/10) — supervision dans la base, sans nouveau sous-traitant ; mise en ligne : migration 20261009130000, site ; appli : build 17

- **Constat** : Aucune collecte des erreurs du site ni de l'appli (pas de Sentry ou équivalent), aucune alerte sur les échecs de connexion, les actions de l'équipe ou les pannes.
- **Reproduction** : Revue de la configuration et du code (SEC-013).
- **Cause** : Non mis en place.
- **Impact** : Une panne, une régression ou une attaque en production passerait inaperçue jusqu'au signalement d'un utilisateur.
- **Correctif** : Sentry (ou équivalent) pour le site et l'appli ; alertes Supabase (journaux d'authentification, erreurs) ; revue hebdomadaire du journal de l'équipe.
- **Retest** : Retest local : erreur du navigateur remontée, e-mail masqué, visible dans Administration → Supervision ; alertes (pic, erreur nouvelle, refus en série, équipe, authentification) une fois par 6 h (supabase/tests/20). Envoi des e-mails : clé Resend de la production
- **Références** : OWASP A09:2025
- **Tests** : SEC-013

## ANO-017 — Limite de demandes en attente contournée par concurrence

**Gravité** : Medium · **Plateforme** : API · **Statut** : Corrigée — en production (migration poussée le 05/10)

- **Constat** : 10 demandes simultanées d'un client chez un prestataire en ont créé 6 pour une limite de 3.
- **Reproduction** : FRAUD-002.
- **Cause** : Comptage puis insertion sans verrou.
- **Impact** : Inondation de demandes chez un prestataire.
- **Correctif** : Même verrou par prestataire avant de compter.
- **Retest** : FRAUD-002 : 3 sur 10.
- **Références** : OWASP A10:2025
- **Tests** : FRAUD-002

## ANO-018 — Un prestataire pouvait réserver sa propre fiche (et s’attribuer un avis)

**Gravité** : Medium · **Plateforme** : API · **Statut** : Corrigée — en production (migration poussée le 05/10)

- **Constat** : Rien n'interdisait à un prestataire de réserver sa fiche ; la prestation close, il pouvait laisser un avis sur lui-même.
- **Reproduction** : FRAUD-006 : 201.
- **Cause** : Pas de contrôle client ≠ propriétaire de la fiche.
- **Impact** : Notes gonflées, avis frauduleux.
- **Correctif** : Refus à la création (déclencheur reservations_pas_sa_fiche) et dans avis_guard ; message clair sur le site et l’appli.
- **Retest** : FRAUD-006 : 400 ; pgTAP 12.
- **Références** : Fraude métier
- **Tests** : FRAUD-006

## ANO-020 — Aucun plafond de dépôt par compte

**Gravité** : Medium · **Plateforme** : API · **Statut** : Corrigée — en production (migration poussée le 05/10)

- **Constat** : Un compte pouvait déposer sans limite (25 Mo par fichier dans la messagerie). Quarante dépôts remplissent l'offre gratuite de Supabase (1 Go) et bloquent les dépôts de tout le monde ; sur l'offre payante, la facture monte.
- **Reproduction** : UPL-010 : dépôts en rafale, aucun refus.
- **Cause** : Plafonds par fichier seulement, rien par compte (OWASP API4:2023, consommation de ressources).
- **Impact** : Indisponibilité des dépôts pour tous, ou coût de stockage.
- **Correctif** : Règle restrictive sur tout dépôt : 300 fichiers et 750 Mo par compte sur 24 h glissantes.
- **Retest** : UPL-010 : 300 acceptés puis refus ; contrôle en 0,2 ms ; pgTAP 13.
- **Références** : OWASP API4:2023
- **Tests** : UPL-010

## ANO-035 — Photos des fiches : originaux en vignettes, sans cache

**Gravité** : Medium · **Plateforme** : Web, mobile · **Statut** : Corrigée (07/10) — vignettes de 640 px créées à l’envoi (site ; appli : build 17), cartes avec repli sur l’original ; photos existantes : scripts/vignettes-existantes.mjs --ecrire --cache

- **Constat** : Les listes téléchargent les photos d'origine (jusqu'à 2 000 px, ~250 Ko) pour des vignettes de 331×145 ; en production elles sont servies avec cache-control: no-cache, donc revalidées et non gardées par le CDN.
- **Reproduction** : PERF-001, PERF-005 ; en-têtes vérifiés en production (lecture publique).
- **Cause** : Pas de vignette ; photos envoyées sans durée de cache longue.
- **Impact** : Données mobiles et temps d'affichage (LCP 2,5 s en 4G lente sur /recherche), coût de bande passante.
- **Correctif** : Fait : nouvelles photos de fiche envoyées avec une durée de cache d'un an (noms uniques). À faire : vignettes (transformation d'images de Supabase, offre Pro, ou vignette créée à l'envoi) ; remettre la durée de cache des photos existantes.
- **Retest** : Retest local : 14 photos, vignettes de 4 à 8 Ko au lieu de 12 à 67 Ko, cache d’un an ; cartes de /recherche servies en vignettes, repli sur l’original vérifié
- **Références** : Mission §23
- **Tests** : PERF-001, PERF-005

## ANO-036 — Contrastes insuffisants et liens repérables par la seule couleur

**Gravité** : Medium · **Plateforme** : Web, iOS, Android · **Statut** : Corrigée — site en ligne (05/10) ; appli : build 13

- **Constat** : Le gris des textes tertiaires (#8C8778) atteignait 4,48:1 sur les cartes du site (4,5:1 requis) et 3,52:1 sur les surfaces les plus claires de l'appli ; les liens dans le texte ne se distinguaient du texte que par leur couleur (1,16:1, 3:1 requis, sans soulignement).
- **Reproduction** : A11Y-001, A11Y-002, A11Y-010 (axe-core, calcul des jetons).
- **Cause** : Jetons de couleur choisis à l’œil ; liens sans soulignement.
- **Impact** : Lecture difficile pour les malvoyants et en plein soleil ; liens invisibles pour les daltoniens.
- **Correctif** : Site : --creme-3 = #9A9586 (≥ 4,66:1 sur toutes les surfaces), liens soulignés. Appli : texteTertiaire = #A09B8C (≥ 4,55:1).
- **Retest** : A11Y-001, A11Y-002 : 0 violation ; A11Y-010 : ≥ 4,55:1.
- **Références** : WCAG 1.4.1, 1.4.3
- **Tests** : A11Y-001, A11Y-002, A11Y-010

## ANO-038 — Erreurs de formulaire non annoncées aux lecteurs d’écran

**Gravité** : Medium · **Plateforme** : Web · **Statut** : Corrigée — site en ligne (05/10)

- **Constat** : Les messages d'erreur s'affichaient sous les champs sans leur être reliés ni être annoncés : 23 des 38 messages d'erreur du site n'avaient pas role="alert" ; la connexion et l'inscription n'indiquaient pas les champs en erreur.
- **Reproduction** : A11Y-006 : connexion envoyée vide, aucun aria-invalid ni zone d’alerte.
- **Cause** : Messages ajoutés visuellement seulement.
- **Impact** : Une personne aveugle ne sait pas pourquoi son envoi échoue.
- **Correctif** : Connexion et inscription : aria-invalid et aria-describedby sur les champs, role="alert" sur les messages ; role="alert" sur tous les autres messages d’erreur du site.
- **Retest** : A11Y-006 : 2 champs signalés, 2 messages annoncés.
- **Références** : WCAG 3.3.1, 4.1.3
- **Tests** : A11Y-006

## ANO-041 — Durées de conservation annoncées mais non appliquées

**Gravité** : Medium · **Plateforme** : Serveur · **Statut** : Partiellement corrigée (17/10)

- **Constat** : La politique annonce des durées (pièces d'identité supprimées 6 mois après la décision, notifications 12 mois, conversations 3 ans…) ; aucune tâche ne purge quoi que ce soit : tout est gardé sans limite.
- **Reproduction** : RGPD-007 : cron.job ne contient aucune purge.
- **Cause** : Durées encore entre crochets, non validées ; purge non développée.
- **Impact** : Engagement public non tenu ; plus de données exposées en cas d'incident, dont des pièces d'identité.
- **Correctif** : Faire valider les durées, puis une purge planifiée par une fonction serveur (le stockage interdit d'effacer les fichiers en SQL) : pièces de vérification d'abord.
- **Retest** : Migration 20261017120000 : tâche quotidienne « conservation » (notifications, signalements traités, litiges clos et leurs pièces, demandes sur les données traitées), durées réglables dans l’administration ; pgTAP 28. Les pièces d’identité sont effacées depuis le 13/10 (validation, 30 jours). Restent les réservations (un avis publié leur est lié) et le journal de l’équipe (inaltérable) : premières échéances en 2029, décision à prendre avant.
- **Références** : Loi 2008-12 art. 35
- **Tests** : RGPD-007

## ANO-043 — Aucune barrière avant mise en production

**Gravité** : Medium · **Plateforme** : CI/CD · **Statut** : Corrigée (barrière locale) ; CI à activer

- **Constat** : Le site se déployait et les applis se compilaient sans aucun contrôle : ni tests, ni vérification que les migrations étaient en production. Un site appelant des fonctions absentes de la base pouvait partir — c'est l'état actuel : 9 migrations locales manquent en production.
- **Reproduction** : CICD-001 : lecture des scripts ; scripts/controles.sh bloque sur les 9 migrations.
- **Cause** : Pas d’intégration continue ; scripts de déploiement sans étape de contrôle.
- **Impact** : Production cassée ou régression livrée sans le savoir.
- **Correctif** : scripts/controles.sh, appelé par deployer-site.sh, build-ios.sh et build-android.sh : migrations en production, traductions, types, tests de la base. Intégration continue proposée (docs/audit/2026-10-01/ci-propose.yml), à activer.
- **Retest** : CICD-001.
- **Références** : Mission §29
- **Tests** : CICD-001

## ANO-046 — Notifications lues affichées trop pâles

**Gravité** : Medium · **Plateforme** : Web · **Statut** : Corrigée — site en ligne (05/10)

- **Constat** : Les notifications déjà lues étaient rendues à 70 % d'opacité : leur date tombait à 3,27:1 (#706d6d sur #131945), sous le seuil de 4,5:1. Révélé par la campagne complète, où le compte de test a des notifications lues.
- **Reproduction** : REG-003 puis A11Y-002 : axe-core sur /notifications avec des notifications lues.
- **Cause** : Transparence appliquée à toute la ligne pour distinguer lu et non lu.
- **Impact** : Texte difficile à lire pour les malvoyants.
- **Correctif** : Plus de transparence : une pastille dorée signale les nouvelles notifications (l'annonce « Nouveau » pour les lecteurs d'écran existait déjà).
- **Retest** : REG-003 : campagne complète au vert, A11Y-002 sans violation.
- **Références** : WCAG 1.4.3
- **Tests** : A11Y-002, REG-003

## ANO-004 — Pages 404 et 500 par défaut de Next.js

**Gravité** : Low · **Plateforme** : Web · **Statut** : Corrigée

- **Constat** : Une adresse inconnue affiche la page 404 générique de Next.js, en anglais, sans en-tête ni lien de retour ; pas de page d'erreur propre au site.
- **Reproduction** : GET /page-qui-n-existe-pas (WEB-001).
- **Cause** : Pas de not-found.tsx ni de error.tsx dans l'application.
- **Impact** : Ergonomie et cohérence (langue, navigation) ; aucune fuite technique constatée.
- **Correctif** : Ajouter app/not-found.tsx et app/error.tsx, bilingues, avec l'en-tête du site.
- **Retest** : Pages 404 et d'erreur du site (et de l'administration), bilingues ; WEB-001 et WEB-002 retestés.
- **Références** : ASVS V16.5
- **Tests** : WEB-001, WEB-002

## ANO-005 — « Introuvable » répondu en erreur 500

**Gravité** : Low · **Plateforme** : API · **Statut** : Corrigée — en production (migration poussée le 05/10)

- **Constat** : 28 fonctions levaient « Introuvable » avec le code P0002, que PostgREST traduit en 500 : un objet absent passait pour une panne.
- **Reproduction** : rpc mon_litige avec un identifiant inexistant (API-005).
- **Cause** : Code SQL P0002 au lieu de PT404.
- **Impact** : Surveillance faussée (des 500 qui n’en sont pas), clients trompés sur la nature de l’erreur ; aucune fuite.
- **Correctif** : Migration 20261007140000 : PT404 (→ 404) partout ; l’indice « introuvable » ne change pas.
- **Retest** : API-005 : 404 + indice ; 110 tests pgTAP passent.
- **Références** : OWASP A10:2025
- **Tests** : API-005

## ANO-007 — Signalements en double sous concurrence

**Gravité** : Low · **Plateforme** : API · **Statut** : Corrigée — en production (migration poussée le 05/10)

- **Constat** : signaler() réutilisait le signalement ouvert, mais 10 appels simultanés en ont créé 9.
- **Reproduction** : 10 rpc signaler en parallèle (API-018).
- **Cause** : Contrôle puis insertion sans contrainte d’unicité (course).
- **Impact** : File de modération polluée ; contourne en partie la limite de 20 par jour.
- **Correctif** : Index unique partiel + reprise du signalement existant en cas de conflit.
- **Retest** : API-018 : 1 signalement ; pgTAP 10.
- **Références** : OWASP A10:2025
- **Tests** : API-018

## ANO-008 — Droits des visiteurs sur les tables privées et description de l’API

**Gravité** : Low · **Plateforme** : API · **Statut** : Corrigée — en production (migration poussée le 05/10)

- **Constat** : Les visiteurs avaient les droits SQL sur 11 tables privées (la RLS ne leur rendait aucune ligne) ; la description publique de l'API les détaillait.
- **Reproduction** : GET /rest/v1/ sans session (API-010).
- **Cause** : Droits par défaut de Supabase conservés.
- **Impact** : Aucune donnée lisible ; carte du schéma offerte, et une politique future trop large exposerait les données.
- **Correctif** : Retirer tous les droits des visiteurs sur ces tables.
- **Retest** : Description passée de 134 à 76 Ko ; pgTAP 02 et 10 ; pages publiques retestées.
- **Références** : OWASP A02:2025
- **Tests** : API-010

## ANO-009 — Aucune limite de débit sur les messages

**Gravité** : Low · **Plateforme** : API · **Statut** : Corrigée (07/10) — déclencheur messages_debit, 30 messages par minute (paramètre messagerie.messages_par_minute), hint « trop_vite » traduit sur le site et dans l’appli (build 17)

- **Constat** : Un compte peut envoyer des dizaines de messages par seconde (60 en 147 ms), chacun déclenchant une notification.
- **Reproduction** : 60 POST simultanés (API-017).
- **Cause** : Pas de limite par auteur côté base ; Supabase ne limite pas l’API REST.
- **Impact** : Harcèlement par rafale de messages et de notifications ; atténué par le blocage, la limite de 3 demandes en attente et de conversations ouvertes par jour.
- **Correctif** : Limiter par auteur (ex. 30 messages par minute) dans un déclencheur, indice « trop_vite ».
- **Retest** : Retest local : 6e message refusé avec une limite à 5 ; l’autre partie écrit normalement ; messages écrits par le serveur non comptés (supabase/tests/21)
- **Références** : API4:2023
- **Tests** : API-017

## ANO-019 — Pièce déposée sans message : impossible à retirer

**Gravité** : Low · **Plateforme** : API · **Statut** : Corrigée — règles et site en production (05/10) ; appli : build 13

- **Constat** : Le site et l'appli déposent la pièce puis publient le message (ou la réponse au litige) ; si la publication échoue — contrepartie qui a bloqué l'auteur, réseau, litige clos — ils retirent la pièce. Aucune règle ne permettait ce retrait : il échouait sans erreur.
- **Reproduction** : UPL-009 : dépôt dans la conversation, puis DELETE par son auteur : la pièce reste.
- **Cause** : Pas de règle de suppression sur les stockages messages et litiges ; litiges : aucun ménage côté client.
- **Impact** : Pièce restée lisible dans le dossier de la conversation par l'autre partie, y compris celle qui avait bloqué l'auteur ; stockage consommé.
- **Correctif** : Règles « retrait d'une pièce non publiée par son auteur » (messages, litiges) ; ménage ajouté au site et à l'appli pour les litiges.
- **Retest** : UPL-009 : retirée ; pièce publiée toujours intouchable ; pgTAP 13.
- **Références** : Mission §13
- **Tests** : UPL-009

## ANO-022 — Nom de fichier très long : erreur 500 du stockage

**Gravité** : Low · **Plateforme** : API · **Statut** : Corrigée — en production (migration poussée le 05/10)

- **Constat** : Un nom de 1 100 caractères faisait échouer le stockage lui-même (500) au lieu d'un refus.
- **Reproduction** : UPL-006.
- **Cause** : Limite du service de stockage, atteinte avant tout contrôle.
- **Impact** : Aucune donnée touchée ; erreur serveur exploitable seulement pour du bruit.
- **Correctif** : Noms limités à 300 caractères dans la règle restrictive de dépôt (les clients en produisent moins de 80).
- **Retest** : UPL-006 : 400.
- **Références** : Mission §26
- **Tests** : UPL-006

## ANO-024 — La session survivait à la désinstallation de l’appli (iOS)

**Gravité** : Low · **Plateforme** : iOS · **Statut** : Corrigée — build 13

- **Constat** : Le trousseau d'iOS n'est pas effacé quand on supprime l'appli : réinstallée, elle rouvrait la session de la personne précédente.
- **Reproduction** : IOS-012 : désinstaller, réinstaller, lancer : connecté.
- **Cause** : Session gardée dans le trousseau, sans marque d’installation.
- **Impact** : Une personne qui supprime l'appli pour se déconnecter ne l'est pas ; le suivant qui l'installe sur le téléphone retrouve son compte.
- **Correctif** : Marque d'installation dans AsyncStorage (effacé avec l'appli) : sans elle, la session héritée est effacée avant toute lecture. Les testeurs actuels devront se reconnecter une fois.
- **Retest** : IOS-012 : trousseau purgé, appli déconnectée ; redémarrage simple : session gardée.
- **Références** : MASVS-STORAGE
- **Tests** : IOS-012

## ANO-027 — Photos privées et pièces d’identité restaient dans le cache d’images après déconnexion (Android)

**Gravité** : Low · **Plateforme** : Android · **Statut** : Corrigée — build 13

- **Constat** : React Native affiche les images avec Fresco, qui les garde sur le disque (cache/image_cache) : photos des conversations, pièces de litige, pièces d'identité du dossier de vérification. Elles y restaient après la déconnexion.
- **Reproduction** : AND-007 : photo privée retrouvée octet pour octet dans le cache après déconnexion.
- **Cause** : Cache disque de Fresco jamais vidé.
- **Impact** : Sur un téléphone partagé ou extrait, images privées lisibles après le départ de la personne.
- **Correctif** : Fonction native viderCacheImages() (module sans-cache-http), appelée à la déconnexion et à la suppression du compte.
- **Retest** : AND-007 : 0 fichier dans le cache après déconnexion.
- **Références** : MASVS-STORAGE-2
- **Tests** : AND-007

## ANO-028 — Permissions Android superflues

**Gravité** : Low · **Plateforme** : Android · **Statut** : Corrigée — build 13

- **Constat** : Le manifeste déclarait la superposition à d'autres applis (SYSTEM_ALERT_WINDOW), le micro et la biométrie, que l'appli n'utilise pas : la fiche Play Store les affiche.
- **Reproduction** : AND-001.
- **Cause** : Valeurs par défaut du gabarit Expo et des modules (sélecteur de photos, SecureStore).
- **Impact** : Méfiance des utilisateurs, surface inutile.
- **Correctif** : android.blockedPermissions dans app.json. Le micro reste déclaré sur iOS : sans cette phrase, Apple refuse un binaire contenant du code de capture vidéo (jamais demandé à l’usage).
- **Retest** : AND-001 : absentes de l’APK.
- **Références** : MASVS-PLATFORM-1
- **Tests** : AND-001

## ANO-029 — Sauvegarde automatique Android sans règles

**Gravité** : Low · **Plateforme** : Android · **Statut** : Corrigée — build 13

- **Constat** : allowBackup=true sans règles d'exclusion : Google Drive et le transfert d'appareil emportaient les données de l'appli (préférences, AsyncStorage, texte chiffré de la session, inutilisable ailleurs).
- **Reproduction** : AND-002.
- **Cause** : Valeur par défaut d’Expo.
- **Impact** : Restauration d’une session chiffrée illisible sur un autre appareil ; données recopiées sans besoin.
- **Correctif** : allowBackup=false (rien à sauvegarder : la session se rouvre en se connectant).
- **Retest** : AND-002 : « Backup is not allowed ».
- **Références** : MASVS-STORAGE-2
- **Tests** : AND-002

## ANO-030 — Android : croix de fermeture de la connexion sous la barre d’état

**Gravité** : Low · **Plateforme** : Android · **Statut** : Corrigée — build 13

- **Constat** : Présentée en modale plein écran (bord à bord imposé depuis Android 15), la connexion n'appliquait pas la marge de la barre d'état : la croix se trouvait sous l'heure et la batterie.
- **Reproduction** : AND-011.
- **Cause** : Marge haute absente (sur iOS, la feuille modale la donne).
- **Impact** : Fermeture difficile.
- **Correctif** : Marge de la barre d'état ajoutée sur Android.
- **Retest** : AND-011 : croix visible, fermeture fonctionnelle.
- **Références** : Mission §24
- **Tests** : AND-011

## ANO-031 — Notifications : envoi à Expo sans jeton d’accès

**Gravité** : Low · **Plateforme** : Serveur · **Statut** : Code prêt — en production (05/10) ; jeton Expo à créer puis activer

- **Constat** : Le service de notifications d'Expo accepte un envoi de quiconque connaît le jeton d'un téléphone : un tiers qui en obtiendrait un pourrait écrire au nom de Presta Konnect.
- **Reproduction** : NOTIF-005 (revue).
- **Cause** : « Enhanced Security for Push Notifications » non activé ; la fonction d'envoi n'envoie pas de jeton.
- **Impact** : Hameçonnage ciblé, à condition de connaître un jeton (protégé par les règles d’accès).
- **Correctif** : envoyer_expo envoie le jeton d'accès s'il est rangé dans Vault (« expo_access_token »). À faire : créer le jeton sur expo.dev, le ranger dans Vault, puis activer le réglage du projet.
- **Retest** : pgTAP 14 : en-tête présent seulement avec le jeton.
- **Références** : Mission §20
- **Tests** : NOTIF-005

## ANO-032 — Extrait des messages sur l’écran verrouillé (Android)

**Gravité** : Low · **Plateforme** : Android, serveur · **Statut** : Corrigée — build 13 (Android)

- **Constat** : Une notification de message montre l'expéditeur et les 140 premiers caractères. Android l'affichait en entier sur l'écran verrouillé ; le texte transite par Expo, Apple et Google.
- **Reproduction** : NOTIF-001.
- **Cause** : Canal de notifications créé sans visibilité restreinte.
- **Impact** : Lecture d'un message privé par quiconque voit le téléphone.
- **Correctif** : Canal Android en visibilité « privée » : contenu masqué sur écran verrouillé sécurisé (nouvelles installations). iOS le fait déjà par défaut (aperçus « si déverrouillé »). À déclarer : Expo, Apple, Google comme sous-traitants (phase 15).
- **Références** : RGPD art. 25, Mission §20
- **Tests** : NOTIF-001

## ANO-033 — Déconnexion hors ligne : le téléphone reste inscrit aux notifications

**Gravité** : Low · **Plateforme** : iOS, Android · **Statut** : Corrigée (07/10) — appareils liés à leur session (appareils.session_id, posé par le serveur) : une session fermée ne reçoit plus rien ; l’appli finit la déconnexion au retour du réseau (build 17)

- **Constat** : La déconnexion retire le jeton de notification avant de fermer la session ; sans réseau, ce retrait échoue et le téléphone continue de recevoir les notifications du compte.
- **Reproduction** : NOTIF-003 (revue).
- **Cause** : Retrait possible seulement avec la session ouverte.
- **Impact** : Notifications du compte visibles par la personne suivante sur le téléphone.
- **Correctif** : Recommandé : retenir le jeton à libérer et le retirer à la reconnexion au réseau (fonction serveur dédiée), ou lier le jeton à la session et ne plus envoyer quand elle est fermée.
- **Retest** : Retest local : session ouverte, l’appareil reçoit ; session supprimée, plus rien ; session imposée par le client ignorée (supabase/tests/21). Fin de déconnexion hors ligne : vérification sur téléphone avec la build 17
- **Références** : Mission §20
- **Tests** : NOTIF-003

## ANO-034 — Pages connectées du site : le pied de page sautait au chargement

**Gravité** : Low · **Plateforme** : Web · **Statut** : Corrigée — site en ligne (05/10)

- **Constat** : Pendant le chargement côté client, le contenu est court : le pied de page s'affichait en haut, puis était repoussé par la liste chargée. CLS 0,11 à 0,22 (seuil Google : 0,1).
- **Reproduction** : PERF-002 ; diagnostic : décalage du footer.pied.
- **Cause** : Contenu sans hauteur minimale.
- **Impact** : Mauvais score Web Vitals, clics manqués.
- **Correctif** : Contenu du site à hauteur d'écran au minimum : le pied de page commence sous la ligne de flottaison.
- **Retest** : PERF-002 : CLS 0 sur les quatre pages.
- **Références** : Web Vitals
- **Tests** : PERF-002

## ANO-037 — Attributs ARIA invalides

**Gravité** : Low · **Plateforme** : Web · **Statut** : Corrigée — site en ligne (05/10)

- **Constat** : Les choix « Je réserve / Je suis prestataire » (role=radio) portaient aussi aria-pressed ; la recherche de l'administration portait aria-expanded (interdit sur un champ de recherche) et un aria-controls vers une zone absente.
- **Reproduction** : A11Y-001, A11Y-002.
- **Cause** : Attributs ajoutés sans vérifier le rôle.
- **Impact** : Annonces incohérentes des lecteurs d’écran.
- **Correctif** : aria-pressed retiré, groupe nommé « Type de compte » ; aria-expanded retiré, aria-controls posé seulement quand les résultats existent.
- **Retest** : A11Y-001, A11Y-002 : 0 violation.
- **Références** : WCAG 4.1.2
- **Tests** : A11Y-001, A11Y-002

## ANO-039 — Cookies : deux non annoncés, durée de session supérieure à l’annonce

**Gravité** : Low · **Plateforme** : Web · **Statut** : Corrigée — site en ligne (05/10)

- **Constat** : Le site posait presta-activite et presta-ouverture (limites de session) que la politique ne mentionnait pas, et un cookie de session de 400 jours pour « un an au plus » annoncé.
- **Reproduction** : RGPD-001.
- **Cause** : @supabase/ssr impose 400 jours ; cookies de limites ajoutés après la rédaction de la politique.
- **Impact** : Information incomplète des personnes.
- **Correctif** : Politique (§11) complétée ; durée des cookies de session ramenée à un an à l’écriture (bornerDuree).
- **Retest** : RGPD-001 : 365 j, cookies tous annoncés.
- **Références** : Loi 2008-12, Politique §11
- **Tests** : RGPD-001

## ANO-040 — Export des données incomplet

**Gravité** : Low · **Plateforme** : Serveur · **Statut** : Corrigée — en production (migration poussée le 05/10)

- **Constat** : L'export préparé par l'équipe pour une demande d'accès omettait les avis reçus, litiges, devis, signalements, blocages, le dossier de vérification et la liste des fichiers.
- **Reproduction** : RGPD-005.
- **Cause** : Fonction écrite pour les données principales.
- **Impact** : Réponse incomplète à une demande d'accès.
- **Correctif** : Rubriques ajoutées, en s'en tenant à la personne : avis reçus sans leur auteur, ses seuls messages de litige (jamais les notes internes), liste des fichiers. Périmètre à valider.
- **Retest** : RGPD-005 : 18 rubriques, aucune absente.
- **Références** : Loi 2008-12 art. 62
- **Tests** : RGPD-005

## ANO-042 — Adresse e-mail non modifiable par la personne

**Gravité** : Low · **Plateforme** : Web, mobile · **Statut** : Corrigée (07/10) — Mon compte (site) et Réglages → Adresse e-mail (appli, build 17), mot de passe actuel exigé ; modèle bilingue « Change Email Address » à coller dans Supabase

- **Constat** : Nom, téléphone, fiche et mot de passe se modifient seuls ; l'adresse e-mail non : il faut écrire à l'équipe.
- **Reproduction** : RGPD-008.
- **Cause** : Fonction non développée.
- **Impact** : Rectification plus lente ; charge pour l’équipe.
- **Correctif** : Changement d’adresse avec confirmation sur l’ancienne et la nouvelle (Supabase le permet).
- **Retest** : Retest local (e2e/adresse.spec.ts) : mauvais mot de passe refusé, puis adresse changée par les liens reçus. Constat : Supabase Auth v2.197 en local valide dès le premier lien malgré « Secure email change », d’où le mot de passe exigé
- **Références** : Loi 2008-12 art. 68
- **Tests** : RGPD-008

## ANO-044 — Pas de lint ni de tests unitaires JS

**Gravité** : Low · **Plateforme** : Code · **Statut** : Corrigée (08/10) — oxlint (TypeScript, hooks, accessibilité, Next ; 0 erreur, 17 avertissements) et Vitest (14 tests des schémas et utilitaires), dans scripts/controles.sh avant chaque mise en production

- **Constat** : Aucune configuration ESLint ; aucun test unitaire des schémas, utilitaires et règles côté client. Les tests reposent sur la base (pgTAP) et le bout en bout.
- **Reproduction** : CODE-002, CODE-003.
- **Cause** : Outillage non mis en place.
- **Impact** : Défauts simples détectés tard.
- **Correctif** : ESLint (règles React, hooks, accessibilité) ; Vitest pour les schémas et utilitaires partagés.
- **Retest** : Corrections apportées : 2 liens internes, 2 appels fetch, 3 scripts ; exceptions justifiées en commentaire
- **Références** : Mission §28
- **Tests** : CODE-002, CODE-003

## ANO-045 — Ni préproduction ni procédure de retour arrière de la base

**Gravité** : Low · **Plateforme** : CI/CD · **Statut** : Corrigée en partie (07/10) — sauvegarde de la production avant chaque push (scripts/pousser-migrations.sh), procédure écrite (docs/exploitation/retour-arriere.md) ; préproduction : décision de l’entreprise

- **Constat** : Les changements passent de la base locale à la production ; les migrations sont à sens unique, sans sauvegarde systématique avant de les pousser.
- **Reproduction** : CICD-003.
- **Cause** : Environnement unique de production.
- **Impact** : Retour arrière lent en cas de migration fautive.
- **Correctif** : Projet ou branche Supabase de préproduction ; sauvegarde (pg_dump) avant chaque supabase db push ; procédure écrite de retour arrière (Vercel, base, applis).
- **Retest** : Dump vérifié sur la base locale
- **Références** : Mission §29
- **Tests** : CICD-003

## ANO-047 — Barrière de mise en production inutilisable dans un terminal

**Gravité** : Low · **Plateforme** : CI/CD · **Statut** : Corrigée

- **Constat** : scripts/controles.sh s'arrêtait dès sa première étape sur « SyntaxError: Unexpected end of JSON input » quand on le lançait depuis un terminal : ni déploiement du site ni build possibles par les scripts.
- **Reproduction** : Signalé à l'usage le 05/10 ; reproduit avec env -u AI_AGENT -u CLAUDECODE ./scripts/controles.sh.
- **Cause** : La CLI Supabase répond en JSON quand elle se croit pilotée par un agent (variables AI_AGENT, CLAUDECODE) et par un tableau sinon. Le script, écrit et testé sous agent, ne lisait que le JSON : défaut du correctif d'ANO-043.
- **Impact** : Barrière fermée par erreur : rien n'est parti sans contrôle, mais rien ne pouvait partir.
- **Correctif** : Format demandé explicitement (--output-format json) ; message clair si la réponse reste illisible.
- **Retest** : CICD-001 rejoué hors agent : au vert (74 migrations en production) ; bloque sur une migration factice ; puis sous agent.
- **Références** : Mission §34
- **Tests** : CICD-001

## ANO-012 — Réutilisation d’un jeton de renouvellement : la lignée n’est pas révoquée

**Gravité** : Informational · **Plateforme** : API (GoTrue) · **Statut** : Constat

- **Constat** : Rejouer un ancien jeton de renouvellement est refusé, mais ne révoque pas la session légitime ; juste après une rotation, le parent rend la session active (choix de GoTrue).
- **Reproduction** : SES-005.
- **Cause** : Comportement de GoTrue.
- **Impact** : Une tentative de vol détectée ne coupe pas la session ; fenêtre courte.
- **Correctif** : Rien à changer côté application ; à suivre dans les versions de Supabase Auth.
- **Références** : RFC 9700 §4.14
- **Tests** : SES-005

## ANO-015 — Dépendances des outils de build Expo : uuid (modéré), node-forge (haut)

**Gravité** : Informational · **Plateforme** : Outillage · **Statut** : Constat

- **Constat** : uuid < 11.1.1 (contrôle de taille manquant quand un tampon est fourni), tiré par xcode@3.0.1 d'Expo ; node-forge ≤ 1.4.0 (vérification de signature RSA trop permissive), tiré par @expo/cli. Aucune version corrigée de node-forge publiée au 02/10/2026.
- **Reproduction** : pnpm audit --prod (SEC-008, CODE-004).
- **Cause** : Dépendances transitives des outils Expo (compilation, serveur de développement).
- **Impact** : Aucun pour les utilisateurs : outils de compilation, absents du paquet de l'appli et du site.
- **Correctif** : Suivre les mises à jour d’Expo ; relancer pnpm audit avant chaque build.
- **Références** : OWASP A03:2025
- **Tests** : SEC-008, CODE-004

## ANO-021 — Contenu des fichiers non vérifié par le serveur

**Gravité** : Informational · **Plateforme** : API · **Statut** : Acceptée (17/10) — dépend de l’offre Pro de Supabase (transformation d’images)

- **Constat** : Le stockage se fie au type annoncé : du HTML ou du SVG annoncé image/png est accepté, un fichier vide aussi. Le site et l'appli réencodent pourtant toute photo en JPEG et lisent l'en-tête des PDF : seul un client modifié peut le faire.
- **Reproduction** : UPL-004, UPL-005.
- **Cause** : Fonctionnement de Supabase Storage (pas d’analyse du contenu).
- **Impact** : Faible : le fichier est servi avec le type annoncé, aucun script ne s'exécute (Chromium) ; il reste visible du seul dossier concerné.
- **Correctif** : Accepté en l'état. À terme : servir les photos publiques réencodées (transformation d'images Supabase), et en-tête nosniff — absent du stockage de Supabase, en production comme en local.
- **Retest** : Production (passif) : photo publique servie en image/jpeg, sans nosniff. 17/10 : le stockage de Supabase n’analyse pas le contenu et n’envoie pas nosniff ; la seule parade côté serveur (servir des photos réencodées) exige l’offre Pro, attendue pour les sauvegardes (OPS-01).
- **Références** : Mission §13
- **Tests** : UPL-004, UPL-005

## ANO-025 — Manifeste de confidentialité : données collectées non déclarées

**Gravité** : Informational · **Plateforme** : iOS · **Statut** : Corrigée — build 26

- **Constat** : PrivacyInfo.xcprivacy déclare les API à raison obligatoire, mais une liste vide de données collectées.
- **Reproduction** : IOS-006.
- **Cause** : Manifeste généré par Expo, non complété.
- **Impact** : Rapport de confidentialité d'Xcode incomplet ; aucune incidence sur l'étiquette App Store, déclarée à part.
- **Correctif** : Déclarer e-mail, nom, téléphone, photos, contenus, identifiant (liés à l'utilisateur, non utilisés pour le suivi), en cohérence avec l'étiquette App Store.
- **Retest** : app.json (ios.privacyManifests) : 12 types de données, liés à la personne, sans suivi, finalité « fonctionnement de l’app », comme l’étiquette de la fiche App Store (docs/app-store/fiche-app-store.md).
- **Références** : Exigence Apple
- **Tests** : IOS-006

## ANO-026 — Capture du sélecteur d’applis : la dernière page est enregistrée

**Gravité** : Informational · **Plateforme** : iOS, Android · **Statut** : Corrigée — build 26

- **Constat** : En passant en arrière-plan, iOS enregistre une image de l'écran (par exemple une conversation) dans le conteneur de l'appli, affichée dans le sélecteur d'applis.
- **Reproduction** : IOS-014.
- **Cause** : Comportement standard d’iOS.
- **Impact** : Visible par qui tient le téléphone déverrouillé ; lisible sur un appareil extrait.
- **Correctif** : Facultatif : masquer le contenu (voile ou écran neutre) au passage en arrière-plan, au moins sur la messagerie et les pièces.
- **Retest** : 17/10, simulateur iOS : le voile JavaScript (CacheApercu, depuis le 26/09) arrivait après la photo d’iOS ; un voile natif posé à la désactivation de la scène (module sans-cache-http) donne une capture SplashBoard crème, sans contenu. Android 13+ : setRecentsScreenshotEnabled(false), compilé, non essayé sur appareil.
- **Références** : MASTG-TEST-0059, MASTG-TEST-0010
- **Tests** : IOS-014, AND-012
