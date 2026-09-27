# Espace administrateur — architecture

## Principes

1. **Une seule source de vérité : la base.** Chaque lecture et chaque action passe par une fonction
   `admin_*` en base (Postgres, `SECURITY DEFINER`, `search_path` fixé) qui commence par vérifier une
   permission précise. L'interface n'est qu'une vue : masquer un bouton ne protège rien.
2. **Refus par défaut.** Une permission absente = erreur `42501` (`hint: permission_refusee`).
3. **Tout ce qui change quelque chose laisse une trace** dans `journal_admin`, inaltérable.
4. **Aucune donnée inventée.** Un indicateur sans source réelle affiche « Pas encore disponible ».
5. **Pas de clé privilégiée dans le navigateur.** Les actions qui touchent à l'authentification
   (bloquer une connexion) passent par la fonction serveur `admin-actions`, seule détentrice de la clé
   de service.
6. **Saisies validées deux fois.** Chaque formulaire (équipe comme utilisateurs) passe par un schéma
   Zod partagé (`@presta/schemas`) avant l'envoi, pour un message juste ; la base refait chaque
   contrôle, seule barrière qui compte.

## Chaîne d'une action

```
Interface (/admin, composant client)
  ↓ schéma Zod partagé (raison, montant, e-mail…) : message immédiat si la saisie est invalide
  ↓ appeler('admin_…') — client Supabase du navigateur, jeton d'accès d'une heure (/api/session)
PostgREST → fonction admin_… (SECURITY DEFINER)
  ↓ exiger('permission') → refus 42501 sinon
  ↓ contrôles métier (raison obligatoire, pas sur soi-même, dernier Super Admin…)
  ↓ écriture (profils, reservations, admin_membres…) — déclencheurs et règles existants
  ↓ journaliser(action, ressource, id, avant, après, raison) — IP et navigateur lus dans la requête
Réponse → l'interface recharge
```

Blocage de connexion : `admin-actions` (Edge Function) vérifie le jeton de l'administrateur →
`admin_bloquer(acteur, …)` (clé de service seulement : permission, journal) → blocage GoTrue
(`ban_duration`) → en cas d'échec, retour arrière journalisé.

Suppression de compte en libre-service : `supprimer-compte` (Edge Function) → effacement ou
anonymisation → `consigner_suppression_compte(mode)` (clé de service seulement) : une ligne
« automatique, traitée » dans les demandes sur les données, sans rien d'identifiant.

Paramètres : les règles métier lisent leur valeur par `parametre_entier(clé, défaut)` au moment où
elles s'appliquent (délai de réponse, demandes en attente, signalements par jour, délai d'ouverture
d'un litige, échéance d'une demande sur les données). Une modification vaut pour les opérations
suivantes, sans redéploiement.

## Web

- `apps/web/src/app/admin/` — mise en page propre (menu latéral), séparée du site public, qui vit
  dans le groupe de routes `(site)` (les adresses publiques n'ont pas changé).
- `layout.tsx` (serveur) : sans session → `/connexion?retour=/admin` ; sans appartenance à l'équipe →
  « Accès refusé ». Première barrière seulement.
- `_lib/` : contexte des permissions (`usePeut`), appels (`appeler`, `useLecture` avec états chargement /
  erreur / refus / introuvable / réseau), filtres dans l'adresse (`useFiltres`), libellés traduits.
- `_composants/` : coque (navigation groupée, recherche globale, bandeau hors ligne), états
  (squelette, vide, erreur + réessayer, refus, introuvable), confirmation (`<dialog>` natif, raison
  obligatoire), onglets, pagination, graphiques SVG (sans bibliothèque, compatibles CSP), tableaux
  qui deviennent des cartes sur téléphone.
- Adresses en français, comme le reste du dépôt : `/admin/utilisateurs`, `/admin/prestataires`,
  `/admin/reservations`, `/admin/paiements`, `/admin/equipe`, `/admin/journal` ; lot 2 :
  `/admin/moderation`, `/admin/avis`, `/admin/catalogue`, `/admin/zones`, `/admin/notifications` ;
  lot 3 : `/admin/litiges`, `/admin/donnees`, `/admin/securite`, `/admin/statistiques`,
  `/admin/parametres`.
- Côté utilisateurs : « Signaler » (fiche, avis, message reçu), « Signaler un problème » sur une
  réservation confirmée, terminée ou annulée → `/litiges/nouveau?reservation=…`, puis `/litiges` et
  `/litiges/[id]` (fil du litige, pièces jointes).
- Exports CSV (`BoutonExport`) sur les listes utilisateurs, prestataires, réservations et journal.
- Les anciennes pages `/equipe/verifications` redirigent (308) vers l'admin.

## Mobile

Pas d'admin complet sur mobile (décision du 26/09/2026) : les écrans d'examen des vérifications
restent, et appellent les mêmes fonctions (permissions et journal compris).

Côté utilisateurs, le mobile a les mêmes entrées que le web : « Signaler » (fiche, avis, appui long
sur un message reçu), « Signaler un problème » sur une réservation, « Mes litiges » dans le profil
(fil du litige, réponse). Les pièces jointes d'un litige se déposent sur le web.

## Lots

| Lot | Contenu | État |
|---|---|---|
| 1 — socle | RBAC, journal, statut des comptes, coque, tableau de bord et actions requises, utilisateurs, prestataires et validation, réservations, paiements (déclaratif), équipe, journal | livré |
| 2 — contenu | signalements (+ bouton « Signaler » web et mobile), modération, avis (masquer / restaurer), catalogue, zones, notifications et suivi des envois push | livré |
| 3 — contrôle | litiges (+ « Signaler un problème » web et mobile), données personnelles, sécurité et sessions, statistiques, paramètres, exports CSV | livré |
| 4 — validation | E2E complémentaires, audits sécurité et performance, régression | à venir |
