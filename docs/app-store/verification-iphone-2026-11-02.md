# Contrôle physique iPhone — 2 novembre 2026

Appareil : iPhone 17 Pro, iOS 26.7.1, connecté en USB, appairé et
déverrouillé, Mode développeur actif. Application installée et contrôlée :
**Presta Konnect 1.0.0 (28), `sn.presta.app`**.

Ces résultats ne concernent pas le paquet de recette 1.0.0 (1),
`sn.presta.recette`, qui n'est pas installé sur ce téléphone.

## Méthode

Inventaire et lancement avec les outils Apple. Observation directe de
l'écran physique par l'aperçu USB QuickTime ; aucun enregistrement vidéo
n'est démarré. L'utilisateur effectue les gestes tactiles demandés, puis
chaque écran est contrôlé dans cet aperçu.

Device Hub indique que sa fonction de partage d'écran exige iOS 27. Cette
limite de l'outil ne signifie pas que Presta exige iOS 27 : l'application
fonctionne ici sous iOS 26.7.1. L'aperçu USB QuickTime fournit une autre
méthode d'observation avec le système actuel.

## Résultats observés

| Contrôle | Résultat |
|---|---|
| Lancement | Réussi ; aucun écran initial bloqué ni fermeture observée |
| Accueil | Interface en anglais, catégories et prestataires populaires chargés |
| Recherche par défaut | Bouton Search touché sur le téléphone ; liste affichée, compteur « 9 verified » |
| Cartes visibles | Noms, métiers, images, tarifs et disponibilités affichés lisiblement |
| Fiche publique | Studio Teranga ouvert depuis la liste ; photo, catégorie, zone, dates et prestation chargées |
| Cohérence du prix | Prix de départ de 50 000 FCFA dans la liste, la prestation et le pied de fiche |
| Journaux système | Aucun fichier retourné par l'inventaire filtré sur « Presta » ; cela ne prouve pas une absence historique de crash |

Aucun débordement bloquant n'a été observé sur les éléments visibles.
Les filtres avancés, le défilement intégral, toutes les tailles de texte,
VoiceOver et les performances ne sont pas validés par ces observations.
La tentative d'audit dans Accessibility Inspector n'a pas fourni de compte
rendu exploitable ; elle n'est pas déclarée réussie.

## Contenu de démonstration

La présentation de Studio Teranga porte la mention « Profil de démonstration ».
Le badge « Verified by Presta » a été observé comme élément d'interface ; ce
contrôle n'atteste pas l'identité réelle du prestataire. Il ne permet pas non
plus de dénombrer tous les profils fictifs du catalogue. Leur traitement et
les interactions autorisées aux testeurs restent à décider avant l'ouverture
publique.

## Limites et suite

Les boutons de devis, réservation et message n'ont pas été déclenchés dans
ce parcours. Aucun parcours transactionnel de production n'est effectué.
Le lancement utilise les mécanismes habituels de session et de notifications
de l'application : ce rapport ne prétend pas qu'aucune métadonnée automatique
n'a pu être actualisée.

L'archive de recette pour iPhone physique a été compilée sans signature et
contrôlée séparément : iPhoneOS/arm64, minimum iOS 16.4, backend isolé.
L'API Apple renvoie encore `PLA_NOT_ACCEPTED` pour le portail des signatures.
Les essais fictifs complets, les notifications, la suppression et les
permissions restent à réaliser après signature et installation de la recette.

Les captures et relevés détaillés sont conservés dans le dossier opérationnel
de l'audit du 2 novembre, `verification-iphone`. Aucun code applicatif n'est
modifié par ce contrôle.
