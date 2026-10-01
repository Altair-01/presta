# Anomalies — audit du 1er octobre 2026

Classées par gravité. Chaque anomalie a été reproduite avant toute correction.

## ANO-003 — Planning hebdomadaire : enregistrement en deux temps, perte possible

**Gravité** : High · **Plateforme** : Web + Mobile · **Statut** : Corrigée — migration 20261007130000 à pousser AVANT de déployer le site et l’appli

- **Constat** : Enregistrer le planning supprime toutes les plages puis réinsère celles affichées, en deux requêtes séparées ; et un chargement raté affiche tous les jours fermés.
- **Reproduction** : Couper le réseau entre la suppression et l'insertion, ou enregistrer après un chargement raté : le planning est vidé.
- **Cause** : Deux appels indépendants (delete puis insert) côté client, sans transaction ; erreur de chargement ignorée (ANO-002).
- **Impact** : Le prestataire perd ses disponibilités : plus aucune demande possible chez lui, sans qu'il le sache.
- **Correctif** : Une fonction serveur `enregistrer_semaine` qui remplace le planning dans une seule transaction ; chargement contrôlé avant tout enregistrement.
- **Retest** : WEB-021 et WEB-022 passent ; pgTAP 09_planning : une plage invalide fait échouer tout l’enregistrement, l’ancien planning reste. Mobile : même correction, contrôle de types ; à vérifier sur la build 13.
- **Références** : OWASP A10:2025 (transactions interrompues)
- **Tests** : WEB-021, WEB-022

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
