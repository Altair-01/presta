# Journal des lots — suite de l'audit

Branche `p1/historique-activite` (partie de `audit/fonctionnel-2026-10-27`, PR #1). Rien n'est déployé.

## Finalisation de la PR #1 (27/10/2026)

- CI : un seul échec, le parcours d'accessibilité de toutes les pages (60 s dépassées en CI, le site de
  développement compile chaque page à la première visite ; 28 s en local) — délai porté à 3 min
  (`e2e/accessibilite.spec.ts`). Les 50 autres E2E, la base et les contrôles statiques passaient.
- Vercel : `git.deploymentEnabled = false` vérifié.
- « Passer » (introduction) : non reproduit — il fonctionne ; l'échec venait du bandeau de
  développement qui captait le premier toucher. Corrigé au passage : la marge du haut était comptée
  deux fois (`OnboardingScreen`), le bouton était descendu d'une hauteur de barre d'état.

## D1 — « Disponibles seulement » = disponibilité établie

- `20261028100000_dispo_etablie.sql` : même signature, filtre `etat_jour = 'libre' and horaires_publies`.
- Site : la recherche n'avait pas ce filtre (l'appli si) : case « Disponibles seulement (avec une date) ».
- Rien ne passe le filtre mais des prestataires sont « à confirmer » : « Aucune disponibilité confirmée
  ce jour-là », leur nombre, et « Voir aussi les dates à confirmer » (site et appli).
- Builds ≤ 27 : leur filtre devient plus strict, sans la proposition d'élargir.
- Vérifié : pgTAP (`30_audit_fonctionnel`, 19/19), site local, iPhone (simulateur).

## Lot P1-1 — Historique certifié visible des deux parties

- `20261028110000_historique_visible.sql` : devis envoyé et devis refusé consignés dans la chaîne
  (`propositions_historique_envoi`) ; `historique_reservation` rend `details` (montant, dates) sans
  donnée personnelle. Aucune table nouvelle.
- `@presta/schemas/historique.ts` : libellés partagés (type inconnu → « Étape enregistrée »), auteur par
  son rôle, confirmation tacite, empreinte abrégée. Le vérificateur de traductions lit désormais tout
  le paquet.
- Écrans : section repliable « Historique de la réservation » dans la carte de la demande du fil (site
  `components/Historique.tsx`, appli `components/Historique.tsx`), chargée à l'ouverture.
- Vérifié : pgTAP `32_historique` (8/8, chaîne intacte), E2E site, iPhone (simulateur). Défaut trouvé
  au simulateur et corrigé : ouvrir l'historique faisait sauter le fil en bas.
- Builds ≤ 27 : aucune incidence (la fonction n'est appelée que par les nouveaux écrans).

## Lot P1-2 — « Mon activité »

- `20261028120000_mon_activite.sql` : `mon_activite()` (security definer, `auth.uid()`, null pour un
  client), six blocs de 5 éléments au plus avec leur total : à répondre (hors demande chiffrée ou
  dépassée), aujourd'hui, 7 prochains jours, devis envoyés, clôtures (à déclarer, en attente du client),
  litiges ouverts. Ni contact ni adresse.
- Écrans : en tête de Réservations pour un prestataire, sélecteur « Mon activité / Réservations »
  (décision D6) ; action à gauche, agenda à droite dès la tablette ; raccourcis Mes disponibilités et
  Toutes mes réservations.
- Vérifié : pgTAP `33_mon_activite` (11/11), E2E site, iPhone et iPad 11" portrait (simulateurs,
  compte prestataire jetable local).
- Builds ≤ 27 : aucune incidence.

## Reste à faire, dans l'ordre

1. **D4 — confidentialité de l'adresse** (prioritaire) : lot isolé, migration de données en
   production à valider avant toute mise en ligne.
2. Lot P1-3 — report bilatéral (D5).
3. Lot P1-4 — réserver à nouveau.
4. Lot P1-5 — statistiques.
5. D2 — statut `expiree` : préparé, activé seulement quand les builds ≤ 27 ne recevront plus ce statut.
