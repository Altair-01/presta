# Audit fonctionnel — Presta Konnect

27 octobre 2026, branche `audit/fonctionnel-2026-10-27`. Base de l'audit : le dépôt (commit 3cf3111),
la base locale à jour des migrations (identique à la production depuis le 20/10), et des essais sur la
base locale. Rien n'a été lu ni modifié en production.

**Méthode.** Pour chaque fonctionnalité : la fonction SQL ou la table qui la porte, l'écran qui l'appelle
sur le site et dans l'appli, puis, pour les points douteux, un essai en base locale (transaction annulée).
Une fonction qui existe n'est pas comptée comme opérationnelle tant qu'aucun écran ne l'appelle.

Légende du statut : **OK** opérationnel · **Partiel** développé mais incomplet · **Serveur seul** présent en
base, absent des écrans · **Absent** inexistant · **Défaut** présent mais incohérent.

## 1. Matrice

| Fonctionnalité | Client web | Client appli | Presta web | Presta appli | Serveur | Statut | Action |
|---|---|---|---|---|---|---|---|
| Catalogue sans compte, familles, métiers | ✓ | ✓ | — | — | `categories`, `regions` | OK | — |
| Recherche quoi / où / quand, filtres | ✓ `/recherche` | ✓ `ResultatsScreen` | — | — | `rechercher_prestataires` | **Défaut** | P0-1 : « Disponible » affiché pour un prestataire sans horaires |
| Fiche, photos, avis, badge | ✓ | ✓ `FicheScreen` | — | — | `prestataires`, `avis_publics` | OK | — |
| Prochaines dates (14 jours) | ✓ `ProchainesDates` | ✓ `ProchainesDates` | — | — | `calendrier_prestataire` | **Défaut** | P0-1 : « Libre » sans horaires publiés |
| Demande : journée, horaire, période, série, urgence | ✓ `reserver/Demande.tsx` | ✓ `DemandePrestation`, `DemandeLibre` | — | — | `reservations_verifier_creneau`, `creneau_disponible` | OK | — |
| Réservation directe (`instantanee`) | ✓ | ✓ | — | — | `reservations_confirmer_directe` | OK | — |
| Questions par métier (gabarits) | ✓ | ✓ `QuestionDemande` | ✓ | ✓ | `categories.gabarit`, `prestations.champs` | OK | — |
| Prestations : prix fixe, unité, heure, fourchette, devis ; options | — | — | ✓ `/espace/prestations` | ✓ `MesPrestations`, `Prestation` | `prestations`, `prestation_options` (contraintes `prestations_prix_coherent`) | OK | — |
| Devis en lignes, validité, réponse | ✓ `/devis/[id]` | ✓ `DevisScreen` | ✓ | ✓ | `proposer_devis`, `repondre_devis` (`devis_expire`) | OK | PDF récapitulatif : P1 |
| Confirmation / refus par le prestataire | — | — | ✓ fil `/messages/[id]` | ✓ `ReservationsScreen`, `FilScreen` | trigger `reservations_verifier_creneau` (verrou par prestataire) | **Défaut** | P0-2 : demande dont la date est passée |
| Demande sans réponse (48 h) | ✓ ligne d'état | ✓ | ✓ | ✓ | `signaler_demandes_sans_reponse` (cron 15 min) | **Partiel** | P0-3 : le prestataire n'est jamais relancé |
| Annulation d'une demande en attente | ✓ `AnnulerDemande` | ✓ | — | — | RLS + `reservations_update_guard` | OK | — |
| Report / modification d'une réservation | — | — | — | — | aucune fonction | **Absent** | P1 (F01) |
| Messagerie, pièces jointes, coordonnées masquées | ✓ | ✓ | ✓ | ✓ | `messages`, `sans_coordonnees`, `depot_message_permis` | OK | — |
| Blocage, signalement | ✓ | ✓ | ✓ | ✓ | `blocages`, `signaler` | OK | — |
| Clôture bilatérale, litige | ✓ | ✓ | ✓ | ✓ | `declarer_prestation_terminee`, `valider_prestation`, `ouvrir_litige` | OK | — |
| Historique certifié d'une réservation | — | — | — | — | `historique_reservation` (parties) | **Serveur seul** | P1 : l'afficher aux parties |
| Avis | ✓ `/avis/[id]` | ✓ `AvisScreen` | — | — | `avis` (contrôles en base) | OK | — |
| Favoris | ✓ | ✓ | — | — | `favoris` | OK | — |
| Réserver à nouveau | — | — | — | — | — | **Absent** | P1 (F08) |
| Planning hebdomadaire et exceptions | — | — | ✓ `/espace/disponibilites` | ✓ `MesDisponibilites` | `enregistrer_semaine`, `definir_exception` | OK | — |
| Tableau de bord prestataire | — | — | redirection `/espace` → `/espace/fiche` | section du Profil | — | **Absent** | P1 (F04) ; aujourd'hui, la liste Réservations met les demandes à traiter en tête |
| Statistiques prestataire | — | — | — | — | `prestataires_stats` (notes seulement) | **Absent** | P1 (F06) |
| Vérification d'identité et entreprise | — | — | ✓ `/espace/verification` | ✓ `VerificationScreen` | `soumettre_verification`, `declarer_entreprise` | OK | Badge unique : F07 en P2 |
| Notifications et préférences | ✓ | ✓ | ✓ | ✓ | `notifications`, `preferences_notifications`, push, e-mails | OK | — |
| Double rôle client + prestataire | — | — | — | — | `profils.role` unique, un compte par numéro | **Absent** | Décision (F11) |
| Paiement (acompte) | — | — | — | — | `reservations.acompte_statut` seulement | **Absent** | Hors bêta (F12) |
| Administration | ✓ `/admin/*` (21 modules) | Profil → Équipe (second facteur, dossiers) | | | fonctions `admin_*` | OK | — |

## 2. Constats détaillés

### C1 — Un prestataire sans horaires est affiché « Disponible » (Défaut, P0)

- `ouvertures_du_jour` (migration `20260922200100`) : sans aucune ligne `disponibilites_hebdo`, le jour
  est ouvert de 0 h à 24 h. C'est la règle documentée (« réputé toujours disponible »), pour ne pas
  bloquer les demandes.
- Mais `calendrier_prestataire` en tire l'état `libre`, que les fiches affichent « Libre » en vert
  (`apps/web/src/components/ProchainesDates.tsx`, `apps/mobile/src/components/ProchainesDates.tsx`).
- Et `rechercher_prestataires` en tire `etat_jour = 'libre'` : la carte dit « Disponible ce jour »
  (`CartePrestataire.tsx`, `IndicateurDispo`), le filtre « disponibles seulement » les retient, et le tri
  les met **en tête**, avant ceux qui ont publié leurs horaires.
- Base locale : 7 prestataires vérifiés sur 11 n'ont aucun horaire. Une disponibilité supposée est
  présentée comme confirmée.

### C2 — Une demande dont la date est passée reste « à confirmer » (Défaut, P0)

- `signaler_demandes_sans_reponse` ne fait que signaler ; rien ne traite une demande `en_attente` dont la
  date est dépassée (règle voulue : pas d'annulation automatique).
- Le prestataire voit toujours « Confirmer » en tête de sa liste (`ReservationsScreen.tsx`, `aRepondre` ;
  `reservations/page.tsx` ; fils de messages), et le compteur « demande attend votre réponse » la compte.
- S'il confirme, `creneau_disponible` refuse (date passée) et le déclencheur répond **« Ce créneau est déjà
  confirmé pour une autre réservation »** — faux. Reproduit en base locale.
- Le même message couvre une date que le prestataire a fermée depuis la demande : il ne sait pas quoi faire.
- Le client lit « Réponse attendue avant … » sur une date passée.

### C3 — Le prestataire n'est pas relancé avant l'échéance de 48 h (Partiel, P0)

- À l'échéance, `signaler_demandes_sans_reponse` prévient le **client** et l'**équipe** ; le prestataire,
  seul à pouvoir répondre, ne reçoit rien. Aucun rappel avant l'échéance.

### C4 — Report de réservation inexistant (Absent, P1)

- Aucune fonction de modification de date ; `reservations_update_guard` interdit au client et au
  prestataire de changer créneau et date. Aujourd'hui : annuler la demande et en refaire une (si en
  attente), ou s'arranger dans le fil (si confirmée), sans trace structurée.

### C5 — Historique certifié invisible pour les parties (Serveur seul, P1)

- `historique_reservation` (migration `20261009100000`) est prête pour le client et le prestataire ;
  seul l'admin l'affiche (`admin_reservation_cloture`).

### C6 — Pas de tableau de bord ni de statistiques prestataire (Absent, P1)

- `/espace` redirige vers la fiche. L'appli n'a pas d'accueil prestataire. Les données nécessaires existent
  (réservations, propositions, `prestataires_stats`).

### C7 — Double rôle impossible (Absent, décision)

- `profils.role` est unique ; `/devenir-prestataire` dit à un client de créer un second compte « avec une
  autre adresse e-mail ». Or un numéro ne sert qu'à un compte (`20261017100000`) : il faut aussi un second
  numéro. Blocage réel pour une personne qui est cliente et prestataire.

### C8 — Lieu précis transmis dès la demande (décision, F09)

- `reservations.lieu` (200 caractères libres) est lisible par le prestataire dès la demande ; le masquage
  ne porte que sur `message`. L'adresse exacte du client part donc avant toute confirmation.

### C9 — Logique d'affichage dupliquée entre site et appli (dette, P1)

- `noteDe`, `aRepondre`, `resumeCreneau` existent deux fois (`apps/web/src/lib/reservations.ts`,
  `apps/mobile/src/lib/reservations.ts`). Toute règle d'affichage doit être corrigée deux fois.

## 3. Ce qui fonctionne et doit être conservé

Verrou transactionnel par prestataire à la confirmation (`reservations_verifier_creneau`), séries,
clôture bilatérale chaînée, devis à lignes avec expiration, gabarits par métier, masquage des
coordonnées, blocages, parité web / appli des appels serveur (une seule fonction n'est appelée que d'un
côté, sans conséquence : `nombre_non_lus`, `dossiers_a_examiner`).
