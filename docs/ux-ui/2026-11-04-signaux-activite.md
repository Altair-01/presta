# Signaux d’activité et contexte des réservations — 4 novembre 2026

Lot web issu de la revue UX/UI, indépendant des corrections natives de la PR #17.

| Before | After | Why |
| --- | --- | --- |
| Alertes cachées dans le menu du compte | Cloche permanente et compteur, accès Messages sur petit écran | Repérer une activité sans ouvrir un menu |
| Aucun nombre de messages dans la navigation web | Nombre de messages non lus, actualisé en direct et au retour | Donner un signal utile entre deux visites du fil |
| Réservation choisie perdue à l’entrée du fil | Identifiant conservé depuis Réservations, Mon activité et les notifications ; titre et actions cohérents | Éviter une action sur une autre réservation |
| Réglages avant la liste des alertes | Liste prioritaire, réglages repliés et accès direct | Donner la priorité aux événements reçus |
| Lecture optimiste sans retour fiable | Confirmation serveur, erreur visible et possibilité de réessayer | Ne pas faire disparaître une alerte en cas d’échec |

Les compteurs distinguent une valeur inconnue de zéro, ignorent les réponses anciennes et sont isolés par compte. Le fournisseur temps réel n’est monté que dans l’espace connecté. Les notifications sont filtrées par destinataire, y compris sous une session d’administration. Les litiges passent par `mes_litiges` ; aucune lecture directe de leur table et aucune migration.

Une réservation explicitement inconnue, supprimée ou inaccessible ne se rabat pas sur une autre. Une lecture réseau en échec propose de réessayer. Les règles métier restent contrôlées par le serveur.

## Vérifications

- 113 tests unitaires réussis, dont 13 nouveaux ; TypeScript web et mobile, traductions et lint vérifiés.
- Compilation Next.js réussie sous configuration de recette isolée ; aucun déploiement public.
- Navigateur de recette : compte client fictif, lien du 25 novembre, sélection invalide, arrivée d’un message sans rechargement, acquittement d’une alerte, français/anglais, menu au clavier.
- Largeurs 320, 390, 720 et 1440 px. Les signaux et le bouton de compte mesurent 44 × 44 px à 320 px, sans débordement horizontal.
- Deux nouveaux parcours E2E destinés au runner isolé : actualisation et échec d’acquittement ; sélection future sans action héritée d’une réservation du jour.
- Journalisation des arguments des Server Functions désactivée en développement : l’action d’ouverture de session reçoit des jetons.

## Limites et contre-revue

La validation responsive dans le navigateur ne remplace pas les essais sur Safari iPhone ou Chrome Android réel. Aucun test de lecteur d’écran ni mesure de fluidité. Les erreurs réseau sont couvertes par les tests de CI, sans coupure réelle du réseau du téléphone.

Les anciens titres/corps de notifications attendent le chantier de traduction de Claude. Conserver ses modifications lors du rapprochement de branches, notamment dans la page Notifications et le dictionnaire anglais. Aucun travail de migration de données n’est inclus ici.

Le comportement de lecture et de défilement des messages web reste un lot suivant : ne pas extrapoler les corrections natives de la PR #17 au site. L’accueil connecté et l’inscription prestataire restent également à traiter selon le plan UX/UI.

Les preuves détaillées et les comptes fictifs restent dans le dossier d’audit privé, hors dépôt applicatif. Cette branche ne fusionne et ne publie rien automatiquement.
