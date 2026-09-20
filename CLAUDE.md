# Presta Konnect — contexte projet pour Claude Code

Nom du projet : **Presta Konnect**. Fondatrice : Khady Drame.
(Le dossier de présentation du projet, côté métier, fait référence pour le
périmètre fonctionnel ; ce fichier fait référence pour les choix techniques.)

## En une phrase
Place de marché qui connecte les Sénégalais aux prestataires vérifiés de leur
région — événementiel, beauté, mode, maison et dépannage, services à domicile,
auto, cours et services pros : catalogue, disponibilité réelle, réservation,
acompte sécurisé, avis.

## Priorité absolue en ce moment
**L'application mobile.** Objectif : une application mobile fonctionnelle
**fin octobre 2026** (bêta interne — TestFlight / piste interne Android). La
soumission publique sur les stores peut suivre de quelques jours à cause des
délais de revue (hors de notre contrôle, surtout côté Apple).

**Le web vient juste après la bêta mobile**, ce n'est plus un « peut-être » :
le dossier métier décrit une plateforme utilisable depuis un navigateur, sur
téléphone comme sur ordinateur. Ne pas commencer `apps/web` tant que
`apps/mobile` n'est pas en bêta, mais concevoir le partagé (`packages/`) en
gardant cette échéance en tête.

Le dossier métier évoque un MVP en no-code (Bubble) : **cette option est
abandonnée**, on construit directement le sur-mesure.

## Architecture
Monorepo pnpm + Turborepo.

```
presta/
  apps/
    mobile/        ← PRIORITÉ — Expo (React Native + TypeScript)
    web/            ← après la bêta mobile, pas avant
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
- **Secrets** : `apps/mobile/.env` (non versionné, modèle dans `.env.example`) lu par `app.config.ts` + secrets Supabase. Rien de sensible dans le dépôt.

## Design
Palette et ton de marque : indigo profond, laiton, rose bougainvillier, ton os,
typographie serif display + sans-serif texte (voir `packages/design-tokens`).
Le mobile doit rester cohérent avec cette identité, pas repartir sur une
palette générique de starter Expo.

## Catalogue
Neuf macro-catégories, chacune avec ses métiers en sous-catégories :
événementiel & mariage · photo, vidéo & contenu · beauté & bien-être ·
mode & couture · maison & dépannage · services à domicile · auto & transport ·
cours, digital & services pros.

La liste des métiers n'est pas figée : elle s'enrichit selon la demande et les
retours des premiers prestataires. C'est de la donnée, pas du code — aucune
catégorie ne doit être codée en dur dans l'app.

## Écrans MVP mobile, dans cet ordre de priorité
1. Authentification (e-mail/téléphone via Supabase Auth), avec choix du rôle client ou prestataire
2. Catalogue par catégorie et sous-catégorie — **consultable sans compte**
3. Recherche et filtres : catégorie, quartier, budget, note, disponibilité à une date
4. Fiche prestataire (photos, tarifs, zone d'intervention, avis, badge vérifié)
5. Vérification de disponibilité à une date
6. Réservation (demande → confirmation)
7. Paiement de l'acompte (Wave / Orange Money)
8. Avis après la prestation (note + commentaire)
9. Espace prestataire (profil, disponibilité, réservations reçues)
10. Espace administrateur (validation des profils, gestion du catalogue, modération des avis)

Le compte n'est exigé qu'au moment de réserver : la découverte du catalogue et
la consultation des fiches restent ouvertes aux visiteurs.

## Ce qui est explicitement hors scope pour la version fin octobre
- Statistiques de performance prestataire
- Abonnement / commission avancée
- Gestion des litiges dans l'espace admin (la validation des profils suffit)
- Règlement du solde en ligne (seul l'acompte passe par la plateforme)

## Non négociables sécurité
- RLS activée sur toute nouvelle table, sans exception, dès la migration qui la crée.
- Toute entrée utilisateur validée par un schéma Zod avant d'atteindre la base.
- Le badge « vérifié » n'est modifiable que par l'équipe (service_role ou rôle admin), jamais par le prestataire lui-même.
- Un utilisateur ne peut pas changer son propre rôle ; seul un admin le peut.
- Aucune donnée bancaire stockée côté application — uniquement des références de transaction Wave/Orange Money.
- Aucun secret, clé API ou token dans le code versionné.

## État d'avancement
Voir le projet Jira **SCRUM** (omzosonko.atlassian.net) : épiques par phase,
sprints hebdomadaires alignés sur le planning client.
