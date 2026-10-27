# Rapport de validation

27/10/2026, branche `audit/fonctionnel-2026-10-27`, base locale. Rien n'a été déployé.

## Ce qui a changé pour les utilisateurs

| Lot | Avant | Après |
|---|---|---|
| P0-1 | Un prestataire sans horaire publié : « Libre » sur chaque jour de sa fiche, « Disponible ce jour » dans la recherche, classé devant ceux qui ont publié leurs horaires | « À confirmer » (forme pointillée + mot), phrase explicative sur la fiche ; dans la recherche, les horaires publiés passent devant ; la demande reste possible |
| P0-2 | Demande sans réponse à date passée : « Confirmer » proposé en tête de liste, puis « Ce créneau est déjà confirmé pour une autre réservation » | Plus de « Confirmer », ligne d'état « Date passée sans réponse », « Refuser » pour clore ; le client lit que la date est passée et peut annuler ; le serveur dit le vrai motif (date passée, jour fermé, créneau pris) |
| P0-3 | Le prestataire n'était jamais relancé | Rappel à 12 h de l'échéance de 48 h, puis à l'échéance (une fois chacun) |

Aucune règle métier n'a changé : une demande n'est toujours ni annulée ni expirée automatiquement, un
prestataire sans horaires reste réservable.

## Tests exécutés

| Suite | Commande | Résultat |
|---|---|---|
| Nouveaux tests de base (P0-1 à P0-3) | `supabase test db supabase/tests/30_audit_fonctionnel.test.sql` | 18 / 18 |
| Non-régression des parcours | `supabase test db supabase/tests/31_types_reservation.test.sql` | 11 / 11 |
| Toute la base | `supabase test db` | PASS (toutes suites) |
| Unitaires | `pnpm test` | 42 / 42 (dont 9 nouveaux : `packages/schemas/src/reservations.test.ts`) |
| Lint | `pnpm lint` | 0 erreur |
| Types | `tsc` site et appli | 0 erreur |
| Traductions | `pnpm --filter @presta/i18n verifier` | 0 texte sans traduction (12 ajoutés) |
| E2E site | `playwright test calendrier reservation anglais site cloture accessibilite` | 13 / 13 |
| E2E nouveau | `playwright test e2e/demandes.spec.ts` | 1 / 1 |
| Vérification visuelle (site local) | fiche d'un prestataire sans horaires, recherche avec date | « To confirm » en pointillés, sur une ligne (FR mesuré : 67 px dans une case de 74) ; recherche : 4 prestataires aux horaires publiés en tête, les 7 autres « Date to be confirmed » ; console sans erreur |

Cas négatifs couverts : confirmation d'une date passée, d'un jour fermé depuis la demande ; relance d'une
demande déjà chiffrée, d'une date passée, deuxième passage (pas de doublon) ; lecture de la table des
relances par l'API ; appel de la fonction interne par `anon`.

## Vérifications complémentaires (demande du 27/10, après la PR #1)

| Point | Résultat |
|---|---|
| 1. Migrations et builds distribuées | Colonnes ajoutées en fin de résultat, ignorées par les builds ≤ 27 ; `hint` inchangé (`creneau_indisponible`), motif en plus dans `detail` ; relances en type `nouvelle_demande`, connu de toutes les builds. Constat : un **nouveau statut** ferait planter l'écran Réservations des builds ≤ 27 — repli ajouté pour la 28 (commit 8579c74), contrainte pour D2 |
| 2. « Libre » sur les builds ≤ 27 | Confirmé : elles l'affichent tant qu'elles ne sont pas remplacées ; le tri de la recherche, serveur, vaut pour toutes. Seule parade : la build 28 |
| 3. Affichage appli | **iPhone 17e** et **iPad Pro 11"** (simulateurs, build Debug sur la base locale) : cartes « À confirmer » (rond creux), fiche (phrase + cases pointillées), ordre de la recherche. Défaut trouvé et corrigé : « À confirmer › » débordait de la case (64 → 72 points, sans flèche). Même build face à la production (sans la migration) : ancien affichage, sans erreur. **Non fait** : Android (l'émulateur a été supprimé lors du ménage du disque) et appareils réels |
| 4. Délivrabilité des relances | La relance part dans la file de pg_net vers `https://exp.host/…` avec le jeton du téléphone du prestataire et le titre « Demande à traiter » (test pgTAP, transaction annulée). La réception sur un téléphone ne se vérifie qu'avec une build installée sur un appareil |
| 5. Cohérence des états | `demandeDepassee()` (site, appli) reprend la règle de `creneau_disponible` / `motif_creneau_refuse` (date passée ; même jour : heure de début atteinte ; hors calendrier exclu) ; `etatAffiche()` partagé par les deux applications ; Dakar = UTC partout (`now() at time zone 'Africa/Dakar'`, `toISOString`, `getUTCHours`) |
| 6. Non-régression directe, série, urgence, devis | Aucun test de base ne les couvrait : `supabase/tests/31_types_reservation.test.sql` ajouté (11/11) — directe confirmée d'office, jour pris refusé (motif « pris »), date passée (motif « date passée »), série de 3 confirmée par la première, urgence jamais confirmée d'office puis confirmable, devis envoyé puis accepté au prix du devis |
| 7. Dates et fuseaux | Cas limites testés (Vitest) : minuit, heure de début atteinte à la minute près ; relance bornée à l'échéance ± 12 h / 1 jour, en `timestamptz` |

Observation hors périmètre, non corrigée : au simulateur, toucher « Passer » sur l'introduction ne
réagissait pas (iPhone et iPad), « Continuer » si. À reproduire à la main avant d'en faire une anomalie.

## Anomalies et limites restantes

- Constats C4 à C9 de l'audit : non traités (P1 et décisions).
- Une demande à date passée reste `en_attente` jusqu'à ce qu'une partie la close (décision D2).
- « Disponibles seulement » garde les prestataires « à confirmer » (décision D1).

## Décisions qui attendent l'équipe

D1 à D5, détaillées dans `03-roadmap-fonctionnelle.md` : filtre « disponibles seulement », demandes à
date passée, double rôle, moment où le lieu précis est transmis, règles du report.
