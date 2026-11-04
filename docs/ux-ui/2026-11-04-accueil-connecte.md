# Accueil connecté — prochaine action

Ce lot web présente l’activité utile avant le catalogue. Il réutilise les réservations et le tableau professionnel existants, avec les droits de la session ; aucune migration ni règle métier ajoutée.

| Before | After | Why |
| --- | --- | --- |
| Même catalogue pour un visiteur et un client récurrent | Réservation du jour/prochaine date ou prestation à confirmer en priorité, accès aux échanges | Reprendre un parcours sans chercher dans l’historique |
| Rendez-vous lointains avant les proches dans la page d’historique | Requête de l’accueil triée en base avant sa limite, par date/heure/id | Le tri reste correct même avec plus d’une page de données |
| Activité professionnelle accessible dans Réservations | Action prioritaire, six compteurs réels et raccourcis planning/fiche dès l’accueil | Retrouver les demandes et les clôtures à traiter |
| Une fiche non vérifiée peut paraître prête | État de vérification explicitement signalé, accès au dossier ; préparation proposée si aucune fiche | Ne pas assimiler zéro réservation à une préparation terminée |
| Données personnelles et catalogue dans un même titre marketing | Titre de l’espace selon le rôle, recherche en second niveau | Donner une hiérarchie claire tout en gardant la découverte |

## Fonctionnement et limites

- Deux lectures bornées côté client : validation de prestation en attente, puis réservation en attente/confirmée du jour, en cours sur une période ou future. Les demandes refusées, annulées et expirées sont exclues. La validation attendue est prioritaire. Le libellé « À suivre aujourd’hui » ne suppose pas qu’un créneau de la journée est encore dans le futur.
- Les paramètres d’accès incluent toujours `client_id`. Les données proviennent de la session et des règles RLS, avec une clé publique. L’accueil professionnel utilise `mon_activite` et l’état de sa propre fiche.
- Liens avec identifiant exact de réservation, ou de litige si disponible. Aucune action de confirmation/clôture automatique.
- Échec de lecture visible, nouvel essai et liens conservés. Actualisation au retour à la page, limitée à une fois par quinze secondes, sans polling.
- `moiServeur` est mutualisé par `React.cache` dans une seule requête serveur, jamais dans un cache global partagé entre utilisateurs. L’accueil authentifié est non indexable ; le contenu visiteur conserve ses métadonnées publiques.
- Une lecture navigateur de session commencée avant une connexion/déconnexion ne peut plus écraser la nouvelle session. Cinq tests couvrent cette course ; une contre-épreuve sur la logique antérieure en fait échouer quatre. Le contrat de session et les cookies HttpOnly sont conservés.

## Validation

Contrôles locaux : TypeScript web/mobile, lint sans erreur, traductions, 118 tests unitaires (5 nouveaux sur la session). Deux parcours E2E dédiés : ordre des rendez-vous, absence du bloc après déconnexion et non-indexation ; activité/planning professionnel. La CI doit encore confirmer ces parcours.

Recette sur comptes fictifs : client → réservation du 4 novembre avant celles des 24/25, ouverture du fil conservant cette date ; prestataire → trois clôtures, une prestation aujourd’hui, quatre prochains rendez-vous ; français/anglais et largeurs 320/390/desktop sans débordement relevé. Passage client/prestataire/client et déconnexion sans reprise du bloc de l’autre rôle. Aucun bouton métier de clôture ni création de réservation utilisé.

La liste complète des réservations garde son ordre et sa pagination actuels : ce lot corrige la sélection de l’accueil seulement. La préparation professionnelle détaillée reste un lot distinct. Les états de première inscription/sans fiche/sans réservation et l’échec réseau du chargement serveur restent à approfondir en recette. Les contrôles responsives ne remplacent pas un navigateur de téléphone physique. Aucun changement natif, binaire mobile, push réel ou déploiement de ce lot.
