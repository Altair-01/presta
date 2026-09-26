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

## Chaîne d'une action

```
Interface (/admin, composant client)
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
  `/admin/reservations`, `/admin/paiements`, `/admin/equipe`, `/admin/journal`.
- Les anciennes pages `/equipe/verifications` redirigent (308) vers l'admin.

## Mobile

Pas d'admin complet sur mobile (décision du 26/09/2026) : les écrans d'examen des vérifications
restent, et appellent les mêmes fonctions (permissions et journal compris).

## Lots

| Lot | Contenu | État |
|---|---|---|
| 1 — socle | RBAC, journal, statut des comptes, coque, tableau de bord et actions requises, utilisateurs, prestataires et validation, réservations, paiements (déclaratif), équipe, journal | livré |
| 2 — contenu | signalements (+ bouton « Signaler » web et mobile), modération, avis (masquer / restaurer), catalogue, zones, notifications et suivi des envois push | livré |
| 3 — contrôle | litiges (+ « Ouvrir un litige »), RGPD, sécurité et sessions, statistiques, paramètres, exports | à venir |
| 4 — validation | E2E complémentaires, audits sécurité et performance, régression | à venir |
