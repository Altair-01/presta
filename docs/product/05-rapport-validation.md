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
| Nouveaux tests de base (P0-1 à P0-3) | `supabase test db supabase/tests/30_audit_fonctionnel.test.sql` | 17 / 17 |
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

## Non vérifié

- **Écrans de l'appli** : compilés (TypeScript), non vus au simulateur — `apps/mobile/.env` vise la
  production, qui n'a pas encore les migrations. À vérifier sur la build 28, base locale ou après mise en
  production.
- **Relances en conditions réelles** (push) : vérifiées en base (notifications écrites), pas sur un
  téléphone.

## Anomalies et limites restantes

- Constats C4 à C9 de l'audit : non traités (P1 et décisions).
- Une demande à date passée reste `en_attente` jusqu'à ce qu'une partie la close (décision D2).
- « Disponibles seulement » garde les prestataires « à confirmer » (décision D1).

## Décisions qui attendent l'équipe

D1 à D5, détaillées dans `03-roadmap-fonctionnelle.md` : filtre « disponibles seulement », demandes à
date passée, double rôle, moment où le lieu précis est transmis, règles du report.
