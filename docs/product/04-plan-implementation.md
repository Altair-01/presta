# Plan d'implémentation

27/10/2026. Les lots P0 de `03-roadmap-fonctionnelle.md`, dans l'ordre où ils ont été faits, puis l'ordre
proposé pour la suite.

## Lots réalisés (branche `audit/fonctionnel-2026-10-27`)

### P0-1 — Disponibilités honnêtes

| Module | Fichier | Changement |
|---|---|---|
| Base | `supabase/migrations/20261027120000_disponibilites_honnetes.sql` | `horaires_publies(presta, jour)` (interne) ; `calendrier_prestataire` et `rechercher_prestataires` rendent `horaires_publies` en dernière colonne ; tri de la recherche : libres publiés, puis libres à confirmer, puis le reste |
| Partagé | `packages/schemas/src/reservations.ts` | `etatAffiche`, `jourChoisissable` |
| Types | `packages/types` | `JourCalendrier.horaires_publies` ; types régénérés |
| Site | `components/ProchainesDates.tsx`, `Calendrier.tsx`, `CarteFiche.tsx`, `globals.css` | « À confirmer » (trait pointillé), phrase « n'a pas encore publié ses horaires », « Date à confirmer » sur la carte |
| Appli | `components/ProchainesDates.tsx`, `Calendrier.tsx`, `CartePrestataire.tsx`, `lib/recherche.ts` | idem (rond creux, trait pointillé) |

Compatibilité : la colonne s'ajoute en fin de résultat. Les builds distribuées l'ignorent et gardent
l'ancien affichage ; la nouvelle build et le site lisent `horaires_publies === false` seulement (absent :
comportement d'avant).

### P0-2 — Demandes à date passée

| Module | Fichier | Changement |
|---|---|---|
| Base | `supabase/migrations/20261027130000_demandes_en_attente.sql` | `motif_creneau_refuse()` ; le déclencheur `reservations_verifier_creneau` garde `hint = creneau_indisponible` et ajoute `detail` (`date_passee`, `ferme`, `pris`) avec un message exact |
| Partagé | `packages/schemas/src/reservations.ts` | `demandeDepassee`, `refusCreneau` |
| Site | `lib/reservations.ts` (`messageCreneauRefuse`), `reservations/page.tsx`, `messages/[id]/page.tsx` | ligne d'état « Date passée sans réponse », hors des demandes à traiter, plus de « Confirmer » ni de devis, « Refuser » pour clore ; messages d'erreur selon le motif (prestataire et client qui accepte un devis) |
| Appli | `lib/reservations.ts`, `lib/propositions.ts`, `ReservationsScreen.tsx`, `FilScreen.tsx` | idem |

### P0-3 — Relance du prestataire

| Module | Fichier | Changement |
|---|---|---|
| Base | même migration | table `relances_demandes` (RLS, aucun droit d'API) ; `relancer_prestataires()` ; tâche `relancer-prestataires` toutes les 15 min |

Notifications de type `nouvelle_demande` (connu de toutes les builds, catégorie « Demandes ») : rappel à
12 h de l'échéance, puis à l'échéance. Ni pour une demande chiffrée (devis envoyé), ni pour une date
passée, ni pour les dates suivantes d'une série. À la mise en route, une échéance passée depuis plus d'un
jour ne déclenche rien.

## Mise en production (non faite)

1. `./scripts/pousser-migrations.sh` (les deux migrations) ;
2. `./scripts/deployer-site.sh` ;
3. build mobile suivante (28) : sans elle, l'appli garde « Libre » et l'ancien message d'erreur — les
   relances et le tri de la recherche, eux, valent pour toutes les builds dès la migration.

## Ordre proposé pour la suite (P1)

1. Règles d'affichage partagées (C9) : déplacer `noteDe` et `resumeCreneau` dans `@presta/schemas`, avant
   toute nouvelle ligne d'état.
2. Historique certifié pour les parties (C5) : lecture seule de `historique_reservation`.
3. Tableau de bord prestataire (F04) : une fonction `mon_activite()` agrégée en base, un écran par
   plateforme (deux colonnes sur iPad et ordinateur).
4. Report bilatéral (F01), après les décisions D5 : table de propositions de report, acceptation sous le
   verrou de `reservations_verifier_creneau`, événements dans `evenements_reservation`.
5. Réserver à nouveau (F08), statistiques (F06).
