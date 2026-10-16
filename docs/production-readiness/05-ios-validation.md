# 05 — Validation de l'application iOS

Application **Expo SDK 57 / React Native 0.86.3**, identifiant `sn.presta.app`, version 1.0.0,
cible iOS 16.4 et plus, iPhone + iPad (`supportsTablet`). Outils disponibles et utilisés : Xcode
(xcodebuild, simulateurs iOS 27 iPhone 18 Pro et iPad Pro 13"), `codesign`, `plutil`, API App Store
Connect (clé d'équipe, lecture). **Aucun appareil physique** n'était disponible pour cet audit.

## 1. Compilation et configuration Release

| Contrôle | Méthode | Résultat |
|---|---|---|
| Compilation Release (simulateur) du code actuel | `xcodebuild -configuration Release`, 16/10 | **Réussie** |
| Archive Debug | `xcodebuild -configuration Debug` | Échoue à l'édition des liens (RNSVG / cœur RN publié en *release*) — **attendu** : le projet n'utilise que des builds Release ; sans effet sur la distribution |
| Dépendance au développement | `app.config` intégré : adresse Supabase de la cible choisie à la compilation ; pas de menu de développement en Release ; garde de `build-ios.sh` contre les archives React Native *debug* (cause des plantages des builds 19–20) | Vérifié |
| Build distribuée (IPA 23) | `codesign -d --entitlements` | `aps-environment = production`, `get-task-allow = false`, équipe `8752P326JS` |
| Version et numéro de build | Info.plist + App Store Connect | 1.0.0 (23) ; numéros gérés à distance (EAS / script) |
| Conformité export | `ITSAppUsesNonExemptEncryption = false` | Justifié (aucun chiffrement propre) |
| Transport | `NSAllowsArbitraryLoads = false`, `NSAllowsLocalNetworking = true` | HTTPS obligatoire hors réseau local |
| Schémas d'URL | `presta`, `sn.presta.app` | Liens de réinitialisation en PKCE |
| Permissions | photothèque, appareil photo ; micro **retiré** (inutilisé) | Demandées au moment du geste (vérifié au simulateur) |
| Manifeste de confidentialité | `PrivacyInfo.xcprivacy` : pas de suivi | Étiquette App Store Connect à remplir (ANO-025) |
| Cycle de vie des scènes (iOS 26+) | greffon `cycle-de-vie-scene.js` | Présent ; l'appli démarre (vérifié) |

## 2. Fonctionnement vérifié au simulateur (iPhone 18 Pro, iOS 27, build Release, base locale)

| Parcours | Résultat |
|---|---|
| Lancement, accueil, onglets, connexion (compte de test local) | Réussi |
| Profil : en-tête (bannière, photo, complétion) | Réussi |
| Modifier mon profil : autorisation photos au geste, choix, **recadrage** 1:1 (guide rond) et 3:1, zoom, déplacement, envoi, aperçu | Réussi — fichiers 2000 × 667 (bannière) et carrés en base |
| Bannière affichée au rapport 3:1 sur le profil | Réussi |

Vérifiés lors des campagnes précédentes et non rejoués ici (code inchangé dans ces zones) :
iPad (deux colonnes, commandes de fenêtre, `docs/ipad/rapport-2026-10-12.md`), clavier et marges de
sécurité, mode hors ligne et reprise, navigation profonde (audit du 01/10, domaine MOB).

## 3. Sécurité locale (MASVS-STORAGE, MASVS-NETWORK)

- Session dans le trousseau, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, découpée en morceaux si longue.
- `AsyncStorage` : seulement l'introduction vue, la région choisie, une marque d'installation.
- Cache HTTP désactivé et purgé au lancement (`modules/sans-cache-http`, ANO-023).
- Aucun `console.*` dans le code de l'appli.
- Déconnexion hors ligne terminée au retour du réseau (`finirDeconnexionEnAttente`).

## 4. Distribution

| Élément | État |
|---|---|
| TestFlight | builds 13 à 23 « VALID » ; **19 et 20 plantent au lancement** et restent installables → à **expirer** dans App Store Connect |
| Build 24 | **à produire** : `expo-crypto` (module natif), recadrage, permission micro retirée, téléphone masqué |
| Clé push APNs | `2VY6KD44AV`, déposée chez Expo ; envoi réel **non vérifié** (pas d'appareil) |
| Compte Apple | Individuel, au nom de Khady Drame |
| Soumission publique | étiquette de confidentialité, captures iPad et iPhone, textes de la fiche à préparer |

## 5. Non vérifié — ne pas considérer comme validé

- Réception d'une notification push réelle et ouverture de l'appli depuis la notification.
- Comportement sur appareil physique (performances, mémoire, appareil photo réel).
- Versions d'iOS antérieures à 27 (16.4 minimum déclaré) : aucun simulateur ancien installé.
- Réseau lent (pas de conditionneur réseau disponible en ligne de commande).
- Android : APK du 08/10, **pas reconstruite** avec les changements récents.
