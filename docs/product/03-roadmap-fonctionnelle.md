# Roadmap fonctionnelle

27/10/2026. Priorités fondées sur les constats de `01-audit-fonctionnel.md`.

## P0 — fiabilité avant la bêta (ce lot)

| Lot | Constat | Complexité | Risque | Critères d'acceptation |
|---|---|---|---|---|
| P0-1 Disponibilités honnêtes | C1 | Moyenne (2 fonctions SQL, 4 composants) | Changement de tri de la recherche ; builds distribuées inchangées (colonne ajoutée, ignorée) | Un prestataire sans horaire ni exception ce jour-là : « À confirmer » sur la fiche et la carte, jamais « Libre » ni « Disponible » ; à note égale, un prestataire aux horaires publiés passe devant ; le jour reste choisissable |
| P0-2 Demandes à date passée | C2 | Faible | Aucun changement de statut ni de règle ; message d'erreur | Plus de « Confirmer » sur une demande dont le créneau a commencé ; elle sort du compteur « à traiter » ; ligne d'état exacte des deux côtés ; le serveur dit pourquoi il refuse (date passée, jour fermé, créneau pris) |
| P0-3 Relance du prestataire | C3 | Faible (1 colonne serveur, cron existant) | Une notification de plus ; préférence « Demandes » respectée | Une notification au prestataire quand il reste ≤ 12 h (une seule fois) ; une à l'échéance ; ni l'une ni l'autre si un devis est déjà envoyé ou si la demande est close |

## P1 — après stabilisation

| Lot | Dépendances | Complexité | Points d'attention |
|---|---|---|---|
| F01 Report bilatéral (proposition de nouvelle date, acceptée par l'autre partie, créneau revérifié sous verrou, historique) | `evenements_reservation`, verrou de `reservations_verifier_creneau` | Élevée | Séries (une date ou toute la série), réservations sous litige refusées, acompte futur |
| C5 Historique certifié pour les parties | `historique_reservation` (prête) | Faible | Affichage seulement |
| F04 Tableau de bord prestataire (aujourd'hui, à répondre, devis en attente, clôtures) | `mes_reservations`, `propositions` | Moyenne | iPad en deux colonnes ; aucune donnée inventée |
| F08 Réserver à nouveau | fiche, prestation encore active | Faible | Tarif et créneau toujours relus, jamais recopiés |
| F06 Statistiques de base | une fonction `mes_statistiques()` agrégée en base | Moyenne | Montants « convenus », jamais « encaissés » |
| C9 Règles d'affichage partagées | `@presta/schemas` | Faible | Un seul `noteDe` pour le site et l'appli |
| F05 PDF récapitulatif du devis | — | Moyenne | Jamais présenté comme une facture |

## P2 — enrichissement métier

Personnalisation avancée par métier (au-delà des gabarits actuels), double rôle (C7), badges distincts
(identité, entreprise : F07), urgence géolocalisée, paiement de l'acompte (agrégateur, taux et règles de
remboursement à décider — F12).

## Décisions produit en attente

- **D1 — « Disponibles seulement »** : garder les prestataires « à confirmer » (choix de ce lot, pour ne
  pas vider les résultats tant que peu de prestataires publient leurs horaires) ou ne garder que les
  horaires publiés.
- **D2 — Demande à date passée** : la laisser en attente jusqu'à ce que l'une des parties la clôt (choix
  de ce lot, conforme à la règle « ni annulée ni relancée automatiquement »), ou la clore automatiquement
  (nouvel état « expirée », à définir avec l'équipe).
- **D3 — Double rôle** : un compte, deux espaces ; ou deux comptes (aujourd'hui impossible avec un seul
  numéro).
- **D4 — Lieu de la prestation** : transmettre l'adresse précise dès la demande (aujourd'hui) ou seulement
  à la confirmation (quartier d'abord).
- **D5 — Report** : qui peut le demander, jusqu'à quand avant la date, combien de fois.
