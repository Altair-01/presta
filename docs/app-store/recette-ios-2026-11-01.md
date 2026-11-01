# Recette iOS — 1er novembre 2026

Le code de séparation est dans la branche locale `preprod/recette-isolee`.
La présente branche `beta/validation-ios` conserve le dossier et la commande
de lecture App Store Connect ; aucune fusion ou soumission n'est faite.

## Résultats

Application `sn.presta.recette`, affichée « Presta Recette », 1.0.0 (1),
minimum iOS 16.4. Backend cloud neuf `presta-recette`, distinct de production.
Le paquet livré est destiné aux simulateurs, signé localement ; ce n'est pas
une archive App Store ni un IPA pour appareil physique.

| Contrôle | Couverture réelle |
|---|---|
| Unitaire | 65 tests, 10 fichiers réussis ; dont 8 garde-fous de cible |
| Typage | Mobile et web réussis |
| Lint | Aucune erreur ; 22 avertissements déjà présents dans le dépôt |
| Compilation | Web optimisé Webpack ; iOS Release simulateur réussis |
| iPhone 17e, iOS 27.0 | Introduction, accueil, fiche fictive, sélection du 2 novembre, connexion client, demande et envoi d'un message fictif |
| iPad Pro 11 pouces M5, iPadOS 27.0 | Introduction, passage FR → EN avec redémarrage, connexion prestataire, réception de la demande et confirmation, réception du message |
| Backend | Une réservation confirmée, carte de demande et message texte de test enregistrés |
| Sauvegarde de recette | Export cloud du schéma et des données fictives ; restauration dans une base scratch locale ; compteurs de 12 tables identiques ; fichier PNG synthétique sauvegardé/restauré avec empreinte identique |

La reconstruction initiale du même code métier avait passé 110 migrations,
539 assertions pgTAP et 14 parcours Chromium bureau. Ce sont des validations
antérieures sur le banc local ; elles ne sont pas présentées comme une
nouvelle exécution de toute la suite contre le cloud et ses sorties désactivées.

L'iPhone physique a été détecté, puis la création de sa signature de recette
a été bloquée par le contrat Apple non accepté. L'utilisateur a demandé de
poursuivre sans nouvelle signature physique. Aucun parcours physique n'est
donc validé par ce rapport. Play Console reste en attente.

## Observation à traiter avant ouverture externe

**Actualisation de la conversation après confirmation — priorité P1.**

1. Le client iPhone laisse ouverte sa demande « En attente » puis revient à
   l'accueil du simulateur pendant le test.
2. Le prestataire iPad confirme : l'iPad affiche `Confirmed` ; une lecture
   de la seule base de recette confirme `statut=confirmee`.
3. Au retour dans la conversation iPhone, l'ancien état « En attente » est
   encore affiché lors de plusieurs observations.
4. L'envoi d'un message depuis le client provoque ensuite l'affichage
   « Confirmée ». Le même message est reçu sur l'iPad.

Cela n'a pas modifié à tort l'état enregistré en base. L'observation ne mesure
pas précisément le délai de rattrapage ; elle ne prouve pas un blocage permanent.
La saisie via les raccourcis clavier du simulateur a aussi produit des caractères
altérés : le brouillon a été remplacé avant envoi. Ce comportement du pilote
de test n'est pas attribué au clavier d'un iPhone physique.

Le code de `FilScreen.tsx` recharge les réservations lorsque le nombre de
messages change (`useEffect(recharger, [recharger, nbMessages])`), sans
abonnement direct aux modifications de réservation dans cet écran. Cela
corrobore l'hypothèse d'une actualisation manquante après un changement distant.

**Correctif proposé, à valider avant modification fonctionnelle :** abonner
la conversation aux changements de ses réservations et recharger au retour
au premier plan, en nettoyant les abonnements au démontage. Conserver les
contrôles d'autorisation côté serveur. Effort estimé : faible à moyen.
Alternative temporaire : quitter puis rouvrir la conversation ; cette
alternative reste à confirmer comme procédure fiable sur appareil physique.

Acceptation du correctif : deux appareils connectés ; confirmation, annulation
et report par l'autre rôle ; même écran déjà ouvert ; mise à jour sans écrire
de message, y compris après arrière-plan et reconnexion réseau. Le correctif
n'est pas appliqué à ce stade, conformément au passage par recommandations
et validation demandé dans la consigne initiale.

## Limites et décisions de sortie

Non validés : APNs/Expo réel, e-mails livrés à une boîte de test, pièces
jointes natives, permissions caméra, suppression complète d'un compte sur
appareil, VoiceOver, grande police, batterie et performances sur matériel.
Les sorties e-mail/push de recette sont délibérément inactives. Leur absence
ne vaut pas réussite du parcours de notification.

L'exercice de restauration utilise des données fictives. La base scratch
n'est raccordée à aucun service Auth/API. Les propriétaires et privilèges par
défaut propres au service géré ont été adaptés pour cette restauration locale.
La copie des octets Storage est vérifiée séparément dans le stockage du banc.
Ce test ne valide ni une reprise complète de production, ni les rôles et
réglages d'un nouveau projet cloud restauré, ni un RPO/RTO de production.

L'étape 4 est partiellement réalisée : backend cloud et paquet iOS simulateur
livrés, aperçu web local disponible ; hébergement web et paquet physique
restent en attente. L'étape 5 est avancée par cette recette et le dossier
TestFlight, avec les limites ci-dessus. Aucun feu vert de lancement public
n'est donné. La soumission externe, l'ouverture du lien et une publication
App Store ne sont pas effectuées.
