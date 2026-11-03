# Bêta publique iOS — dossier préparatoire du 1er novembre 2026

Branche `beta/validation-ios`. Google Play est mis en attente à la demande
du propriétaire. Ce dossier n'envoie aucune build et n'ouvre aucun accès public.

## Canal et état vérifié

La bêta publique passe par **TestFlight** et un groupe externe ; elle ne
correspond pas à une sortie classique dans l'App Store. Apple distingue ces
canaux dans la [règle 2.2](https://developer.apple.com/app-store/review/guidelines/#beta-testing).

Lecture de l'API App Store Connect du 01/11/2026 à 19:12 UTC :

| Élément | État |
|---|---|
| Application | `sn.presta.app` |
| Dernière build | 1.0.0 (28), traitement `VALID`, non expirée |
| Test interne | `IN_BETA_TESTING` |
| Test externe | `READY_FOR_BETA_SUBMISSION`, aucune approbation externe établie |
| Groupes | Un groupe interne, aucun groupe externe, aucun lien public activé |
| Description et e-mail de retour bêta | Aucune localisation bêta renseignée |
| Contact de revue, compte de démonstration et notes | Non renseignés |

Pour refaire cette lecture, sans afficher de contact ou mot de passe :
`node scripts/apple-api.mjs beta`. La clé Apple reste dans le stockage privé
existant. La commande `beta` ne fait que des GET ; `enregistrer` est une
autre commande, qui modifie le portail.

Une lecture ultérieure du portail des signatures a renvoyé HTTP 403,
`FORBIDDEN_ERROR.PLA_NOT_ACCEPTED` : la titulaire Khady Drame doit examiner et
accepter le nouveau Program License Agreement. Ce blocage empêche actuellement
la création de l'identité/signature de recette pour l'iPhone. L'utilisateur
a demandé de poursuivre sans nouvelle signature iPhone pour l'instant.
L'acceptation du contrat doit être faite par la titulaire ; elle n'a pas été
effectuée par l'agent. La disponibilité de la build 28 dans TestFlight ne
prouve pas que le portail des signatures soit débloqué.

## Ce qu'il faut fournir avant la revue externe

1. Une build iOS signée et traitée, dont le backend est disponible pour Apple
   et les testeurs. La build 28 existe déjà mais n'est pas la nouvelle application
   de recette `sn.presta.recette` ; la recette ne transforme pas cette archive.
2. Une description honnête de la bêta, une adresse de retour surveillée, les
   informations demandées par App Store Connect et une politique de confidentialité
   exacte. Les champs juridiques encore en brouillon doivent être complétés.
3. Un contact de revue joignable : prénom, nom, téléphone, e-mail ; des comptes
   de démonstration fonctionnels pour les fonctions qui exigent une connexion,
   et des instructions de parcours. Fournir les identifiants uniquement dans
   App Store Connect, pour le backend réellement embarqué dans la build.
4. La rubrique « À tester » pour la build choisie et les réponses relatives
   au chiffrement conformes au binaire. Ne pas déduire une déclaration juridique
   uniquement d'une ancienne fiche.
5. Un groupe externe, la build associée, puis la revue bêta d'Apple lorsque
   demandée. Après approbation, invitations ou lien public avec plafond et
   critères d'appareil/version adaptés. Pas d'ouverture avant la décision finale.

[Procédure officielle Apple pour les testeurs externes](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/).
La première build externe suit la revue bêta ; Apple peut aussi demander
une revue de builds suivantes. TestFlight permet jusqu'à 10 000 testeurs
externes et les builds expirent après 90 jours.

## Textes prêts à relire

Description bêta :

> Presta Konnect permet de rechercher des prestataires au Sénégal, consulter
> leurs prestations, envoyer une demande et suivre les échanges. Cette bêta
> recueille vos retours sur la recherche, les disponibilités, les demandes,
> les messages et l'utilisation sur iPhone et iPad. Les services se règlent
> directement entre client et prestataire ; aucun paiement n'est intégré.

À tester :

> Rechercher un métier et une région ; ouvrir une fiche ; se connecter ;
> envoyer et suivre une demande ; échanger un message ; consulter les
> notifications ; modifier ses réglages et accéder à la suppression du compte.
> Signaler les étapes qui échouent, les problèmes de lisibilité et les fermetures
> inattendues avec le modèle d'appareil, iOS et le numéro de build.

Notes pour Apple, à compléter après validation du binaire :

> Presta Konnect connects customers in Senegal with local service providers.
> Services take place in person and are paid directly to the provider outside
> the app. Browsing is available without signing in. Review accounts are
> supplied in the secure review fields. Suggested flow: search → provider →
> booking request → conversation → bookings. Account deletion is available
> from Profile → Settings → Delete my account. Please use only the designated
> review provider for test requests.

Ne pas annoncer le bon fonctionnement des push avant un essai réel. L'e-mail
de retour, le contact de revue, les comptes et la fiche désignée restent à
fournir ou à confirmer. Les captures, la classification d'âge, la catégorie,
les pays et l'étiquette de confidentialité de la **version App Store finale**
relèvent d'un dossier distinct ; l'ancienne fiche du 16 octobre n'est pas
une preuve de leur état actuel.

## Recette et critères de décision

L'identité `sn.presta.recette` et le backend Supabase dédié servent aux tests
fictifs de l'étape 4. La bêta publique devra utiliser le backend décidé pour
de vrais utilisateurs. Toute nouvelle build doit être reliée à un commit,
un environnement et un rapport de recette ; une ancienne build ne valide
pas les changements de cette branche.

| Parcours à valider sur appareil physique | Résultat requis |
|---|---|
| Recherche, fiche, réservation, réponse prestataire | État cohérent des deux comptes, aucune donnée privée révélée |
| Message et pièces jointes | Réception, refus des formats/taille non autorisés |
| Session, fermeture/réouverture, réseau coupé | Reprise compréhensible, pas de session d'un autre compte |
| Notifications, app ouverte/arrière-plan/fermée | Bon destinataire, bonne destination, absence de doublon |
| Refus des permissions, photos/caméra | Reprise possible sans blocage |
| Suppression d'un compte jetable | Données, accès et fichiers traités selon la politique annoncée |
| iPhone et iPad, FR/EN, grand texte et VoiceOver | Commandes accessibles et aucun débordement bloquant |
| Sauvegarde/restauration | Comptes et données cohérents, fichiers comparés par empreinte, durée mesurée |

Un simulateur ne valide pas les APNs, la signature physique, l'appareil photo,
le comportement réseau réel ni les performances sur matériel. L'iPhone connu
était indisponible lors de l'inspection initiale de cette reprise.

Avant ouverture, décider : population et plafond de testeurs, backend public,
adresse d'assistance, responsable des incidents, délai de réponse et date de
réévaluation. La soumission externe et l'activation du lien public demandent
une autorisation distincte. La production, la fusion et Play Console restent
hors de cette livraison.
