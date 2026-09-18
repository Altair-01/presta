# Presta — contexte projet pour Claude Code

Nom provisoire du projet : **Presta** (à date — pas encore arrêté, peut changer).

## En une phrase
Marketplace qui connecte les organisateurs d'événements aux prestataires vérifiés du Sénégal (décoration, mariage, maquillage, photo, traiteur, DJ, salle, création de contenu) : catalogue, disponibilité réelle, réservation, acompte sécurisé.

## Priorité absolue en ce moment
**L'application mobile.** Le web (Next.js) est reporté après le lancement mobile — ne pas commencer `apps/web` tant que `apps/mobile` n'est pas fonctionnel.

**Objectif : une application mobile fonctionnelle fin octobre 2026 (beta interne — TestFlight / piste interne Android).** La soumission publique sur les stores peut suivre de quelques jours à cause des délais de revue (hors de notre contrôle, surtout côté Apple).

## Architecture
Monorepo pnpm + Turborepo.

```
presta/
  apps/
    mobile/        ← PRIORITÉ — Expo (React Native + TypeScript)
    web/            ← reporté, ne pas toucher pour l'instant
  packages/
    api-client/     ← client API partagé (fetch + types, utilisé par mobile puis web)
    schemas/        ← schémas de validation Zod, partagés front/back
    design-tokens/  ← couleurs, typographie, espacements
    types/          ← types TypeScript partagés (Prestataire, Reservation, etc.)
  supabase/
    migrations/     ← schéma SQL + policies Row Level Security
    functions/      ← Edge Functions (webhooks Wave/Orange Money, logique serveur sensible)
```

## Stack technique (déjà tranchée — ne pas rouvrir le débat sans raison forte)
- **Mobile** : Expo (React Native) + TypeScript, React Navigation, `expo-secure-store` pour tout token sensible.
- **Backend** : Supabase (Postgres managé + Auth + Storage + Edge Functions). Row Level Security activée sur **chaque** table dès sa création, pas ajoutée après coup.
- **Validation** : Zod partout où une donnée entre dans le système (formulaires mobile, Edge Functions) — jamais de confiance aveugle dans une entrée client.
- **Paiement** : Wave / Orange Money via webhook. Vérification de signature obligatoire, clé d'idempotence sur chaque transaction, montant toujours recalculé côté serveur (jamais lu depuis le client).
- **Secrets** : variables d'environnement Expo (`app.config.ts` + `.env` non versionné) + secrets Supabase. Rien de sensible dans le dépôt.

## Design
Palette et ton de marque : indigo profond, laiton, rose bougainvillier, ton os, typographie serif display + sans-serif texte (voir `packages/design-tokens/theme.ts` une fois créé). Le mobile doit rester cohérent avec cette identité, pas repartir sur une palette générique de starter Expo.

Écrans MVP mobile, dans cet ordre de priorité :
1. Authentification (email/téléphone via Supabase Auth)
2. Catalogue de prestataires par catégorie
3. Fiche prestataire (photos, tarifs, description, badge vérifié)
4. Vérification de disponibilité à une date
5. Réservation (demande → confirmation)
6. Paiement de l'acompte (Wave / Orange Money)
7. Espace prestataire minimal (profil, disponibilité, réservations reçues)

## Ce qui est explicitement hors scope pour la version fin octobre
- Plateforme web
- Statistiques de performance prestataire
- Abonnement / commission avancée
- Recherche complexe (filtres avancés) — une recherche par catégorie suffit au MVP

## Non négociables sécurité
- RLS activée sur toute nouvelle table, sans exception, dès la migration qui la crée.
- Toute entrée utilisateur validée par un schéma Zod avant d'atteindre la base.
- Aucune donnée bancaire stockée côté application — uniquement des références de transaction Wave/Orange Money.
- Aucun secret, clé API ou token dans le code versionné.